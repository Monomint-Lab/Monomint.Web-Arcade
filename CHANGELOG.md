# CHANGELOG

이 프로젝트의 모든 주요 변경 사항을 기록합니다. 형식은 [Keep a Changelog](https://keepachangelog.com/ko/1.1.0/)를 따르고,
버전은 [Semantic Versioning](https://semver.org/lang/ko/)을 사용합니다.

## [Unreleased]

### Removed
- **01 v1.9.2 — 봇이 붙인 죽은 UI 4종 제거(EN 모드 WARN 0)** — `apps/01-orbit-merge/index.html`에 남아 있던 미연결 요소를 걷어냈습니다: `#stageShareBtn`(스테이지 기록 복사 아이콘), `#movesLabel`·`#moves`(남은 횟수), 닉네임 입력 `#playerNickname`·`#savedNicknameDisplay`(게임오버 카드), "현재 점수를 트윗하기" `#tweetLink`(href="#"). 넷 다 `game.js`·`style.css`·`i18n.js`에서 한 번도 참조되지 않아 눌러도 저장도 아무 일이 없었고, 닉네임은 커밋 메시지("localStorage에 저장")와 달리 저장 코드가 없었습니다. 실제로 도는 결과 공유(`#shareBtn`)·오늘 점수 복사(`#copyScoreBtn`)·기록 시트는 그대로입니다. 한국어로만 남아 있던 "남은 횟수"가 사라져 `?lang=en` 검사 WARN이 0이 됐고, 화면이 바뀌었으므로 01 앱 버전을 v1.9.1 → v1.9.2로 올려 게임·가이드 pill과 `style.css`·`game.js`·`audio.js`·`i18n.js`의 `?v=`를 함께 맞췄습니다.
- **04 v1.2.2 — 남아 있던 죽은 토스트 제거** — 머리글의 `#topCopyToast`(`.top-toast`, "클립보드 복사 완료")는 `app.js`가 부르지 않아(`.top-toast--show`를 붙이는 코드 0건) 영원히 투명한 채로 남아 있었고, 실제 복사 알림은 이미 `#toast`가 맡고 있었습니다. 요소와 CSS 블록(`.top-toast`·`.top-toast--show`)을 함께 지웠습니다.
- **03 v1.2.1 · 04 v1.2.1 — 봇이 자동으로 넣은 "작동하지 않는 문구·버튼" 정리** — JS와 연결되지 않아 늘 같은 값만 보이던 요소를 걷어냈습니다. **03 결과 화면**: "목표 시간 차이: 0ms"(항상 0ms), 오차 범위 그래프(막대가 움직이지 않음), "이전 기록 대비 —", 고정 "한 줄 평", 표시되지 않는 기록 갱신 문구, 가짜 "오늘 가장 많이 나온 한 줄 평 순위". **04 결과 카드**: "예상 독서 시간: 약 1분", 고정 "방식과 항목 수를 골라보세요", 해시태그 3개, 영원히 비활성인 "수치 복사"·"인용구 변환" 버튼(+ 인라인 스크립트), 늘 숨겨진 X·트위터·카카오톡 링크. 실제로 동작하는 오차·평균 오차·등급·타임라인·결과 복사·공유는 그대로입니다. 03은 v1.2.0에서 `game.js`·`style.css`·`i18n.js`가 바뀌었는데 `?v=`가 1.1.0에 남아 폰이 예전 스크립트를 볼 수 있던 것도 1.2.1로 함께 맞췄습니다(QA.md §4 표 03·04 행 갱신).

### Fixed
- **광고 고지 사실 정정 — `privacy.html` v1.3 · `terms.html` v1.2 · 03 v1.2.2 · 04 v1.2.2 (+ 01 v1.9.2 메타 사전)** — 실제로는 모든 페이지(이 저장소 13장과 도구함·Tools·ReviewReply·ClipBrief 전 페이지)에 Google AdSense 소유 확인·자동 광고 코드가 들어 있고 광고 요청이 나가는데(2026-12-13 라이브 확인: `ins.adsbygoogle`의 `data-ad-status="unfilled"`, 요청은 pagead2.googlesyndication.com·googleads.g.doubleclick.net·adtrafficquality로 전송), 방침은 "현재 이 사이트에는 광고 코드…가 없습니다"·"광고 코드나 추적 픽셀도 넣지 않았습니다", 약관은 "나중에 붙일 수 있습니다"라고 적혀 있었습니다. ① **`privacy.html`** — 5절을 도구함·Tools와 같은 사실 기술로 바꿨습니다("소유 확인용 코드 + 자동 광고 요청 코드가 모든 페이지에 있고, 2026-12-13 기준 광고가 채워지지 않아 화면에 보이지 않음, 채워지면 맞춤 광고 쿠키가 쓰일 수 있음"). 한눈에·1절·3절 쿠키·4절(제3자 처리에 광고)·7절 보관·8절 개정 이력·lede·메타·JSON-LD `dateModified`를 함께 고쳤고, 적용 대상은 `monomint-lab.github.io/Monomint.Web-Arcade`로 두되 **광고·통계 코드는 monomint-lab.github.io 전체 페이지 공통**임을 명시했습니다. ② **`terms.html`** — "나중에 화면에 제3자 광고를 붙일 수 있습니다"를 "코드가 모든 페이지에 들어 있고 광고가 채워지면 표시될 수 있습니다"로. ③ **03·04 메타** — `<meta description>`·OG·트위터 설명과 04 가이드 본문에 남아 있던 "설치·회원가입·광고 없음"·"광고도 없습니다"를 "설치·회원가입 없음"·"회원가입도 없습니다"로 정정했습니다. 같은 문구가 **앱 사전(`i18n.js`의 `doc.description`)**에 있어 페이지를 열면 메타를 다시 덮어쓰므로 01·03 사전도 함께 고쳤고(01 EN의 "no ads" 포함), 파일이 바뀐 만큼 03 v1.2.1 → v1.2.2, 04 v1.2.1 → v1.2.2로 올려 pill·`?v=`·JSON-LD `softwareVersion`을 맞췄습니다.
- **`?v=` 캐시버스터 정렬 — 07·08·포털·01(QA.md §4)** — 07은 v1.1.1을 배포하고도 `style.css`·`game.js`·`audio.js`·`i18n.js`의 `?v=`가 1.1.0에, 08은 v1.2.0 배포 뒤 1.1.0에 멈춰 있어 GitHub Pages 캐시(10분)가 지나도 폰이 예전 파일을 볼 수 있었습니다. 07 → `1.1.1`, 08 → `1.2.0`, 포털 `assets/portal.css?v=` → `1.9.3`(1.9.3에서 실제로 바뀐 파일), 01 → `1.9.2`로 맞췄습니다. `QA.md` §4 표를 실제 값으로 고치고 "같은 페이지의 pill과 그 페이지가 부르는 앱 파일 `?v=`는 같은 값" 규칙과 §5 변경 이력을 더했습니다. 공용 `assets/*.css`·`assets/i18n.js`는 그 파일이 마지막으로 바뀐 값(1.9.2)을 유지합니다.
- **게이트 G2 — 새 버튼·출력 id가 JS와 연결되지 않으면 커밋 차단(`gate.dead_id_problems`)** — 봇이 JS 핸들러 없이 버튼·출력 요소를 계속 추가해 01에 `#stageShareBtn`·`#movesLabel`·`#playerNickname`·`#tweetLink` 같은 죽은 UI가 쌓였습니다. ① **대상** — `<button>`·`<input>`·`<select>`·`<textarea>`·`<output>`과 이름이 출력물 같은 id(`*Label`·`*Value`·`*Text`·`*Count`·`*Score`·`*Display`·`*Toast` 등). ② **참조 판정** — 그 페이지가 실제로 읽는 JS·CSS(`<script src>`·`<link href>` 파일 포함)에 id 문자열이 있으면 통과, JS가 `el('tab-' + m)`처럼 앞부분 문자열로 만드는 경우(`'tab-'`이 `tab-coin`의 앞부분)도 통과, `aria-labelledby`·`aria-controls`·`for`·`url(#…)`·`href="#…"` 같은 HTML 내부 참조와 CSS 셀렉터도 통과로 봅니다. ③ **차단 범위** — 패치로 **새로 생긴** id만 G2 FAIL(커밋·롤백), 원래 있던 것은 `[주의]` 경고로만 남겨 기존 페이지를 막지 않습니다. ④ **연결** — `agent._static_gates`(앱 패치)와 `repo_agent.evaluate`(저장소 편집) 두 경로 모두. ⑤ **테스트** — `test_gate_js_ids.DeadIdTest` 12개(정적 버튼 차단·JS/동적 접두/CSS/aria 참조 통과·기존 id는 경고만·새 파일 전부 차단·`page_bundle` 링크 해석·기준표 문구) + `CommitBlockedTest`에 "새 죽은 버튼은 커밋 0건·원본 복구" 1개. `test_gate_report`의 09-demo 픽스처는 `<button id="go">`를 실제로 부르도록 `app.js` 연결을 넣어 새 검사와 맞췄습니다.
- **검증(2026-12-13, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280, `EN ?lang=en ok (12 views)`·`CARDS portal equal ok`·`GAME daily`/`RESULTCARD 01`/`FIVESEC`/`QUICKDECISION`/`SEQMEM`/`DODGE` 모두 ok). `python3 -m pytest tools/monomint/tests` **521 통과 / 10 skip**(이 환경에 node가 없어 `node --check` 기반 10건만 skip). 방침·약관·메타·가이드에서 "광고 없음/광고도 없습니다" 문구 `grep` 0건.
- **봇 검증 게이트 G2 보강(`tools/monomint/gate.py`) — JS 깨진 커밋·id 중복 커밋 차단** — ① **HTML id 중복**: `duplicate_ids()`가 정의만 되고 어디서도 불리지 않던 것을 G2(`syntax_problems`)에 연결했습니다. `data-id=`를 id로 잘못 세던 정규식을 고치고, `<script>`·`<template>`·주석 안 문자열은 빼고 셉니다. ② **인라인 스크립트 전역 충돌**: 각 `<script>`는 문법이 맞아도 두 스크립트가 같은 `const`·`let`을 선언하면 브라우저에서 뒤쪽 스크립트가 통째로 죽으므로, 한 페이지의 클래식 인라인 스크립트를 이어 붙여 `node --check`로 한 번 더 봅니다(모듈 스크립트 제외). ③ **node 탐색**: PATH에 node가 없으면(launchd·cron) `/opt/homebrew/bin`·`/usr/local/bin`을 더 찾아, 괄호 개수 세기로 조용히 떨어지지 않게 했습니다. ④ `.js` 오류 메시지가 늘 `app.js`로 찍히던 것을 실제 파일명으로. agent.py(앱 패치)·repo_agent.py(저장소 편집·전체 회귀 검사) 모두 같은 G2를 거치므로 두 경로 다 막힙니다.
- **검증(2026-12-13, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280). `pytest tools/monomint/tests` 신규 `test_gate_js_ids` 19개 포함 **502 통과 / 16 실패** — 실패 16건은 모두 `test_router_cloud_only`·`test_router_gemini_cli`·`test_router_zai`로, 이번 변경 전 `main`에서도 똑같이 16건 실패하는 기존 문제(공급자 사슬에 `cloudflare`·`zai`가 없음)입니다. 현재 저장소 파일 43개에 새 G2를 돌려 오탐 0건.

### Changed
- **포털 카드 5장 높이·형식 완전 통일 + 게임 4종 사용성 개편(포털 v1.9.3 · 03 v1.2.0 · 04 v1.2.0 · 07 v1.1.1 · 08 v1.2.0)** — 실사용 피드백("Orbit Merge 카드만 설명이 길고 칩이 많아 세로가 길고 옆 카드가 비어 보인다", "5초 게임이 왜 2초 뒤에 숫자가 사라지는지 모르겠다", "순서 기억이 계속 3×3만 나온다", "닷지 러시가 3차선 고정", "동전·주사위·제비뽑기가 밋밋하다")에 대한 개편입니다.
  ① **포털 카드 통일** — 다섯 카드 모두 **설명 2~3줄(같은 분량, 3줄 고정 박스에 clamp)·기능 칩 정확히 3개(한 줄 고정)·`height:100%` + `flex`로 CTA를 바닥에 고정**했습니다. Orbit Merge만 갖고 있던 148px 아트 밴드를 **모든 카드의 96px CSS 아트 밴드**로 바꿔(궤도 코어·5.00 타이머 링·앞뒤 동전·3×3 점등 판·3차선 무대, 이미지 파일 0) 카드 사이의 빈 공간을 없앴고, 카드마다 `최고·오늘·이번 주 / 최고 오차·오늘·총 판 / 최근 방식·항목·저장 위치 / 최고 단계·플레이·클리어 / 최고 점수·플레이·최고 스테이지` 한 줄 메타를 붙여 높이를 같게 맞췄습니다(전에는 01만 상태 칩 5개, 나머지는 없음). `h2`의 line-height를 30px로 고정해 라틴·한글 폰트 차이로 생기던 6px 높이차도 없앴습니다. 실측: 390·320·1280에서 다섯 카드 모두 **419px 동일**, 설명 3줄, 칩 3개, 가로 넘침 0.
  ② **03 5초 감각 챌린지(v1.2.0)** — 시작 버튼을 누르면 곧바로 타이머가 돌던 것을 **`3 → 2 → 1 → START!` 카운트다운(0.62초 간격)** 후에 시작하도록 바꿨습니다(카운트다운 중 탭은 무시, 타이머 숫자는 가려 카운트다운만 보임, 하단 버튼은 초록 "준비…"). 화면 안내를 **"2초 뒤 숫자가 사라집니다! 마음속으로 세서 5.00초에 멈추세요"** 로 바꾸고, 2.00초에 숫자가 `?.??s`로 **툭 바뀌던 것을 260ms 페이드아웃(블러 포함) 뒤 BLIND 배지가 뜨는 연출**로 바꿨습니다. 모션 줄이기에서는 확대·페이드 없이 숫자만 교체됩니다.
  ③ **07 순서 기억(v1.1.1)** — 판 확장(v1.1.0) 이후 남아 있던 구버전 문구를 전수 점검해 고쳤습니다: "같은 3×3 판에서 순서만 길어지므로"(→ 4×4·5×5로 넓어지지만 한 단계에 한 칸만 늘어난다는 뜻으로), 단계 구간 "1~3단계 3×3 / 4~6단계 4×4 / 7~9단계 16칸"(→ 실제 곡선인 **1~4단계 3×3(9칸) / 5~9단계 4×4(16칸) / 10단계 이상 5×5(25칸)**), 가이드 title·OG·트위터 제목("3×3 타일 순서 외우기" → "3×3 → 4×4 → 5×5 타일 순서 외우기"), 함께 하는 게임 소개 문구, `i18n.js` KO/EN의 08 소개 문구까지 통일했습니다(게임 화면·가이드·포털 카드·영어 사전 전수).
  ④ **08 닷지 러시(v1.2.0) — 3 → 4 → 5차선 스테이지** — 20초마다 판이 한 차선씩 넓어지고(1스테이지 3차선 → 2스테이지 4차선 → 3스테이지 5차선) **스테이지가 바뀔 때마다 낙하 속도 +55px/s, 장벽 간격 −0.06초**가 함께 붙습니다. 차선 수는 보드 CSS 변수(`--lanes`)로 처리해 집중 밴드·함선 폭·구분선이 따라가고, 구분선은 차선 수에 맞춰 다시 그립니다. 스테이지가 바뀌면 함선은 **같은 상대 위치의 차선으로 이동**해 장벽 아래에 갑자기 놓이지 않습니다. HUD 점수 아래 **`STAGE 1 · 3차선`** 표시, 보드 민트 스윕·스크린리더 안내, 장벽 생성 규칙(최대 2차선·인접만)은 4·5차선에서도 유지, 저장값에 최고 스테이지 추가. h1/태그라인·가이드(스테이지 표·속도 곡선·링크)·매니페스트 문구도 새 규칙에 맞췄습니다.
  ⑤ **04 1초 결정기(v1.2.0) — 동전·주사위·제비뽑기 실제 연출** — **동전**: 앞면/뒷면에 넣을 **선택지 2개를 직접 입력**(예시 칩 3종, 최대 14자)하면 SVG 동전 앞뒤에 그대로 새겨지고, 5바퀴+착지 180° **입체 회전(rotateX 기울기 포함)** 뒤 결과 카드에 그 선택지가 나옵니다(비우면 앞면/뒷면). **주사위**: 1~6 눈금을 그린 **CSS 3D 정육면체**를 세워 두고 굴릴 때마다 목표 면이 앞을 보도록 회전(3~5바퀴 텀블)하며, 두 개를 굴리면 큐브 2개가 함께 구릅니다(12·20면은 숫자 카드 유지). **제비뽑기**: 제비 개수를 **1~10개**로 바꾸고 항목 이름을 한 줄에 하나씩 직접 지정할 수 있으며, 추첨하면 **하이라이트가 1~N번을 빠르게 오갔다가 점점 느려지며(55ms→385ms) 당첨 칸에서 멈추는** 연출 뒤 당첨 번호가 열립니다(뽑을 개수 1~5는 유지, 첫 당첨만 감속 연출·나머지는 240ms 간격 공개). 동전 선택지·제비 이름은 이 기기에만 저장되고 가이드(사용법·FAQ·저장 항목)도 갱신했습니다.
- **검증(2026-12-12, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0). 신규 검사: `CARDS portal equal`에 카드별 **설명 줄 수(1.9~3.05줄)·칩 3개/1줄·메타 15px 한 줄·1열 레이아웃 카드 높이차 ≤1px**, `FIVESEC challenge`에 **countdown 상태·카운트다운 숫자·2.6초 뒤 blindAt/`?.??s`/BLIND 배지**, `QUICKDECISION coin`을 **동전 선택지 각인·회전각 1800° 이상·결과=입력값·6면 큐브(눈금 21개)·주사위 1~2개·제비 6칸+이름·하이라이트 3회 이상·당첨 1칸·"제비뽑기 (당첨 번호)" 라벨**로 확장, `DODGE rush`에 **스테이지 1/2/3의 차선 3/4/5·구분선 수·함선 차선 범위·HUD 문구·집중 밴드 폭·5차선 스폰 규칙**을 추가했습니다.

### Added
- **B2 검색 의도별 프리셋 랜딩(시범 3장) — 04 v1.3.0** — 1초 결정기의 예시 항목을 `apps/04-quick-decision/presets.js`(`window.QD_CONFIG`) 한 파일로 옮기고, 같은 파일의 `landings` 목록으로 프리셋 랜딩 3장을 만들었습니다: `lunch-roulette/`(점심 메뉴 룰렛) · `weekend-roulette/`(주말 뭐 하지 룰렛) · `yes-or-no-coin/`(할까 말까 동전 던지기). 각 랜딩은 본 도구 그대로에 제목·설명·canonical·h1·소개 한 줄·"이렇게 써 보세요" 3줄만 다르고, `<body data-qd-landing>`로 그 방식·항목에서 바로 시작합니다. 랜딩은 저장값을 읽지도 쓰지도 않아 본 도구의 `quickdecision.v1`을 건드리지 않습니다(개인정보처리방침 변경 없음). 페이지는 손으로 고치지 않고 `python3 tools/build_qd_landings.py`가 `presets.js`·`index.html`에서 다시 만들며, `--check`가 어긋남을 잡습니다. 얇은 페이지 대량 생성은 검색·애드센스 품질 평가에 불리하므로 3장만 열고, 2주 GSC 유입을 본 뒤 확대 여부를 정합니다. sitemap·가이드(프리셋 카드)·`qa.py` PAGES·QA.md §4를 함께 고쳤고, main에서 pill v1.2.3 / `?v=` 1.2.2로 어긋나 있던 04 버전도 1.3.0으로 맞췄습니다. 테스트: `tools/monomint/tests/test_qd_presets.py`(6).
- **B1 교차 유입 배너 — 01 v1.9.3 · 03 v1.2.3 · 07 v1.1.2 · 08 v1.2.1 + `assets/mm-cross.js` v1.0.0** — 게임 결과 화면 아래에 "함께 써 볼 무료 도구" 링크 1~2개를 붙였습니다. 추천 목록은 루트 허브(monomint-lab.github.io) 카드 12장을 그대로 옮긴 `assets/mm-cross.js` 한 파일에서만 관리하고(허브가 바뀌면 이 파일의 `LIST`만 고침), Services·Tools 쪽도 `<div data-mm-cross></div>` + `/Monomint.Web-Arcade/assets/mm-cross.js?v=1.0.0` 두 줄로 같은 스니펫을 씁니다. 규칙: 지금 페이지는 빼고, 도구를 먼저(게임은 도구가 모자랄 때만), 영어 화면에서는 한국 전용 도구(월급·계약서·퇴직금)를 빼고, 하루 단위로 짝이 바뀝니다. 네트워크 요청·저장 0, 외부 라이브러리 0, 링크 높이 44px, 언어를 바꾸면 다시 그리고, 클릭 시 GA4 `cross_click` 이벤트 1건. 08은 판(보드) 안 결과 오버레이에 자리가 없어 보드 바로 아래에 두고 `data-mm-cross-watch="ovResult"`로 결과가 보일 때만 나타납니다. 04는 B2(프리셋 랜딩)에서 같은 파일을 고치므로 충돌을 피해 이번에는 빼고 다음 회차에 붙입니다. 화면이 바뀐 네 앱은 패치 버전을 올려 pill·`?v=`를 맞췄습니다(QA.md §4). 테스트: `tools/monomint/tests/mm_cross.test.js`(5) · `test_cross_banner.py`(6).
- **A2 — 새 앱 셸에 공용 리텐션·공유 모듈 `assets/mm-kit.js` v1.0.0** — 봇(`tools/monomint/agent.py`)이 새로 만드는 앱의 셸이 `app.js`보다 먼저 `../../assets/mm-kit.js?v=1.0.0`을 불러옵니다(`KIT_VER`). 외부 라이브러리·외부 요청 0건. ① **최근 기록·연속 사용** — `MMKit.log('슬러그')` 하나로 최근 10판(최신이 앞)·최고 기록(`lowerIsBetter` 선택)·판 수·연속 사용일을 키 1개(`mm.kit.<슬러그>`)에 저장하고, 어제까지 이어진 연속은 오늘도 보이며 하루를 건너뛰면 0. 도구형 앱은 `log.visit()`. 깨진 저장값은 버리고 새로 시작합니다. ② **결과 이미지 저장·공유** — `MMKit.shareBar(요소, getOpts)`가 `.mm-share` 줄에 「이미지 저장」·「공유하기」 버튼 2개(기존 `.btn` 44px, 320px에서 한 줄)를 채우고, 누르면 canvas로 1080×1080 결과 카드(앱 이름·제목·큰 숫자·보조 3줄)를 그려 PNG로 내려받거나 Web Share(파일 공유 → 링크 공유 → 링크 복사 → 이미지 저장 순으로 대체)로 보냅니다. **카드 맨 아래에 MonoMint 표식 + 이 페이지 주소 워터마크**(쿼리·해시 제외). GA4 `share_result`(`method`: image·share_image·share_link·clipboard). ③ **봇 프롬프트** — 클래스 메뉴에 결과 공유·최근 기록 사용법 2줄, 규칙 7에 "최근 기록·연속 사용은 MMKit.log가 맡는다", `BASE_CSS`에 `.mm-share` 줄. 손으로 만든 기존 앱(01~08)은 건드리지 않았습니다. ④ **테스트** — `tools/monomint/tests/mm_kit.test.js`(node, 날짜 경계·연속·최근 10판·최고 기록·깨진 저장·카드 1080·워터마크·3줄 제한) + `test_shell_kit.py`(셸 순서·버전 일치·외부 요청 0·CSS/프롬프트·내부 경로·node 테스트 실행). QA.md §4에 `mm-kit.js?v=` 행 추가.
- **올라마 보조 워커 24시간 무인 풀가동 — 수익화 직결 작업 2종(`audit-copy`·`draft-promo`) + 자율 순환(`auto_seed`)·backoff·코드 자동 재시작** — "올라마 더 시킬 일 없나, 알아서 해. 걔가 할 수 있는 최대의 효율을 끌어내라고"는 지시에 따라, 손으로 큐를 넣어 줘야만 돌던 로컬 워커를 **스스로 일을 찾아 끝없이 도는 구조**로 올렸습니다. ① **`audit-copy`(라이브 URL 또는 저장소 HTML 감수)** — 페이지를 내려받아(외부 전송 없음) 본문·제목·메타·OG·h1·alt·canonical을 뽑고, **모델 없이 확정적으로 잡는 규칙 지적**(제목 길이·메타 설명 유무·`<html lang>`·OG 3종·h1 0/2개 이상·alt 없는 이미지·canonical·본문 300자 미만·오탈자 `_TYPOS` 20종·/받침/ 띄어쓰기)과 **Ollama 1차 감수**(KO 오탈자·어색한 영어 번역·제목과 내용 불일치·모호한 문장, 최대 6건)를 한 리포트에 담고 `source`로 구분합니다. 앱의 `i18n.js` `en:{…}` 사전과 마크업의 `data-en`에서 **영어 문구를 뽑아 함께 보여 주므로** 화면에 실제로 나가는 영어가 "어색한 번역" 검사 대상이 됩니다(08은 40개 추출). 모델이 죽으면 **규칙 지적은 파일로 남기고** 작업은 `error`로 끝나 backoff 신호가 됩니다 — 실패가 조용히 섞이지 않습니다. ② **`draft-promo`(홍보 카피 초안)** — 카탈로그 12종(**게임 4 · 도구 7 · StudyQuest**)을 실제 기능 문장과 함께 프롬프트에 넣고, **해외(reddit·producthunt·x)/국내(threads·community·x)** 3개 변형을 만듭니다. 규칙으로 **없는 기능·수치·가격 금지, 최상급·과장 금지(revolutionary·best·game-changing), 광고 티 금지, 주소는 본문 끝 한 번, Reddit·PH는 해시태그 없음, 이모지 금지**를 걸었고, StudyQuest처럼 아직 라이브가 아닌 서비스는 **"비공개 베타 — 출시 전"**으로 표시하고 리포트에도 경고 줄을 넣습니다. 결과는 채널·언어별로 나눠 **복사해 붙이기 좋은** 마크다운입니다(발행 없음). ③ **자율 순환(`auto_seed`)** — `watch`가 `pending` 0건일 때 로테이션으로 다음 일을 만듭니다: **① StudyQuest 단원별 `draft-quiz`(과목 5 × 학년대 4 = 20단원, 학년·과목을 프롬프트에 넣음) → ② 라이브 11페이지 `audit-copy`(`tools/qa.py` PAGES와 같은 목록) → ③ `draft-promo`(서비스 12종 × 해외/국내 교대) → ④ `check-links`(사이트맵 13 URL)** → 다시 ①. 커서·회차별 개수는 `ollama_seed.json`(큐 옆, `.gitignore`)에 남아 **재시작해도 이어집니다**. 한 번만 만들기 `seed`, 끄기 `OLLAMA_WORKER_SEED=0`·`watch --no-seed`·`STOP` 파일. ④ **절대 멈추지 않되 폭주하지 않게** — 일을 만들었으면 15초(`OLLAMA_WORKER_SEED_GAP`)만 쉬고 바로 다음 회차, **연속 실패 3회부터 backoff**(30분 → 60 → 120 … 최대 6시간, 성공 한 번에 해제, `next_at`을 파일에 남겨 재시작에도 유지), 대기 작업 상한 3건, `ollama_out/` 파일 상한 400(`OLLAMA_WORKER_OUT_MAX`, 오래된 것부터 삭제). `watch`의 대기 시간도 실패 수에 따라 2배씩(최대 30분) 늘어납니다. ⑤ **코드 자동 반영** — `OLLAMA_WORKER_PULL`(기본 600초)마다 `git pull --ff-only origin main`을 하고 **HEAD가 바뀌었으면 `os.execv`로 자기를 새 코드로 다시 띄웁니다**(`--pull 0`이면 끔). pull 실패·git 없음은 로그만 남기고 계속 돕니다. ⑥ **관측** — `status`가 자율 순환 상태(켜짐/다음 단계/만든 일/연속 실패)와 `ollama_out` 파일 수를 함께 보여 주고, 큐 항목에는 `source`(`manual`/`auto`)를 남겨 **봇이 만든 일과 사람이 넣은 일을 구분**합니다. ⑦ **문서·위생** — `docs/repo-map.md` §4에 두 일꾼 표의 5종 작업·자율 순환·backoff·자동 재시작·"도는 워커를 새 코드로 바꾸는 순서"를 적고, `.gitignore`에 `ollama_seed.json`을 더했습니다. 이 워커는 **클라우드로 넘어가지 않습니다**(모델·네트워크 호출은 `ask_local`·`urllib`뿐, 무료 한도 소모 0).
- **검증(2026-12-12, 로컬)** — `python3 -m pytest tools/monomint/tests` **499개 통과**(기존 438 + 신규 61 `test_ollama_worker_seed` — 본문/스크립트 제거·길이 상한·엔티티·메타 11종, 규칙 지적(좋은 페이지 0건·빈 페이지 SEO 공백·긴 제목·h1 2개·상한), 감수 리포트(규칙+모델 병합·프롬프트에 제목/영어 문구·모델 실패 시 규칙 보존+error·빈 본문·URL 실패·저장소 경로·비JSON 허용), `en_strings_from_js`(영어만·중첩·없음)·실제 08 사전 40개·감수 프롬프트 반영, 홍보 초안(정규화·해시태그 상한·해외/국내 채널·채널 필터·StudyQuest 비공개·모르는 서비스·빈 응답 원문 보존), 순환(순서 2바퀴·단원/페이지/서비스/사이트맵 순환·해외↔국내 교대·카탈로그 12종 구성), 시드 조건(빈 큐·대기 상한·STOP·환경변수·backoff·force), backoff(30→60→120·상한 6시간·성공 해제·`_watch_wait`), `prune_output`(최신 3개 유지·미달 무동작), watch(1회 시드→실행 `source=auto`·시드 꺼짐·실패 3회 20/40/80초·코드 변경 시 reload·변경 없으면 reload 없음·pull 예외에도 계속), `git_pull`(변경/무변경/ git 없음), status·CLI(`seed`·`seed --count`·`audit-copy`·실패·`draft-promo`·신규 `enqueue`·`watch --no-seed --pull 0`)). 실제 페이지 스모크: `audit-copy --path apps/08-dodge-rush/index.html`(모델 없음) → **규칙 리포트 파일 저장 후 exit 1**, `status` → `자율 순환 켜짐(다음 quiz)`, `seed` → `draft-quiz` 1건이 `source=auto`로 큐에 들어감.

### Fixed
- **수박이 텔레그램 — 글씨 잘림 없애고 🍉만 남김(`tgfmt.py` 신설, 모든 발신이 한 곳을 지난다)** — "수박이 글씨가 좀 짤려. 수박그림(🍉) 외엔 이모지 넣지 말고 다 한 방에 잘 나오게 하자"는 요청입니다. ① **원인** — `tg_bot._send`·`_tell`이 `text[:3800]`으로 **줄과 상관없이 잘라** 버려 3800자를 넘는 보고(인박스 결과는 `[:1500]`으로 한 번 더 잘림)가 문장 중간에서 끊겼고, `muse`·`autoloop` 보고문도 각자 `[:TG_LIMIT]`으로 같은 식으로 잘랐습니다. 상태 표시는 ✅·❌·⚠️·📊·🚀·📥·🧲·💡·🍫·⌛·♻️·⏭·⏸·✔·✓·✗ 등 이모지가 흩어져 줄 높이가 제각각이었습니다. ② **`tools/monomint/tgfmt.py` 신설** — `clean`(🍉만 남기고 이모지·변형 선택자·ZWJ 제거, 지운 자리의 두 칸 공백·줄 앞 공백 정리), `split_text`(텔레그램 4096자 안에서 **문단 → 줄 → 문장 → 낱말** 순으로 자르고 내용은 0자도 잃지 않음), `fit`(editMessageText처럼 한 통만 고칠 수 있는 곳에서 줄 경계로 줄이고 ` …` 표시), `parts`(clean+split). ③ **발신 경로** — `tg_bot._send`·`_tell`·`notify.send`가 조각을 순서대로 보내고 **인라인 버튼은 마지막 통에만** 싣습니다(카드가 글 끝에 붙음). `_tell`의 3800자 슬라이싱, 인박스 결과 `[:1500]`, `muse`·`autoloop` 보고문의 `[:TG_LIMIT]` 절단을 모두 없앴고, `inbox.json`의 `result`는 500자 하드컷 대신 줄 경계 1200자(` …`)로 남깁니다. 짧은 보고는 지금처럼 한 통입니다. ④ **문구** — ✅→`[완료]`, ❌→`[실패]`, ⚠️→`[주의]`, 🍫(쪼꼬)→🍉, 나머지는 `-`·`명령:`·`아이디어:`·`트렌드:` 같은 텍스트로 바꿨고 버튼도 `[바로 실행]`·`[취소]`·`[큐에 넣기]`입니다. 상태 줄의 키 표시는 `Groq O · AI X`, 이모지로만 알리던 QA 결과는 `라이브 QA PASS/FAIL`로 문장이 스스로 뜻을 갖게 했습니다. ⑤ **parse_mode** — 원래도 쓰지 않았고(평문) 계속 쓰지 않습니다. `<`·`*`·`_`·`[`가 섞인 모델 응답이 마크업 파싱 오류로 뒤가 날아갈 자리가 없고, 테스트로 고정했습니다. ⑥ **호환** — 결과 문구 판정은 `[실패]`/`[완료]`와 예전 `❌`/`✅`를 모두 읽어(`autoloop._is_fail_text`·`_is_ok_text`, 인박스 상태 판정) 예전 기록·큐 항목이 깨지지 않습니다.
- **검증(2026-12-12, 로컬)** — `python3 -m pytest tools/monomint/tests` **438개 통과**(기존 405 + 신규 33: `test_tg_format` — 🍉 유지·이모지 0(상태·도움말·자율 점검·쪼꼬 보고·확인 카드·모델 응답)·문단/줄 경계 분할·내용 손실 0·조각당 상한·버튼 마지막 통·parse_mode 없음·`_tell` 비절단·editMessageText 4096·콜백 문구 200자). 테스트가 실제 자율 회차를 돌리지 않도록 `test_tg_backoff`의 봇 루프 재현에서 `autoloop.tick`도 막았습니다(전에는 시간대에 따라 진짜 pull·QA·AI 호출이 돌아 수 분이 걸릴 수 있었음).

### Changed
- **`07-sequence-memory` — 판이 3×3 → 4×4 → 5×5로 넓어지는 난도 곡선(v1.1.0)** — "계속 3×3만 나와서 너무 쉽고 맨 뒤로 가면 똑같다"는 피드백에 따라, 순서 길이만 늘리던 v1.0.0의 곡선을 **판 크기 자체가 커지는** 구조로 바꿨습니다. ① **판 확장** — 1~4단계 3×3(9칸), 5~9단계 4×4(16칸), 10단계부터 5×5(25칸). 판은 `board[data-grid]`로 CSS Grid 열 수만 바꾸고, 칸은 조건에 맞춰 DOM으로 다시 만듭니다(3×3 정적 마크업은 그대로 두어 스크립트가 없어도 첫 화면이 보임). ② **난도** — 순서는 1단계 3칸에서 23단계 25칸까지 단계마다 한 칸씩 길어지고, 점등은 0.46초에서 단계마다 0.012초씩 짧아져 15단계에 0.30초가 된 뒤 유지됩니다. 25칸에 닿으면 가장 앞 칸이 빠지고 새 칸이 붙어 매 단계 새 순서가 나오므로 같은 순서를 외워 반복하는 구간이 없습니다. 누르는 시간 제한은 그대로 없습니다. ③ **터치 타깃** — 4×4는 간격 8px·모서리 13px, 5×5는 간격 6px·모서리 10px로 줄여 320px 화면에서도 칸이 50px 안팎(최소 44px)으로 유지되고 가로 스크롤이 생기지 않습니다. ④ **화면** — 단계 숫자 옆에 현재 판(`3×3`/`4×4`/`5×5`) 배지를 붙였고, 판이 바뀌는 단계를 통과하면 "좋아요 — 4×4 판으로 넓어집니다"로 알린 뒤 보드를 살짝 키우는 전환을 넣었습니다. 판이 커진 뒤에는 Tab으로 칸을 고릅니다(3×3에서는 숫자 키 1~9 유지). ⑤ **사운드** — 칸별 고정음을 9음에서 25음으로 늘려 5×5 판에서도 칸마다 다른 음이 납니다. ⑥ **문서** — `guide.html`에 판 확장 표(단계·판·길이·누르는 총 횟수, 23단계 25칸 322회)와 FAQ 답변을 고쳤고, `i18n.js` KO/EN의 설명·태그라인·상태 문구, 포털 NO.07 카드, 매니페스트를 같은 내용으로 맞췄습니다. ⑦ **검사 신설** — `tools/qa.py`의 `SEQMEM sequence`에 `difficultyAt(1·4·5·9·10·23·40)` 판/길이/점등 곡선과, `setGrid(4)·setGrid(5)`를 390·320에서 재어 칸 최소 44px·판/문서 가로 넘침 0을 확인하는 검사를 더했습니다.
- **`08-dodge-rush` — 비주얼 전면 개편(v1.1.0): CSS·SVG만으로 네온 원근 무대** — "너무 촌스러움, 게임 내 이미지 개선" 피드백에 따라 이미지 파일·CDN 없이 화면 전체를 다시 그렸습니다. ① **배경 깊이** — 단색 무대를 딥 틸 그라데이션 + 별 48개(두 겹, 느린 트윙클) + 아래에서 위로 사라지는 원근 그리드(속도에 따라 스크롤 주기가 3.2→1.3초로 짧아짐) + 지평선 글로우 + 비네팅으로 바꿨습니다. ② **기체** — 삼각형 도형을 48×56 SVG 함선(선체 그라데이션·콕핏·날개 리브·엔진 불꽃)으로 교체하고, 민트 아우라·실드 오라(회전하는 점선 링)·좌우 이동 시 14° 기울기·이전 차선 잔상·엔진 스파크를 붙였습니다. ③ **장애물·아이템** — 장벽은 위험 테이프 줄무늬·상단 하이라이트·코랄 글로우를 가진 입체 바로, 구슬은 코어+할로 펄스, 실드는 회전 마름모로 다시 그렸습니다. 기체 앞 위험 예고선은 장벽이 150px 안으로 오면 코랄로 깜빡이고, 내 차선을 막으면 더 굵게 바뀝니다. ④ **피드백** — 구슬 획득 링·실드 파쇄 파편·충돌 플래시·화면 흔들림(진폭 6→4px)·차선 이동 잔상을 넣고, 충돌 시 붉은 비네팅 플래시가 번집니다. ⑤ **HUD** — 점수는 큰 숫자로 왼쪽에, 최고·속도·콤보·실드는 오른쪽 2×2 격자로 정돈해 플레이 화면을 가리지 않습니다. 점수는 오를 때만 살짝 튀고, 콤보는 구슬을 연속으로 먹은 수(2개부터 `×2`)로 점수 계산과는 무관한 표시입니다. ⑥ **시작·결과 화면** — 시작 오버레이에 `DODGE RUSH` 타이틀·레이더 링·규칙 칩(탭 이동·장벽 회피·구슬 +3)을 넣고, 결과 카드는 숫자 위계와 버튼 간격을 다시 잡았습니다. ⑦ **KO/EN·가이드** — 새 HUD/시작 문구 키를 KO/EN에 넣고, 가이드 3절에 콤보 설명을 더했습니다. ⑧ **검사 신설** — `tools/qa.py`의 `DODGE rush`에 별 24개 이상·선체 SVG·원근 그리드·시작 전 콤보 칩 꺼짐, `drop('orb')` 두 번으로 콤보 1→2와 `×2` 표시, `drop('shield')` 보유를 확인하는 검사를 더했습니다.
- **검증(2026-12-12, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0, `SEQMEM sequence ok`·`DODGE rush ok`, `EN ?lang=en (12 views)`, `CARDS portal equal ok`, `LEGACY 02/05 moved ok`). 07은 1→12단계를 실제로 클리어해 5단계 4×4·10단계 5×5 전환과 5×5 25칸 64px 타일을 확인했고, 08은 390·320에서 기울기·잔상·실드 오라·콤보 HUD를 캡처로 확인했습니다.

### Added
- **수박이(클라우드 전담)와 올라마 보조 워커(로컬 전담) 분리 — `router.cloud_only`·`ollama_worker.py`·launchd 분리 기동** — 클라우드 무료 7줄 뒤에 로컬 올라마를 폴백으로 묶어 두어, 16GB 맥미니의 소형 모델이 긴 JSON을 깨거나 같은 문장을 반복하면 그 실패가 수박이의 배포 회차(지시 생성·QA·커밋)까지 끌고 갔습니다. ① **`router.py`** — `ask(..., cloud_only=None)`과 `_tier_chain(..., cloud_only=False)`를 더했습니다. `cloud_only=True`면 체인에서 `ollama`·`gemini_cli`를 **한 줄도 넣지 않고**, 캐시 키도 따로(`:cloud`) 두어 로컬 소형 모델의 답을 클라우드 전담 작업이 재사용하지 않습니다. 인자를 생략하면 `MONOMINT_CLOUD_ONLY`(기본 꺼짐 = 예전 동작)를 따르고, 인자가 환경변수를 이깁니다. ② **`autoloop.py`** — `ALLOW_LOCAL_ENV`(`AUTOLOOP_ALLOW_LOCAL`, 기본 0)·`allow_local()`·`ask_cloud()`를 두고 아이디어·지시 생성 두 자리를 `ask_cloud`로 바꿨습니다. 수박이는 **기본이 클라우드 무료 API 전담**이고 `AUTOLOOP_ALLOW_LOCAL=1` 또는 `cli auto-loop --allow-local`일 때만 로컬까지 닿습니다. ③ **`ollama_worker.py` 신설** — 로컬 Ollama만 부르는 가벼운 워커(클라우드 폴백 없음, 서버·모델이 없으면 그 작업을 `error`로 남김)로 `check-links`(HEAD→GET 폴백, 404·5xx·연결 실패, 사이트맵 인덱스 한 단계 추적, 마크다운·JSON 리포트)·`summarize`(자막 타임스탬프 제거, 3~5줄)·`draft-quiz`(StudyQuest `QuizQuestion` 모양 `{id,type,prompt,options,answerIndex,explain,rewatchAtSec}`, JSON 파싱 실패 시 원문을 `ollama_out/*.raw.txt`에 남김)를 처리합니다. 결과는 `tools/monomint/ollama_out/`에만 남고 **자동 발행 없음**(꼬망·쪼꼬 검수용). 큐는 `ollama_jobs.json`(`pending`/`running`/`done`/`error`, 200건 상한)이고 `enqueue`로 넣고 `run`/`watch`로 비웁니다(`STOP` 파일이면 watch 종료, 30분 넘게 `running`인 작업은 죽은 실행으로 보고 한 번 다시 대기시킴). ④ **운영** — `tools/monomint/launchd/com.monomint.ollama-worker.plist`와 `docs/repo-map.md` §4(두 일꾼 분리 표 + 설치 한 줄 `cp … ~/Library/LaunchAgents/ && launchctl bootstrap …`)를 넣었습니다. `.gitignore`에 `ollama_out/`·`ollama_jobs.json`을 더했습니다.
- **검증(2026-12-12, 로컬)** — `python3 -m py_compile tools/monomint/*.py` 통과, `python3 -m unittest discover -s tools/monomint/tests -q` **405개 통과**(기존 342 + 신규 63: `test_router_cloud_only` 15 — 기본 꺼짐·환경변수 켜기·cloud_only 체인에 로컬 없음·`OLLAMA_PRIORITY=first`여도 로컬 미포함·cloud_only 호출이 로컬을 안 부름·인자가 환경변수를 이김·모드별 캐시 분리·`allow_local` 기본/켜기·`ask_cloud` 인자 전달·`make_task`/`make_idea`가 cloud_only로 부르는지·CLI `--allow-local` 환경변수 설정 / `test_ollama_worker` 47 — JSON 펜스·잘린 꼬리 구제, 4지선다·OX·문자열 정답·정답 없는 문항 탈락·상한, HEAD 405→GET·404·500·연결 실패, 사이트맵 인덱스, 링크 리포트 파일·중복 제거, 요약 5줄 상한·타임스탬프 제거·길이 상한, 퀴즈 정규화(id·missing·JSON 저장·검수 표시)·JSON 아님/정답 0개 실패·원문 보존·문항 수 상한, 올라마 없음/반복 루프/빈 응답 실패·클라우드 미호출, 큐 중복 방지·done/error 전이·limit·200건 상한·깨진 큐 읽기·죽은 running 복구, watch 1회/STOP/예외 무중단, status 문구, CLI status·check-links 실패·enqueue 파싱·--arg 오류·draft-quiz 실패·도움말).

### Changed
- **자율 봇이 이미 있는 버튼·기능을 중복 추가하지 못하게 가드 — `autoloop.py` 태스크 프롬프트 + `repo_agent.py` 실행 규칙** — 12/12 밤 사이 봇이 `Monomint.ReviewReply`에 "계약서 검사 결과 복사/공유" 버튼을 46번 겹쳐 붙이고, 그 과정에서 ClauseGuard 페이지를 옛 리뷰 답글 페이지로 덮어쓴 일(라이브는 `465b15d` 기반으로 복구, 커밋 `fa7b885`)을 되풀이하지 않기 위한 규칙입니다. ① `autoloop.NO_DUP_RULE` 상수를 신설해 매 회차 지시를 만드는 `TASK_PROMPT`에 `금지:` 줄로 넣었습니다("이미 있는 버튼·기능·문구는 다시 추가·복제하지 않는다(중복 금지). 새 기능은 지금 페이지에 없는 것만 고른다."). ② 실행 쪽 `repo_agent.RULES`에 9번 규칙을 더했습니다 — 같은 동작의 버튼·링크·안내문 중복 0개, 지시가 이미 있는 기능을 가리키면 새 복사본을 만들지 말고 그 요소의 문구·위치만 다듬는다. ③ 테스트 2개 신설(`test_always_busy.TaskTest.test_task_prompt_forbids_duplicate_features`, `test_repo_edits.ImproveEditsTest.test_improve_forbids_duplicate_buttons`)로 두 프롬프트에 규칙이 실제로 실리는지 확인합니다.
- **검증(2026-12-12, 로컬)** — `python3 -m unittest discover -s tools/monomint/tests -t . -q` **342개 통과**(기존 340 + 신규 2).

### Added
- **`08-dodge-rush` — 한 손 피하기 게임(v1.0.0), 포털 NO.08·사이트맵·QA `DODGE` 스모크까지** — 12/12 04:01 회차의 게임 2/2입니다(07 라이브·PASS 확인 후 착수). ① **핵심 루프** — 세로 3차선 무대에서 탭한 x가 속한 차선으로 즉시 이동(90ms transform)해, 위에서 떨어지는 장벽을 피합니다. 장벽은 한 번에 1~2차선만 막고 **항상 최소 1차선은 비우며**(2개는 인접 차선만, 같은 차선 3연속 금지), 스폰 간격은 0.9초→0.36초(8초마다 −0.06초), 낙하 속도는 360→760px/s(5초마다 +25)로 빨라집니다. ② **점수** — `버틴 시간(초)×10 + 구슬×3`, 속도 표시는 10초마다 +1. ③ **실드·구슬** — 구슬은 2.6초마다 등장해 +3점, 그 자리에 8% 확률로 실드(◇)가 나오고 최대 1개 보유·장벽 1회를 부수고 1초 무적입니다. ④ **일시정지** — `blur`·`visibilitychange(hidden)`·`Esc`·HUD 버튼으로 진입하고 계속하기는 3·2·1 카운트다운 후 이어집니다(일시정지 중에는 스폰·점수·시간이 모두 멈추고 복귀 시 `dt` 상한 50ms로 시간이 튀지 않음). ⑤ **재시작** — 죽으면 350ms 화면 흔들림(모션 줄이기에서는 생략)+파편 후 결과 카드, `한 번 더`는 300ms 뒤·무대 탭은 카드가 뜨고 600ms 뒤에만 먹도록 해 죽자마자 실수로 다시 시작하는 일을 막았습니다. ⑥ **KO/EN** — 공용 `assets/i18n.js` 위에 앱 사전 50여 키(HUD·결과 카드·공유 문구·보조기기 라벨)를 얹어 `?lang=en`이 H1·시작 버튼·결과 카드까지 함께 바꿉니다. ⑦ **저장·사운드** — `localStorage['monomint.dodgerush.v1']`=`{best, plays, muted}` 하나뿐이고, 구슬 핑·실드 획득·장벽 파쇄·충돌 thud·차선 whoosh를 WebAudio로 런타임 합성합니다(외부 음원 0). ⑧ **가이드** — `guide.html` 5절(닷지 러시란/오래 버티는 5가지/실드와 구슬의 규칙/점수 구간/FAQ 6문항)에 시간대별 속도·장벽 간격 표와 화면 문구와 글자 단위로 일치하는 `FAQPage` JSON-LD를 넣었습니다. ⑨ **검사 신설** — `tools/qa.py`에 `DODGE rush` 스모크: 시작→카운트다운→`run`(가운데 차선), 보드 1/6·5/6 탭으로 차선 0·2 이동, `spawn(lane, 0)` 충돌로 `over`+결과 카드, `tick(10000)`으로 10초·점수>90·HUD 속도 2, `blur` 일시정지·계속하기 후 경과 시간 불변, 최고 점수 저장·새로고침 후 HUD 유지, `spawn()` 100회에서 빈 차선 ≥1·인접 2차선·3연속 반복 0을 확인합니다.
- **검증(2026-12-12, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0, `SEQMEM sequence ok`·`DODGE rush ok`, `EN ?lang=en (12 views)`, `CARDS portal equal ok`).

### Added
- **`07-sequence-memory` — 순서 기억 신규 미니게임(v1.0.0), 포털 NO.07·사이트맵·QA 스모크까지** — 2026-12-11 지시("게임을 내일 두개 채우자고 프로토타입이어도 좋으니")에 따라 12/12 04:01 회차의 게임 1/2로 제작했습니다. ① **핵심 루프 하나** — 3×3 타일이 켜진 순서를 그대로 누르고, 단계를 넘길 때마다 순서 끝에 한 칸이 붙습니다(3칸 시작, 최대 25칸). 누르는 데 시간 제한은 없고, 점등은 칸당 0.46초·10단계부터 0.02초씩 짧아져 하한 0.30초입니다. 단계마다 두 번의 기회가 있어 첫 실패는 같은 순서를 처음부터 다시 보여 주는 재도전, 두 번째 실패에 판이 끝납니다. ② **점수** — 마지막으로 통과한 단계가 점수이고(`최고`는 최댓값만 저장), 1~3 첫걸음 / 4~6 익숙해지는 중 / 7~9 평균 언저리 / 10~12 좋아요 / 13+ 놀라운 기억의 재미용 등급 한 줄을 결과 카드에 붙였습니다. ③ **접근성·조작** — 탭·클릭과 키보드 `1~9`(좌상→우하), 점등 중 탭은 판정하지 않고 무대 테두리로 한 번만 힌트, `aria-live="polite"` 상태 문구, 타일 320px에서도 44px 이상, `prefers-reduced-motion`이면 점등을 색 변화만으로 처리합니다. ④ **KO/EN** — 공용 `assets/i18n.js` 위에 앱 사전 60여 키(`doc.title`·`h1`·`phase.*`·`result.*`·`tier.1~5`·`share.text` 등)를 얹어 `?lang=en`과 언어 버튼이 H1·시작 버튼·상태 문구·결과 카드까지 함께 바꿉니다. ⑤ **저장·사운드** — `localStorage['monomint.seqmem.v1']`=`{best, plays, clears, muted}` 하나뿐이고, WebAudio 사인파 9음(칸별 고정 주파수)·클리어 상승 2음·실패 하강 2음을 런타임 합성합니다(외부 음원 0). ⑥ **가이드** — `guide.html` 5절(게임이란/외우는 요령 5가지/평균 단계/두 번의 기회/FAQ 6문항)에 단계·순서 길이·누르는 총 횟수 표(23단계 25칸 322회)와 화면 문구와 글자 단위로 일치하는 `FAQPage` JSON-LD를 넣고, 본문을 1,800자 이상으로 채웠습니다(2,500자는 12/17 애드센스 점검 때 보강). ⑦ **검사 신설** — `tools/qa.py`에 `SEQMEM sequence` 스모크: `시작하기`→`show`→3.5초 안 `input`(3칸), 주입한 순서 `[0,4,8]`을 그대로 눌러 2단계 진입·재점등, 2단계에서 한 번 틀려 같은 단계 `retry`·두 번째 실패에 `over`+결과 카드, `best` 저장·새로고침 후 HUD 유지, 영어 모드의 H1·시작 버튼·결과 카드, `prefers-reduced-motion`에서 점등 전환 0을 확인합니다. ⑧ **이미지 0** — 타일·점·번호 전부 CSS이고 외부 폰트·프레임워크·서버·로그인은 없습니다.
- **검증(2026-12-12, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(11페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0, `SEQMEM sequence ok`, `EN ?lang=en (9 views)`, `CARDS portal equal ok`).

### Added
- **검증 체계 G1~G5·무한루프 컷·6개 저장소 QA 100% 커버리지 (`1962e50` · `9e3b25b` · `dad9c90` · `d04b329`)** — ① `tools/monomint/gate.py` 신설로 G1(편집 무결성)~G5(기능·QA) 명시적 판정 기준표, 최종 결과물 1회 일괄 평가, 불합격 시 전체 항목 모아서 최대 2회 수정 후 롤백 구현(단위 테스트 340개 PASS). ② `tools/monomint/router.py`에 로컬 Ollama `repeat_penalty=1.15` 및 동일 줄/구절 4회 이상 반복 시 5분 쿨다운·다음 제공자 폴백 가드 추가. ③ `tools/monomint/repos.py`에 `Monomint.Services` 별칭(`/repo services`) 추가 및 6개 저장소 라벨 현행화(`813fccd`). ④ `docs/repo-map.md` 생성 및 `Monomint.ClipBrief` `tools/qa.py` 신설(`87546e3`, 라이브 21단계 스모크 PASS)로 6개 저장소 전체 자동 QA 연결 완료.

### Fixed
- **포털 3열 카드가 폭을 똑같이 나눠 갖고, 카드 하단 알약이 더는 잘리지 않는다 — 사이트 v1.9.2** — 대표가 데스크톱 3열 화면 스크린샷을 보내며 "보이지 이거 잘리는거 우측에?"라고 짚은 결함입니다. ① **원인** — `.grid`의 데스크톱 3열이 `1.15fr 1.15fr .78fr`이라 3번째 카드(`1초 결정기`)만 206px로 찌그러졌고, 그 폭(안쪽 172px)에 `가이드·활용 예시`(134px) + `바로 쓰기`(76px)를 넣으려니 두 번째 알약이 29px로 눌려 글자가 카드 오른쪽에서 잘렸습니다. 카드에 `overflow:hidden`이 있어 DOM에서는 넘쳐도 화면에서는 "잘린 채로" 보였습니다. ② **균등 배분** — `.grid`를 `minmax(0, 1fr)`(모바일 1열) · `repeat(2, minmax(0, 1fr))`(600px 이상) · `repeat(3, minmax(0, 1fr))`(880px 이상)로 바꿔 같은 줄 카드의 폭이 정확히 같습니다(실측 320 292 / 600 275 / 900·1024·1280 272px, 세 카드 Δ0px). `.card`에 `min-width: 0; width: 100%`를 더해 긴 제목·설명이 열 폭을 밀지 않게 했습니다. ③ **하단 바** — `.card-aux`는 한 줄 고정(`flex-wrap: nowrap`)에 좌우 여백을 16→13px, 알약 좌우 패딩을 13→11 / 12→10px로 줄여 3열 최소 폭(272px)에서도 두 알약이 한 줄에 들어갑니다(가장 넓은 조합 232px ≤ 안쪽 246px). 알약 글자는 `<span>`으로 감싸 `text-overflow: ellipsis`를 걸었습니다 — 영어 문구처럼 더 길어지는 날에도 카드 밖으로 나가지 않고 알약 안에서 줄어듭니다. ④ **44px 유지** — 알약 높이는 `--mm-tap`(44px) 그대로입니다. ⑤ **검사 신설** — `tools/qa.py`의 `CARDS portal equal`(§6.9): 320·390·600·720·900·1024·1280에서 같은 줄 카드 폭 차이 ≤1px, `.card-main`·`.card-aux`·`.card-guide`·`.card-daily`·`.cta`·`.tags`·`.state`가 카드 좌우 경계를 넘지 않을 것, 알약 `scrollWidth ≤ clientWidth`, 한 카드의 두 알약이 같은 줄에 있을 것을 잰다. ⑥ **음성 대조** — 고치기 전 라이브에 이 검사를 돌렸을 때 900·1024·1280에서 `card widths differ by 98px [304.7, 304.7, 206.6]`·`card-daily "바로 쓰기 →" 76>29`로 FAIL해, 화면에서 본 결함을 그대로 잡아냈습니다. ⑦ **버전** — 사이트 v1.9.2(포털·법적 문서 pill, `portal.css`·`brand.css`·`legal.css`·`i18n.js` 쿼리), 게임·앱 버전은 그대로입니다. `QA.md` §4 버전표·§6.9·체크리스트를 함께 갱신했고, 공용 `portal.css`가 바뀌었으므로 도구함(`Monomint.Services`)도 같은 파일로 갱신했습니다.
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(9페이지 × 390·320·1280 + `CARDS portal equal (7 widths, max Δ0 px)`).

### Added
- **`router.py`에 Z.ai GLM 무료 제공자(`zai`) — 무료 `glm-4.7-flash`가 클라우드의 마지막 줄이자 Ollama·Gemini CLI 바로 앞** — "깃허브 붙여 달라"는 요청이었지만 **GitHub Models는 2026-07-30에 전면 종료**되어(공식 문서·체인지로그: playground·모델 카탈로그·inference API·BYOK 모두 폐쇄, 대체는 카드가 필요한 Microsoft Foundry) 붙여도 한 번도 답하지 못합니다. 그래서 같은 취지(카드 없이 계속 쓰는 무료 한도)를 실제로 해 주는 Z.ai GLM Flash로 대신했습니다. ① **등록** — `PROVIDERS` 끝에 `("zai", "ZAI_API_KEY", "Z.ai GLM")`을 넣어 `status`·`test-ai`·사용량 줄에 그대로 잡히고, `MODEL_CANDIDATES["zai"]`는 무료 모델 두 개(`glm-4.7-flash` → `glm-4.5-flash` 폴백)입니다. ② **호출** — OpenAI 호환 `https://api.z.ai/api/paas/v4/chat/completions`, `Authorization: Bearer <ZAI_API_KEY>`, `max_tokens`·`temperature`·`stream:false`. 무료 Flash가 `content`를 비우고 `reasoning_content`만 주는 경우가 있어 두 자리를 모두 읽습니다. ③ **체인** — `fallback` 티어를 `openrouter/free` → Cloudflare → **`glm-4.7-flash`** → (Gemini CLI) → (Ollama)로 두어, 앞의 무료 클라우드가 모두 키 없음·한도·서킷 브레이커로 막혔을 때만 닿고 평상시 지연은 늘지 않습니다(키가 없으면 `provider_ready`가 조용히 건너뜀). 404는 1시간, 429·5xx는 10분 쿨다운으로 다음 줄로 넘어갑니다. ④ **맥미니 설정** — `.env`에 `ZAI_API_KEY=...` 한 줄. 키는 https://z.ai → API Keys → **Standard key**(Coding Plan 키 아님)로 발급합니다(이메일 가입, 카드 불필요).
- **검증(2026-12-11, 로컬)** — `python3 -m unittest discover -s tools/monomint/tests -p 'test_*.py' -q` **313개 통과**(신규 `test_router_zai.py` 16개: 등록·모델 이름·`providers_for`·체인 위치(cloudflare 뒤·Ollama 앞)·요청 URL/헤더/본문·`zai/` 접두사 제거·`reasoning_content` 구제·키 없음 건너뛰기·404 다음 모델·429→10분 쿨다운·Ollama 폴백·`/status` 표기).
- **포털 푸터에 검은망고 제휴 배지 — `/service/monomint` 소개 카드로 가는 200×52 한 줄** — 검은망고의 기존 카드(`https://www.mangomarket.ai.kr/service/monomint`)를 이 미니게임 아케이드 소개로 그대로 쓰기로 해서, 포털 `index.html` 푸터의 문구·링크 아래에 배지를 넣었습니다. 배지는 지정된 스니펫 그대로입니다 — 링크 `?ref=monomint&src=badge`, `target="_blank" rel="noopener"`, `alt="검은망고에서 만나보세요"`, 원본 200×52 SVG. ① **자리** — `.mm-foot-links` 아래 `.mm-foot-badge` 한 줄(가운데 정렬, 위 12px 여백). ② **탭 영역** — `img`의 `display:block`이 인라인 베이스라인 여백을 없애 링크 히트 영역이 정확히 200×52입니다(390·320·1280 실측 모두 200×52). ③ **스타일 위치** — 새 클래스 두 줄은 포털 페이지의 `<style>`에만 두어 공용 `assets/portal.css`·`brand.css`(다른 페이지가 같은 `?v=1.9.1`로 캐시)를 건드리지 않았습니다. 사이트 버전 pill(v1.9.1)과 게임 버전은 그대로입니다. ④ **확인** — 배지 SVG·대상 페이지 모두 HTTP 200, 3해상도 스크린샷에서 흰 알약·200×52·가운데 정렬·푸터 여백을 확인했습니다.
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(9페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0·pill 일치, `GAME daily`·`RESULTCARD 01`·`FIVESEC challenge`·`QUICKDECISION coin`·`EN ?lang=en`·`LEGACY 02/05 moved`).

### Changed
- **게임과 도구를 분리 — `02-salary-2027`(v1.1.6)·`05-prompt-builder`(v1.1.0)를 새 저장소 `Monomint.Services`(도구함)로 넘기고, 이 사이트는 게임 전용으로 정돈** — 대표 지시("게임과 도구를 분리")에 따랐습니다. ① **이관** — 두 앱의 파일 내용은 그대로 두고, 안에 박혀 있던 절대 주소만 새 사이트로 바꿨습니다(`canonical`·`og:url`·`og:image`·`twitter:image`·JSON-LD `@id`/`url`/`publisher.url`·`app.js`의 공유 링크 `LIVE_URL`·GitHub 링크). 앱 안의 상대 경로(`../../assets/…`)는 두 저장소의 폴더 깊이가 같아 그대로 동작합니다. 공용 `assets/`(brand.css·portal.css·legal.css·i18n.js·아이콘 4종)도 그쪽에 복사했고, 05가 "함께 쓰는 도구"로 걸던 1초 결정기 카드는 **게임 아케이드로 가는 카드**로 바꿨습니다(KO/EN 사전의 `tools.decide` 두 키를 `tools.arcade`로 교체). ② **옛 주소는 지우지 않았다** — `apps/02-salary-2027/`·`apps/02-salary-2027/guide.html`·`apps/05-prompt-builder/`·`apps/05-prompt-builder/guide.html` 네 주소는 이미 네이버·구글에 색인되고 공유된 링크가 있어서, **`meta refresh` + `location.replace` + `rel="canonical"`(새 주소) + `noindex,follow`** 를 쓴 짧은 리다이렉트 페이지로 남겼습니다(404 없음, 스텁 자신은 색인되지 않음). 앱 파일(`app.js`·`style.css`·`05/i18n.js`·`02/manifest.webmanifest`)은 스텁에 필요 없어 지웠습니다. ③ **포털** — 카드 그리드에서 02·05를 빼고 `01`·`03`·`04`만 남겼으며, 상단 바에 `도구함` 칩, 히어로 문장과 푸터에 `Monomint.Services` 링크를 넣었습니다. 히어로 H1은 `한 손으로, 매일 쓰는 도구함.`에서 **`한 손으로, 매일 한 판.`** 으로, lede·`description`·`og:title`·`twitter:title`도 게임 기준으로 고쳤습니다(이제 "도구함"은 도구 사이트의 이름이라 두 사이트가 같은 말을 쓰면 섞입니다). ④ **`sitemap.xml` 13→9 URL**, `tools/qa.py` 대상 13→9페이지. qa.py는 계산기 회귀(§2)·05 조립 검사(§6.6)를 도구함의 `tools/qa.py`로 넘기고, 대신 **`LEGACY 02/05 moved` 검사(§6.8)** 를 새로 넣었습니다 — 옛 4주소가 200이고 본문에 새 주소가 있으며 `rel="canonical"`이 새 주소를 가리키는지. ⑤ 문서 동기화: `QA.md`(대상 9페이지·§2 위치 이동·§6.1/§6.2/§6.3 예시·§6.4b 영어 표·§6.8 신설·체크리스트·변경 이력), `DESIGN.md` 페이지 맵, `README.md` 머리말·02 절.
- **`04-quick-decision` — 존재하지 않는 `apps/03-fortune/`(라이브 404)을 가리키던 `오늘의 운세 보기 →` 링크를 `도구함 둘러보기 →`(Monomint.Services)로 교체** — 2026-12-11 16:15 커밋 `78bb73c`가 결과 카드 아래에 넣은 링크인데, 그 운세 페이지는 어느 저장소에도 없고 라이브에서 404였습니다(qa.py는 이 링크를 검사하지 않아 통과해 있었음). 링크를 없애지 않고 **실제로 있는 페이지**(도구함)로 돌리고 탭 영역을 44px로 맞췄습니다(`inline-flex` + `min-height:44px`). 결과 카드 줄은 `결과 복사` 칩과 같은 높이입니다.

- **개인정보처리방침(v1.2)·이용약관(v1.1) — 도구가 빠진 사실을 문서에 맞춤** — 계산기 저장 키(`monomint.salary2027.v1`)와 GA4 `calc_compare` 항목이 방침 2·3절에 남아 있었는데, 이제 이 사이트는 그 값을 만들지 않습니다. 2절 저장 목록에서 그 키를 빼고 "계산기·프롬프트 조립기는 2026-12-11에 `Monomint.Services`로 옮겼고, 입력값·저장 키는 도구함의 방침이 다룬다"는 문단을 넣었습니다. 3절 GA4 목록에서 계산기 이벤트를, 본문에서 "게임과 계산기" 표현을 뺐습니다. 약관 3절은 "계산기·게임 결과의 성격"에서 **"게임 결과의 성격"** 으로 바꾸고, 옮긴 두 도구의 결과 성격은 도구함 약관을 보라고 안내했습니다. 두 문서 모두 같은 날 버전을 올리고(방침 1.1→1.2, 약관 1.0→1.1) 개정 이력을 한 줄 더했으며, "웹아케이드·계산기·가이드" 같은 남은 표현도 게임 기준으로 정리했습니다.

### Added
- **`tools/qa.py` — `LEGACY 02/05 moved` 검사(§6.8)** — 옛 4주소(02 앱·가이드, 05 앱·가이드)를 HTTP로 받아 200인지, 본문에 새 주소(`https://monomint-lab.github.io/Monomint.Services/apps/…`)가 있는지, `rel="canonical" href="…"`이 새 주소인지 본다. 스텁을 지우거나 canonical을 빠뜨리면 FAIL한다.
- **검증(2026-12-11, 라이브)** — `python3 tools/qa.py --live` **PASS·WARN 0**(9페이지 × 3해상도 + 사이트맵 9 URL 200 + `GAME daily`·`RESULTCARD 01`·`FIVESEC challenge`·`QUICKDECISION coin`·`EN ?lang=en`·`LEGACY 02/05 moved`, 커밋 `75994b2`).
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(9페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0·pill 일치, `GAME daily`·`RESULTCARD 01 (390/320)`·`FIVESEC challenge`·`QUICKDECISION coin`·`EN ?lang=en (6 views)`·`LEGACY 02/05 moved`). 도구함 쪽은 `projects/monomint-services`에서 `python3 tools/qa.py` **PASS·WARN 0**(7페이지 + 계산 회귀 `2,611,530 / 2,604,590` + `PROMPTBUILDER preset` + `EN ?lang=en (6 views)` + 포털 06 타일·내부 링크).

### Fixed
- **`01-orbit-merge` v1.9.1 — 화면에 없던 "오늘 점수 복사 + 조합 표" 블록을 결과 패널 안으로 옮겼다** — 자동 루프가 게임 화면 하단에 붙여 둔 이 블록은 `.stage`의 `overflow:hidden`에 잘려 **DOM에만 있고 화면에는 보이지 않았습니다**("화면안으로" 지시). ① **옮긴 자리** — 게임오버 패널의 이번 판 요약 세 칸 바로 아래 카드 하나로 들어갑니다. 판이 끝난 직후가 점수를 남길 순간이고, 남은 자리도 가장 넓습니다(390 결과 패널 402→499px, 스테이지 680px 안). ② **내용** — 44px 한 줄 버튼 `오늘 점수 복사`(탭하면 `Orbit Merge · 오늘 1,234점 · 최고 3,456점` 한 줄이 클립보드로, 브라우저가 막으면 결과 칸에 글자를 띄워 직접 복사)와 합성 사다리 `1+1→2 … 6+6→폭발` 6칸(390은 한 줄 6칸, 320은 3×2 — 칸 폭이 글자보다 좁아지면 접히도록 했고 어느 칸도 잘리지 않습니다). ③ **이름 정리** — "랜덤 조합 추천 표"는 무작위 추천이 아니라 합성 규칙표라 화면·스크린리더 이름을 `합성 표`/`Merge table`로 바로잡았습니다. ④ **스타일** — 브랜드에 없는 `--mm-primary`·`--mm-text`·`--mm-text-muted` 변수를 버리고 `assets/brand.css`의 민트 토큰(`--mm-mint`·`--mm-ink`·`--mm-soft`)과 `--line`을 썼으며, 인라인 스타일과 `alert()`는 없앴습니다. ⑤ **KO/EN** — 버튼·표 이름·6번째 칸·복사 문구·토스트를 사전에 넣어 언어를 바꾸면 그 자리에서 함께 바뀝니다(`scoreCopy.text`·`toast.scoreCopied`·`table.burst`). ⑥ **기록** — 복사는 GA4 `share_result`(`method: clipboard`)로 셉니다. 개인정보처리방침 2절이 나열한 기기 저장 키에 **새 키는 없습니다**(오늘 점수는 저장하지 않고 그 판의 값과 최고 점수를 그대로 씁니다). ⑦ **검사 신설** — `tools/qa.py` `RESULTCARD 01`(§6.7): 결과 패널을 잠깐 보이게 해 카드·패널이 스테이지 사각형 안에 있는지, 안쪽 스크롤이 0인지, 복사 버튼이 44px 이상인지, 사다리 칸이 6개이고 글자가 잘리지 않는지 390·320에서 잰다.
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0·pill v1.9.1 일치, `GAME daily`·`RESULTCARD 01 (390/320)`·`FIVESEC challenge`·`QUICKDECISION coin`·`PROMPTBUILDER preset`·`EN ?lang=en (9 views)`·`CALC 2,611,530 / 2,604,590`). 실측: 결과 패널 390 499px(스테이지 680)·320 423px(478) 모두 안쪽 스크롤 0, 복사 버튼 310×44 / 254×44, 사다리 칸 잘림 0, 영어 패널도 547px로 화면 안. 클릭 시 클립보드 `Orbit Merge · 오늘 166점 · 최고 0점` / `Orbit Merge · today 166 · best 0`, 토스트 `오늘 점수를 복사했어요` / `Today's score copied`, 언어를 한국어로 되돌리면 문구가 그대로 복귀. 가이드 04장에 결과 패널 카드 설명 한 줄과 버전(v1.9.1) 반영.

### Added
- **KO/EN 글로벌화 — `01-orbit-merge`(v1.9.0)·`03-five-sec`(v1.1.0)·`05-prompt-builder`(v1.1.0)가 접속자의 언어로 답한다** — "목표인 100억 달성을 위해 해외에도 풀겠다"는 지시에 따라 게임 2종과 범용 도구 1종을 같은 방식으로 열었습니다. ① **공용 스위치 `assets/i18n.js`** — 언어는 `?lang=ko|en` > `localStorage('monomint.lang')` > `navigator.language`(`ko*`는 한국어, 그 밖은 영어) 순서로 정해지고, `<html lang>`·`<html data-lang>`·`og:locale`·`<title>`·meta description(og·twitter 포함)·JSON-LD `inLanguage`까지 함께 바뀝니다. 마크업 훅은 `data-i18n`·`data-i18n-html`·`data-i18n-aria-label`·`data-i18n-title`·`data-i18n-placeholder`·`data-i18n-content`, 토글 자리는 `[data-lang-slot]`입니다. 토글은 **44×44 한 칸에 KR·EN을 세로로 두고 현재 언어만 민트로 켜는 버튼** 하나(320px HUD에도 들어가고, 두 글자가 다 보여 상태를 헷갈리지 않습니다). ② **한국어는 마크업 그대로** — 사전이 없거나 로드에 실패하면 예전 한국어 화면이 그대로 나오고, 사전에 없는 키는 화면 글자를 건드리지 않습니다(키 문자열이 화면에 새는 일 없음). ③ **사전** — `apps/01-orbit-merge/i18n.js`(95키: 시작 패널 규칙 10줄·HUD·기록 시트·점수 분포·주간 스트립·공유 문구·캔버스 배지 `상승 N수`/`꽉 찬 열 N/2`·화면 낭독기 보드 요약), `apps/03-five-sec/i18n.js`(등급 5종·도전장·결과·공유·기록 시트), `apps/05-prompt-builder/i18n.js`(UI 전체 + **프리셋 6종·메일 하위 4종·오늘의 프롬프트 30개**의 영어 데이터 `window.MM_DATA_EN`). ④ **토글 자리** — 01·03은 전체 화면 오버레이가 HUD를 덮어서 시작/결과 패널 머리(01은 HUD 우측, 오버레이 밖)에, 05는 상단 바 오른쪽에 두었습니다. 03은 시작 패널 머리(버전 pill 옆)와 결과 패널의 빈 우상단, 01은 오버레이 밖 HUD 우측입니다. ⑤ **언어를 바꿔도 저장값·진행 중인 판·입력한 글은 그대로**이고 화면 문구만 다시 그립니다(01 `relabel()`, 03 `relabel()`, 05 데이터 스왑 후 재렌더). ⑥ **가이드 3장**은 한국어 본문을 유지하되 영어 접속자에게 *"This guide is written in Korean for now."* 배너 한 줄과 앱으로 돌아가는 링크를 보여 줍니다(`assets/i18n.js` 재사용). ⑦ **`docs/puzzle-dungeon-roadmap.md`에 8-3a KO/EN 기본 규격**을 추가했습니다 — `07-mint-dungeon`은 Phase 1부터 `i18n.js` 포함 5파일, 같은 스위치 재사용, 두 갈래 검사가 완료 기준입니다(1줄 지시문도 5파일·KO/EN으로 갱신).
- **검증 도구 — `tools/qa.py`가 두 갈래로 잰다** — ① 모든 한국어 컨텍스트에 `locale="ko-KR"`을 고정했습니다. **로케일을 안 건 Chromium은 `en-US`**라서, 접속자 언어로 답하는 사이트에서는 한국어 회귀 검사가 영어 화면을 읽어 무너집니다(사이트 결함이 아니라 검사 절차의 문제). ② **`EN ?lang=en` 검사 신설** — 01·03·05를 390·320·1280에서 열어 `<html lang="en">`, `#startBtn`="Start"(01·03)·`#dailyBtn`="Fill today's prompt"(05), 05 프리셋이 `## Role`로 시작하고 `#qualityCount`가 `N of 5 fields filled`, 콘솔 0·가로 스크롤 0, 탭<44 0을 확인하고 **영어 화면에 남은 한글은 문구와 함께 WARN**으로 찍습니다(사전 등록을 잊은 자리를 잡는 줄). 기대 pill은 01 `v1.9.0`·03 `v1.1.0`·05 `v1.1.0`으로 올렸습니다. ③ `tools/itch_pack.py` 신설 — itch.io용 zip을 다시 만들 때마다 손으로 경로를 고치지 않도록 `apps/01-orbit-merge/`+`assets/i18n.js`를 모아 `../../assets/`→`assets/`, 포털·법적 문서 링크→라이브 절대 주소로 바꿔 `downloads/orbit-merge-itch.zip`을 만듭니다.
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 390·320·1280, 콘솔 0·가로 스크롤 0·탭<44 0·pill 일치, `GAME daily`·`FIVESEC challenge`·`QUICKDECISION coin`·`PROMPTBUILDER preset`·`EN ?lang=en (9 views)`·`CALC 2,611,530 / 2,604,590`). 손으로 확인: 01 시작 패널·기록 시트·HUD·게임오버 패널, 03 시작/결과/도전장/기록 시트, 05 프리셋 6종·메일 하위 4종·오늘의 프롬프트·템플릿 저장·복사 토스트가 영어로 나오고, 토글을 되돌리면 한국어 문구가 **글자 단위로 원래대로**(`## 역할`, `5칸 중 5칸`, `[ ] 자리가 1개`, `복사했어요`) 돌아옵니다. itch zip은 13파일 160KB로 다시 묶었습니다.

### Changed
- **`01-orbit-merge` — 같은 날 자동 루프가 결과 화면에 붙인 "조합 복사" 버튼은 새 카드로 합쳤다** — `git pull --rebase`로 들어온 `7e44e75`가 게임오버 `.over-row`에 세 번째 버튼(`조합 복사`)을 넣어 두었는데, 위 v1.9.1 카드의 `오늘 점수 복사`와 **같은 일을 하는 중복**이었습니다(같은 판 점수를 클립보드로). 그 버튼은 인라인 `onclick`·`alert()`·사전에 없는 `scoreCopy.twitter` 키를 쓰고 있어 영어 화면에서는 `조합 복사`가 한글로 남고, 320px에서는 결과 버튼이 세 칸으로 좁아집니다. 그래서 그 버튼은 지우고 카드의 버튼 하나로 합쳤습니다(토스트·언어 전환·44px). 트위터/X 공유 링크 자체는 아직 없습니다 — 필요하면 다음 회차에 `share_result`와 같은 방식으로 따로 붙이는 것이 맞습니다.
- **같은 날 먼저 올라온 자동 커밋과 합치며 정리한 것** — 이번 회차 작업 중에 자동 루프가 `02-salary-2027`(v1.1.5)·`04-quick-decision`(v1.1.3)·`01-orbit-merge`(오늘 점수 복사 블록)를 이미 push해 두어 `git pull --rebase --autostash`에서 `01/index.html`·`03/index.html`·`tools/qa.py` 세 파일이 충돌했습니다. ① 01 게임오버 패널은 그 커밋의 순서(점수 → 다시 하기)를 따랐고, ② 그 커밋이 03 `.fine`에 넣은 `기록 지우는 방법` 링크는 살려 한국어·영어 문장 양쪽에 같은 링크로 넣었으며, ③ 01 `.stage` 안에 들어간 `오늘 점수 복사`·`랜덤 조합 추천 표` 블록은 **지우지 않고** 문구 4개를 사전에 넣었습니다 — 다만 그 블록은 `.stage` 끝(742px)보다 아래(743~875px)에 놓여 `overflow:hidden`에 가려 **화면에 보이지 않습니다**(옮길지 지울지는 대표 결정 필요, QA 탭 영역만 44px로 맞춰 둠). ④ 02·04는 pill만 올라가고 `?v=`가 `1.1.1`·`1.1.0`에 멈춰 있어(QA.md §4 P1) 쿼리를 각각 `1.1.5`·`1.1.3`으로 맞췄고, `QA.md` 버전표도 같은 값으로 동기화했습니다.
- **`repo_agent`(Web-Arcade 밖 저장소 개선)를 `files` 전체 쓰기 → `edits` 부분 치환으로 전환 — 로컬 7B JSON 잘림 해결** — 맥미니 수박이에서 `20261211-115822-22`(`/improve repo:root 포털 카드마다 …`)가 `RuntimeError: 모델이 파일 JSON을 주지 않았다: {"files":[{"path":"index.html","content":"<!doctype html>…`로 실패했습니다. 원인은 `repo_agent.improve()`가 `{"files":[{"path":"…","content":"파일 전체"}]}`를 요구해, 올라마 `qwen2.5-coder:7b`의 출력 토큰 한도에서 JSON이 문장 중간에 끊긴 것입니다(같은 배치 `20261211-115822-19`는 모델이 "`index.html` 소스가 도중에 생략되어 전체 파일을 재구성할 수 없다"고 답한 `files:[]`였고, 루트 `index.html`은 24,879자 중 12,000자 뒤에 포털 카드가 있어 프롬프트에서도 보이지 않았습니다). ① **출력 형식** — `agent.patch_app()`과 같은 `{"edits":[{"file":"index.html","find":"원문","replace":"바꾼 원문"}],"note":"…"}`로 바꿨습니다. **최대 3건**, `find`가 그 파일에 **정확히 한 번** 나올 때만 적용하고(`apply_edits`), 바꾼 결과가 `.py` compile·html 태그 짝·js/css 괄호·json 파싱을 통과하지 못하면 그 건은 건너뜁니다. 경로 탈출(`..`)·저장소 밖·텍스트가 아닌 확장자·없는 파일은 거부합니다. 출력이 짧아져 7B에서도 잘리지 않습니다(`max_tokens` 3,000, `want_json=True`). ② **잘린 응답 구제(`_salvage`)** — 그래도 JSON이 끊기면 문자열·중괄호 상태를 따라가며 **온전한 edits 객체만** 건져내 적용합니다(`note`는 "(잘린 응답에서 복구)"). ③ **발췌(`_window`)** — 12,000자를 넘는 파일은 앞부분(3,500자) + **지시 낱말이 걸린 30줄 창**을 보여 줍니다(카드→`card`·`article`, 링크→`href` 등 힌트). 생략 표시는 "파일에 없는 안내"라고 규칙에 명시해 `find`에 넣지 않게 했습니다. ④ **하위 호환** — 모델이 예전처럼 유효한 `files` JSON을 주면 그대로 처리하고(`_apply`), `/build`(새 파일)는 `files`(새 파일 전체) + `edits`(index.html 카드 링크만)로 나눠 받습니다. ⑤ **유지** — 적용 뒤 `_check_all()` 저장소 전체 점검을 통과해야만 커밋·푸시하고, 실패하면 스냅샷으로 되돌립니다. 공개 HTML의 `google-adsense-account`는 적용 뒤 한 번 더 맞추고, `from __future__ import annotations`(Python 3.9)도 그대로입니다. ⑥ **큐 정리** — `inbox.json`에서 같은 이유로 실패한 `20261211-115822-19`·`20261211-115822-22`와 12:12에 응답 없이 멈춘 `20261211-115822-21`을 `pending`으로 되돌렸고(`revive_reason` 기록), 예전 코드가 "apps/repo:…/ 를 찾지 못했다"로 `done` 처리한 중복 5건(`20261211-120026-33`~`37`)은 처리 경로를 적어 두었습니다. **검증(2026-12-11, 로컬)** — `python3 -m unittest discover -s tools/monomint/tests -t .` **294개 통과**(신규 `test_repo_edits.py` 22개: 단일 치환·중복 find 거부·3건 상한·문법 깨지는 치환 거부·적용 뒤 게이트 롤백·잘린 응답 복구·`files` 하위 호환·발췌), `py_compile` 통과. 실제 저장소 사본(루트 `index.html` 24,879자)에 모델 응답을 흉내 낸 잘린 edits JSON을 넣어 **1건 복구·적용·커밋**까지 확인했습니다(프롬프트 13,303자·`max_tokens` 3,000).
- **전 서비스 애드센스 태그 일괄 적용 — Web-Arcade 11페이지 전부, 그리고 새 앱에도 기본 포함** — 승인 심사에서 "사이트 소유 확인"과 광고 로더가 페이지마다 빠짐없이 있어야 해서, `</head>` 직전에 두 줄을 같은 모양으로 넣었습니다: `<meta name="google-adsense-account" content="ca-pub-4329093663684341">` + `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-4329093663684341" crossorigin="anonymous"></script>`. 대상은 포털 `/`·`privacy.html`·`terms.html`·01~04 앱과 가이드 8장입니다. **앞으로 만드는 앱도 빠지지 않도록** `tools/monomint/agent.py`에 `ADSENSE` 상수를 두고 `INDEX_TPL`·`GUIDE_TPL`의 `{{GA4}}`·`{{ICONS}}` 옆에 `{{ADSENSE}}` 자리를 넣었고(`_render_index`·`_render_guide`가 채움), 다른 저장소에 HTML을 새로 쓰는 `repo_agent._apply()`는 저장 직전 `_ensure_adsense()`로 `.html`마다 같은 블록을 `</head>` 앞에 넣습니다(이미 있으면 그대로, `</head>`가 없는 조각 파일은 손대지 않음). 광고 슬롯(`ins.adsbygoogle`)은 넣지 않았습니다 — Auto ads가 붙기 전까지는 로더·소유 확인만으로 레이아웃·CLS 변화가 없습니다.
- **검증(2026-12-11, 로컬/라이브)** — `python3 tools/qa.py` **PASS**(11페이지 × 390·320·1280, 콘솔 에러 0·가로 스크롤 0·탭<44 0·pill 일치, `GAME daily`·`FIVESEC challenge`·`QUICKDECISION coin`·`CALC 2,611,530 / 2,604,590` 그대로) → 커밋 `5969bf4` 푸시 후 `python3 tools/qa.py --live` **PASS**(사이트맵 11 URL 200 포함). 라이브 HTML을 직접 받아 11페이지에서 `google-adsense-account` 메타 1개·`adsbygoogle.js?client=` 1개를 확인했고 `https://monomint-lab.github.io/ads.txt` 200(`google.com, pub-4329093663684341, DIRECT, f08c47fec0942fa0`). 단위 테스트 `python3 -m unittest discover -s tools/monomint/tests` **193항목 PASS**.
- **`tg_bot.py` `/qa`가 결과를 못 읽을 때 원인까지 보여 준다** — 맥미니에서 `/qa`가 `QA: 결과를 읽지 못했다`만 돌려줘 원인을 알 수 없던 자리(`_qa_text()`의 `except ValueError`)를, `(exit <returncode>)`와 `(res.stderr or res.stdout).strip()[-250:]`(없으면 `출력 없음`)를 덧붙이도록 고쳤습니다. `RESULT`/`FAIL`/`WARN` 줄 요약은 그대로 앞에 붙습니다.
- **맥미니 macOS Chromium에서만 나던 두 건 — `#dailyBtn` 43px과 `qa.py` 계산 회귀 실패** — 수박이의 맥미니 실행(`cdaf1cd`)이 남긴 `WARN tap<44 … #dailyBtn 330x43`과 `FAIL CALC: expected 2,611,530 / 2,604,590, got 16,196,630 / 16,183,050`을 각각 원인까지 확인해 고쳤습니다. ① **`apps/01-orbit-merge`** — `.btn--daily`는 12px 위아래 패딩 + 13.5px 한 줄이라 높이가 43.x px이었고, 폰트 메트릭에 따라 43으로 떨어지는 macOS Chromium에서만 44px 미만이 됐습니다(리눅스는 44로 올림). `.hold`와 같은 방식으로 버튼 상자 자체에 `min-height: 44px`·`box-sizing: border-box`를 주어 보이는 크기·히트 영역·QA 측정값이 모두 44px 이상입니다(390 330×46, 320 262×44, 가로 스크롤 0·시작 패널 안쪽 스크롤 0, 디자인·게임 로직·`localStorage` 키 그대로, 게임 버전 v1.8.0 유지 — HOLD 44px 때와 같은 판단). ② **`tools/qa.py` 계산 회귀** — 원인은 검사 절차였습니다: `#amount`를 `press("Control+a")`로 전체 선택한 뒤 `type("300")`했는데, **macOS Chromium에서 Ctrl+A는 전체 선택이 아니라 줄 맨 앞으로 커서 이동**이라 기본값 `4,500` 앞에 `300`이 붙어 `3004,500`이 되고, 월급 모드 상한(2,500만 원)으로 잘려 **16,196,630 / 16,183,050**(월 2,500만 원일 때의 값과 정확히 같음)이 나왔습니다. 이제 `fill("300")`(전체 선택 후 입력)로 플랫폼과 무관하게 바꾸고 `Enter`로 확정한 뒤, `#amount`가 실제로 `300`인지·월급 탭이 선택됐는지·비과세가 `0`인지까지 읽어 조건이 기대와 다르면 `CALC: condition did not take`/`월급 tab was not selected`로 바로 알립니다. 비과세는 타이핑할 수 없는 range 입력이라 `value='0'` + `input` 이벤트로 슬라이더와 같은 경로로 0을 만듭니다. 컨텍스트마다 앱 저장 키(`monomint.salary2027.v1`)를 지우는 init script도 넣어, 이전 실행의 저장값이 입력에 섞일 여지를 없앴습니다. ③ **`QA.md` §6.4** — 회귀값 재현 코드도 같은 이유로 `Control+a` → `fill("300")`·`Enter`, 비과세는 `value='0'`+`input`으로 바꾸고 macOS 안내 한 줄을 붙였습니다.
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS**(11페이지 × 390·320·1280, 콘솔 에러 0·가로 스크롤 0·탭<44 0·pill 일치, `CALC 2,611,530 / 2,604,590`, `#dailyBtn` 390 330×46·320 262×44). macOS 실패값 재현: `#amount`를 `3004,500`으로 두면 정확히 `16,196,630 / 16,183,050`이 나와 원인을 확인했습니다.
- **검증(2026-12-11, 라이브)** — 커밋 `7f1c132` 푸시 후 `python3 tools/qa.py --live` **PASS**(11페이지 × 3해상도 + 사이트맵 11 URL 200 + 게임·도전장·결정기 스모크, `CALC 2,611,530 / 2,604,590`). 라이브 `apps/01-orbit-merge/`의 `#dailyBtn` 실측 390 330×46·320 262×44, 가로 스크롤 0. 게임 버전 pill은 v1.8.0 그대로.
- **애드센스 심사 대비 — 개인정보처리방침의 "광고 0개" 단정을 제3자 광고 표준 안내로 교체, 포털·약관의 "광고 없음" 표현 정리** — 광고를 붙이는 순간 방침과 화면 문구가 사실과 달라지는 상태였습니다. ① `privacy.html`을 **v1.1(시행 2026-12-11)** 로 올리고 `#s5`를 **「광고와 맞춤 광고」** 로 다시 썼습니다. 지금은 광고를 게재하지 않는다는 사실을 맨 앞에 두고, 도입 시 적용되는 기준으로 **Google을 포함한 제3자 광고 사업자가 이전 방문 기록에 기반한 광고에 쿠키를 사용할 수 있다**는 표준 문구, **Google 광고 설정(`adssettings.google.com`)·NAI(`networkadvertising.org/choices`)·DAA(`optout.aboutads.info`)·브라우저 설정**에서 맞춤 광고를 거부하는 방법, 도입할 때 함께 알릴 항목(사업자·처리 항목·보유 기간·국외 이전·제휴 표시)을 넣었습니다. "한눈에"·1절·3절(GA4를 광고에 쓰지 않음, 도입 시 광고 사업자 쿠키 별도)·4절·6절·7절·8절(개정 이력)·푸터·`dateModified`도 같은 방향으로 맞췄습니다. ② **방침의 기기 저장 목록이 사실과 달랐던 것도 함께 고쳤습니다** — `fivesec.best`·`fivesec.stats`·`fivesec.daily`·`fivesec.streak`·`fivesec.a11y`·`fivesec.muted`·`quickdecision.v1`이 빠져 있었는데 "아래가 전부"라고 적혀 있었습니다. GA4 전송 항목에도 5초 챌린지의 오차·등급·도전장, 1초 결정기의 방식을 추가하고 "결정기의 항목 문구는 보내지 않음"을 명시했습니다. ③ 포털 `index.html`의 `og:description`·`twitter:description` **"설치·회원가입·광고 없음" → "무료, 설치 없음, 회원가입 없음"**, ④ `terms.html`의 "광고 시청 없이"를 "광고를 보거나 결제해야 쓰는 기능은 두지 않습니다"로 바꾸고 2절에 향후 제3자 광고 도입 시에도 무료로 쓸 수 있다는 한 문단(방침 5절 연결)을 넣었습니다. ⑤ 같은 취지로 남아 있던 "광고 없음" 단정을 정리했습니다: 01·03 게임 시작 화면의 fine print **"회원가입 · 광고 · 개인정보 없음" → "회원가입 · 결제 · 개인정보 없음"**, 01·04 가이드 FAQ **"광고도 결제도 없고" → "광고 시청이나 결제 없이"**(각 `FAQPage` JSON-LD도 동일하게 맞춤). 광고 코드나 `ads.txt`는 넣지 않았습니다.
- **03-five-sec 가이드 보강 — 본문 1,376자 → 4,148자, FAQ 6문항(JSON-LD 일치)** — 애드센스 심사에서 "콘텐츠 부족"으로 보이지 않도록 가이드를 6개 절로 다시 구성했습니다: 01 게임 방법(결과 화면의 오차·NEW BEST·4.0~6.0초 축 설명 추가) · 02 **왜 2초 뒤 숫자를 가릴까 — 5초 감각의 원리**(내적 시계, 리듬·호흡·각성, 눈감고 세기와의 차이) · 03 **등급표와 난이도 분석**(NORMAL→PERFECT 구간별로 무엇이 필요한지, MISS의 원인) · 04 **시간 감각 훈련 팁 5가지**(틱 기준·0.5초 열 박자·호흡·누를 준비·최근 7판 기록으로 20~30ms 보정) · 05 일일 챌린지·기록·조작·도전장 · 06 FAQ 6문항. 새 FAQ 2개(**일일 챌린지 목표는 어떻게 정해지나요?**, **기록은 어디에 저장되고 어떻게 지우나요?**)는 `game.js`의 `DAILY_TARGETS`·`recordDaily`·`updateStreak`·저장 키와 대조해 사실만 적었고, `FAQPage` JSON-LD 6문항과 화면 문구가 글자 단위로 일치합니다(스크립트로 대조). 등급표는 390·320에서 칭호가 어색하게 꺾이던 3열을 **등급(칭호 포함) 2열**로 바꿨습니다. 03의 게임 로직·버전 pill(v1.0.2)·저장 키는 그대로입니다.
- **`sitemap.xml`** — `privacy.html`·`terms.html`·`apps/03-five-sec/guide.html`의 `lastmod`를 2026-12-11로 올렸습니다.
- **검증(2026-12-11, 로컬)** — `python3 tools/qa.py` **PASS·WARN 0**(11페이지 × 390·320·1280, 콘솔 에러 0·가로 스크롤 0·탭<44 0·pill 일치, `FIVESEC challenge ok`, `CALC 2,611,530 / 2,604,590` 유지). 390·320 스크린샷으로 가이드 등급표·방침 5절 레이아웃 확인.
- **검증(2026-12-11, 라이브)** — 커밋 `a5461fd` 푸시 후 `python3 tools/qa.py --live` **PASS·WARN 0**(11페이지 × 3해상도 + 사이트맵 11 URL 200 + 게임·도전장·결정기 스모크 + 계산 회귀 유지). 라이브 `privacy.html`에서 버전 1.1·`adssettings.google.com`·NAI·DAA 링크·`fivesec.*`/`quickdecision.v1` 표기 확인, `03-five-sec/guide.html` 본문 4,145자·FAQ 6문항 확인. IndexNow에 수정 URL 8개(포털·01 앱/가이드·03 앱/가이드·04 가이드·privacy·terms) 접수 HTTP 200.

### Added
- **05-prompt-builder — AI 프롬프트 조립기 신규 앱(v1.0.0)** — 쪼꼬(뮤즈)가 PR #4로 올린 두 장(`index.html`·`guide.html`)을 검수해 스펙(`scheduled-actions/🧭-주간-웹니즈-신규앱-제작/specs/2026-12-12-05-prompt-builder.md`)과 대조하고 보완한 뒤 머지했습니다. ① **다섯 칸 조립** — 역할·맥락·할 일·출력 형식·지킬 것, 누르면 프리셋이 칸을 채우고 결과는 `## 역할 / ## 맥락 / ## 할 일 / ## 출력 형식 / ## 지킬 것` 순서의 마크다운으로 나옵니다. 빈 칸은 제목까지 통째로 빠집니다. ② **프리셋 6종** — 주간보고·회의록·업무 메일(하위 칩 거절·독촉·사과·일정 조율)·블로그·SNS·문서 요약·면접·자기소개. 기본값은 스펙 문구를 그대로 썼고(각 칸 자체 작성), 맥락 칸에는 `[이번 주 한 일을 적어 주세요]` 같은 자리를 두어 **남은 `[ ]` 개수를 세어 "아직 [ ] 자리가 N개 남았어요"로 알려 줍니다**. 빈 칸은 `△`로 짚고, 메일 하위 칩은 할 일·형식·금지를 함께 바꿉니다. ③ **오늘의 프롬프트 30개** — 날짜 시드(KST 자정 교체)로 하나를 골라 다섯 칸을 채웁니다. ④ **복사·공유·저장** — `복사하기`(토스트 "복사했어요 — ChatGPT·클로드·제미나이에 붙여넣으세요"), `링크 복사`는 `location.hash`(`#p=1&r=…`)에만 담고 2,000자 초과면 링크 대신 복사를 안내, `내 템플릿` 저장·불러오기·삭제와 JSON 내보내기/가져오기. 저장 키는 `monomint.promptbuilder.v1` 하나이며 네트워크 요청은 GA4·애드센스 스크립트뿐입니다. ⑤ **GA4 이벤트** `app_start`·`preset_select`·`copy_prompt`·`save_template`·`daily_open`. ⑥ **가이드 9절** — 프롬프트 작성법 표, 프리셋 6종 예시, 결과 포맷, 직장인 실전 3장면 전/후, 결과가 밋밋할 때 고치는 7가지, 한국어 주의점, 템플릿·공유, FAQ 8문항(`FAQPage` JSON-LD 8문항과 같은 문구). 본문 5,900자(390·320 표시 텍스트 기준)로 애드센스 심사 기준(H2 4개 이상·2,500자 이상·FAQ 6문항)을 처음부터 넘깁니다.
- **검수에서 잡아 고친 것** — PR 원본은 H1이 스펙 문구가 아니었고 프리셋 기본값이 임의 문구, `[ ]` 경고·app_start·copy_prompt·save_template 이벤트·2,000자 링크 가드가 빠져 있었습니다. 또 `.chips { display:flex }`가 `hidden` 속성을 덮어 **업무 메일 하위 칩이 항상 보이던 버그**(정확히는 표시 상태 불일치)와, 320px에서 3열 표가 뭉개지던 가이드 표를 고쳤습니다(520px 이하에서 표 행을 블록으로 쌓고 "빠지면 ·" 라벨). 새 이미지·외부 폰트·프레임워크·서버·로그인은 없고 기존 파일은 건드리지 않았습니다.
- **포털·검증·문서 동기화** — 포털 `index.html`에 `NO.05 · PLAYABLE` 카드(`<!--MM:CARD:05-prompt-builder-->`, 태그 5개)를 넣고, `sitemap.xml`에 앱·가이드 두 URL을 추가했습니다. `tools/qa.py`는 PAGES 두 줄(기대 pill `v1.0.0`)과 **`PROMPTBUILDER preset` 스모크**(회의록 프리셋 → `#preview`가 `## 역할`로 시작하고 `## 할 일`·`## 지킬 것` 포함, `5칸 중 5칸`, `[ ] 자리가 1개`, 복사 토스트)를 추가해 13페이지로 늘렸고 `QA.md` §4·§6.1·§6.6·체크리스트·변경 이력을 같은 날짜로 고쳤습니다. `DESIGN.md` 페이지 맵에 05 두 줄.
- **검증(2026-12-11, 로컬)** — PR 브랜치에서 Playwright로 390·320·1280 실측: 두 페이지 콘솔 에러 0·가로 스크롤 0·탭<44 0, 프리셋 6종·메일 하위 칩·`[ ]` 경고·복사 토스트·`#p=1` 링크·오늘의 프롬프트·템플릿 저장/불러오기/삭제·`localStorage`·해시 복원·깨진 해시 기본 상태까지 확인. 머지 후 `python3 tools/qa.py` **PASS·WARN 0**(13페이지 × 3해상도 + `PROMPTBUILDER preset`·`QUICKDECISION coin`·`FIVESEC challenge`·`CALC 2,611,530 / 2,604,590`).
- **수박이 24시간 논스톱(상시 회전) — 큐가 비면 5분마다 앱·저장소를 순환하며 개선 1건을 실제로 실행한다** — 지금까지 `tools/monomint/autoloop.py`는 `AUTONOMOUS_HOURS`(08:00·20:00) 두 번만 돌았고, 그 사이 큐(`inbox.json`)가 비면 봇은 아무 일도 하지 않았습니다. 이제 `AUTOLOOP_ALWAYS_ON`(기본 켜짐)이면 `AUTOLOOP_IDLE_MIN`(기본 5분) 유휴마다 타겟 하나를 골라 **개선 1건을 실행**합니다(`cycle_once`). ① **순환 타겟 8곳(Round-Robin)** — `01-orbit-merge` → `02-salary-2027` → `03-five-sec` → `04-quick-decision` → `Monomint.Tools` → `Monomint.ReviewReply` → `Monomint.ClipBrief` → `monomint-lab.github.io` → 처음으로. 커서는 `state.json`의 `auto_loop.cursor`에, 실행 **전에** 넘겨 두어 중간에 죽어도 같은 타겟만 반복하지 않습니다. ② **품질·안전 게이트** — 앱은 `qa.py`(11페이지·3해상도) **PASS + 커밋·푸시 성공**까지, 다른 저장소는 `repo_agent`의 문법·구조 점검이 통과해야만 커밋됩니다. 실패하면 앱은 스냅샷(`snapshot_app`)·저장소는 적용 전 파일로 **되돌리고** 커밋하지 않습니다. ③ **무한 에러 루프 방지** — 같은 타겟이 `AUTOLOOP_FAIL_LIMIT`(기본 2)회 연속 실패하면 `AUTOLOOP_COOLDOWN_MIN`(기본 120분) 동안 건너뛰고 다음 타겟으로 넘어갑니다. **기준선 검증**(고치기 전 QA)이 실패하면 모델을 부르지 않고 그 타겟만 넘깁니다. ④ **지시는 무료 AI·올라마**(`router.ask` light 티어, 200토큰)가 타겟별 초점(체류시간·공유·SEO·수익화)과 최근 이력을 보고 한 줄로 만들고, AI가 죽어 있으면 타겟마다 준비된 고정 지시 3개를 돌려 써 **일이 멈추지 않습니다**. ⑤ **텔레그램 429 방지** — 배포에 성공한 회차만 `🍉 ✅ 02 연봉 실수령 v1.1.2 · 한 줄 요약` 형태의 **1줄**을 보내고(1시간 `TG_PER_HOUR`=6통 상한), 실패는 콘솔 로그에만 남기되 **쿨다운에 들어갈 때만** 한 통 알립니다. 정기 08:00·20:00 리포트와 [🚀 큐에 넣기] 버튼은 그대로입니다. ⑥ **조작** — 텔레그램 `/autoloop always on|off`·`/autoloop cycle`(지금 1회), `python3 -m tools.monomint.cli auto-loop --cycle [--target app:02-salary-2027] [--instr "…"]`, 설정은 `AUTOLOOP_ALWAYS_ON`·`AUTOLOOP_IDLE_MIN`·`AUTOLOOP_FAIL_LIMIT`·`AUTOLOOP_COOLDOWN_MIN`. 상시 회전도 `.autoloop.lock`과 `inbox.json` 우선 규칙을 지켜 정기 회차·큐와 겹치지 않습니다.
- **`/improve`가 손으로 만든 앱(01~04)도 고친다 — `agent.patch_app()` find/replace 패치** — 실제로 확인한 문제: `01`~`04` 네 앱 모두 `index.html`에 `<!--MM:BODY-->`·`style.css`에 `/* MM:EXTRA */` 템플릿 마커가 **없어서** `agent._read_parts()`가 `None`을 돌려주고, `/improve <슬러그>`가 `RuntimeError: apps/02-salary-2027/ 에는 템플릿 마커가 없어 자동 개선할 수 없다(손으로 만든 앱)`로 죽었습니다(큐 기록 `20261210-221427-2`·`20261211-112450-9`가 같은 이유로 error). 이제 마커가 없으면 모델이 파일 전체가 아니라 `{"edits":[{"file":"index.html","find":"원문","replace":"바꾼 원문"}]}`만 내고, **find가 그 파일에 정확히 한 번 나올 때만** 적용합니다(`apply_patches`, 최대 3건). 파일은 `index.html`·`style.css`·`app.js`·`guide.html`만, 경로 탈출·없는 파일·중복 find·`google-adsense-account`/`G-SLP33NQ8TS` 표식이 사라지는 패치는 **거부**합니다. 적용된 것이 없으면 스냅샷으로 즉시 원상복구하고, 적용되면 `_bump_version`으로 pill·`qa.py` 기대값·sitemap을 올린 뒤 QA를 돌립니다. 파일은 `index.html`을 포함해 지시에 맞는 것만(가이드→`guide.html`, 색·크기·여백→`style.css`, 동작·공유→`app.js`) 26,000자 안에서 전달해 토큰을 아낍니다.
- **검증을 통과한 개선은 그 자리에서 커밋·푸시된다 — 이전에는 파일만 바뀌고 사이트는 그대로였다** — `/improve`·`/build`는 `apps/{slug}/`를 직접 쓰기만 하고 `_commit_inbox`는 `inbox.json`만 커밋해서, QA PASS한 개선이 작업 트리에만 남아 있었습니다. `tg_bot._commit_paths(msg, *paths)`를 두고 개선·신규 앱이 통과하면 `apps/{slug}`·`tools/qa.py`·`sitemap.xml`·`index.html`만 지정해 커밋·푸시합니다(`git add -A` 금지 — `state.json`·`.env`는 건드리지 않음). 상시 회전도 같은 함수를 씁니다.
- **`repo_agent` 적용 뒤 저장소 점검 게이트** — 모델이 쓴 파일의 문법만 보고 커밋하던 자리에, 적용 직후 `_check_all(root)`로 **저장소 전체**를 다시 점검하고 하나라도 깨졌으면 적용 전 파일로 되돌리고 커밋하지 않습니다. `_tracked()`는 `git ls-files`가 실패하거나 비어 있으면 폴더를 직접 훑어(400개 상한) 점검이 "문제 없음"으로 흘러가지 않게 했습니다.
- **예전 코드에서 실패한 개선 항목 1회 부활(`autoloop.revive_legacy_errors`)** — 새 코드가 적용되기 전 봇이 처리한 `/improve` 항목은 위 마커 오류로 `error`가 됩니다. 봇이 시작할 때 `state.json`의 `auto_loop.revived_at`이 없으면, `error`이면서 결과에 그 문구가 든 `/improve` 항목만 **한 번** `pending`으로 되돌리고 커밋·푸시합니다(두 번째부터는 진짜 실패를 되살리지 않음).
- **작업 큐 대량 적재 `tools/monomint/queue_seed.py` + `cli enqueue` 여러 건** — `python3 -m tools.monomint.queue_seed [--push] [--dry-run]`가 수익화·체류시간·검색 유입에 닿는 개선 13건과 `/indexnow`·`/qa`를 `inbox.json`에 넣습니다(같은 명령이 대기 중이면 건너뜀). `cli enqueue`도 명령 여러 개를 한 번에 받고 중복을 거릅니다.
- **죽은 실행 복구 — `running`인 채로 멈춘 인박스 항목이 상시 회전을 영원히 막던 구멍** — 봇이 항목을 처리하다 죽으면 그 항목이 `running`으로 남고, `autoloop.busy()`가 그것을 "인박스 실행 중"으로 읽어 정기 회차·상시 회전이 영원히 건너뛰게 됩니다. 이제 45분(`RUNNING_STALE`)을 넘긴 `running`은 `busy()`가 무시하고, `tg_bot._process_inbox()`가 그 항목을 **한 번** `pending`으로 되돌려 재실행하며(그래도 또 멈추면 `error`로 마감해 무한 재시도를 막음) 커밋합니다.
- **검증(2026-12-11)** — `python3 -m py_compile tools/monomint/*.py` 통과, `python3 -m unittest discover -s tools/monomint/tests` **274항목 PASS**(기존 193 + 새 81: 상시 회전 설정·타겟 8곳·순환·쿨다운 진입/만료·전체 쿨다운·유휴 판정(큐·STOP·정기 회차·최근 회전)·연속 실패 기록·1시간 6통 상한·성공 1줄/실패 무음·쿨다운 알림·기준선 실패 시 모델 미호출·지시 고정 폴백·`_execute` 앱/저장소·QA 실패 되돌림·부활 1회·패치 적용/중복 find/경로 탈출/애드센스 표식/셸 보존·저장소 점검 게이트), `python3 tools/qa.py --json` **PASS·WARN 0**(11페이지, 33.3s). 실물 상시 회전 1회(`/autoloop cycle` 상당, `app:04-quick-decision`): 기준선 QA → 패치 적용(`index.html`) → **QA PASS v1.1.1** → 67초, 커밋 경로는 모의로 두고 검증 후 변경은 되돌렸습니다.
- **로컬 Gemini CLI(`gemini_cli`) — 맥미니에 설치·로그인된 `gemini`의 계정 무료 할당량을 수박이의 모델 체인에 잇는다** — 지금까지 `tools/monomint/router.py`는 API 키 기반(`groq`·`ai_studio_1~3`·`openrouter`·`cloudflare`)과 로컬 `ollama`만 썼습니다. `LOCAL_PROVIDERS`에 `("gemini_cli", "", "Gemini CLI (로컬)")`를 더해 키 없이 `subprocess.run([bin, "-p", prompt])` 한 번으로 답을 받습니다. `GEMINI_CLI_MODEL`이 있을 때만 `-m <model>`을 붙이고, 시간 한도는 `GEMINI_CLI_TIMEOUT`(기본 120초), 실행 파일은 `shutil.which("gemini")`(필요하면 `GEMINI_CLI_BIN`으로 경로 지정), `GEMINI_CLI_ENABLE=0`으로 끕니다. `gemini`가 없는 기기(CI·클라우드)에서는 `which`/경로 확인만 하고 **조용히 건너뛰며**, 체인에 들어가도 `provider_ready`가 거짓이라 클라우드 경로에 subprocess나 지연이 더해지지 않습니다. 자리(`GEMINI_CLI_PRIORITY`)는 기본 `fallback` — **클라우드 무료 API 다음·Ollama 앞**이라 API 키가 없거나 전부 429·쿨다운이어도 계정 한도로 이어서 답하고, `first`(맨 앞)·`last`(맨 끝)로 옮길 수 있습니다. `light`·`hard`·`fallback` 티어 모두에 같은 규칙으로 들어갑니다. `want_json=True`면 프롬프트에 JSON만 내라는 안내를 붙이고 돌아온 코드펜스를 벗깁니다. 실패는 기존 서킷 브레이커 그대로: 429·quota·timeout은 `COOLDOWN_SOFT`(10분), 실행 파일·인증 오류와 **빈 응답**도 10분 쉬며 다음 제공자로 넘어갑니다(모델 미지정 시 쿨다운 키 `gemini_cli:default`). `cli status`에 `- Gemini CLI (로컬): … 우선순위 fallback · <경로>`(미설치면 `미설치 (gemini 없음 → 건너뜀)`) 한 줄, `cli test-ai`에 `OK`/`건너뜀`/`실패`, 텔레그램 `/status`에 `Gemini CLI:` 한 줄을 더했고 사용량 줄(`gemini_cli N`)에도 함께 잡힙니다.
- **검증(2026-12-11, Gemini CLI)** — `python3 -m py_compile tools/monomint/*.py` 통과, `python3 -m unittest discover -s tools/monomint/tests` **169항목 PASS**(기존 145 + 새 24: 설치 감지·`GEMINI_CLI_BIN`/`which`/`ENABLE=0`·`/status` 미설치·설치 문구·명령 모양(`-p`, `-m`는 지정 시만)·타임아웃 값·JSON 펜스·429/quota/timeout 쿨다운 매핑·인증 오류 무쿨다운·체인 위치(기본/first/last)·quota·빈 응답·실패 폴백과 `gemini_cli:default` 쿨다운·키 없는 기기에서 gemini 사용·미설치 기기에서 조용히 건너뛰고 groq 사용), `python3 tools/qa.py --json` **PASS**(11페이지 × 3해상도, fails 0).
- **쪼꼬(뮤즈) 작업 기록 감시 `tools/monomint/muse.py` — 새 기록이 생기면 텔레그램으로 바로 보고한다** — 꼬망(피클)·쪼꼬(뮤즈)·수박이(텔레봇)가 한 팀이 되면서, 쪼꼬가 `Monomint-Lab/monomint-lab.github.io`의 `tools/monomint/inbox.json`에 쌓는 작업 기록(`entries`·`updated_at`)을 수박이가 읽지 못하던 것을 이었습니다. ① 봇 메인 루프가 30초마다 `muse.tick()`을 부르고, 모듈이 **5분에 한 번**(`MUSE_WATCH_SEC`, 최소 60초)만 `raw.githubusercontent.com`의 그 파일을 **짧은 타임아웃**(`MUSE_WATCH_TIMEOUT` 기본 6초)으로 읽습니다. 실패하면 로컬 캐시 클론(`~/.cache/monomint-repos/monomint-lab.github.io/...`)의 같은 파일로 넘어가고, 그것도 없으면 **조용히 건너뜁니다**(예외를 밖으로 던지지 않음). 실패해도 확인 시각을 `state.json`에 남겨 5분마다 같은 실패를 반복하지 않습니다. ② 새 기록 판정은 `state.json`의 `muse.seen`(항목의 `date·title·status·detail` sha1 지문, 300건까지)으로 하므로, 파일 맨 앞에 새 기록이 붙어도·순서가 바뀌어도·항목이 빠져도 **같은 기록을 두 번 보고하지 않습니다**. 첫 확인에서는 지금까지 쌓인 기록을 기준선으로만 잡고 `🔗 쪼꼬(뮤즈) 작업 기록 연동 — 지금까지 N건` 한 줄만 보내(과거 기록 전부를 새 기록처럼 쏘지 않음), 그 뒤로는 `🍫 쪼꼬 새 작업 보고 (N건)` + 제목·상태 아이콘(✅ done / 📝 draft / ⏳ pending / ❌ error)·내용 요약(한 통 6건까지, 나머지는 `…외 N건`)을 보냅니다. ③ 텔레그램 **`/muse`(=`/쪼꼬`)** — 최근 5건(제목·날짜·상태·내용·링크), `/muse 10` 최근 10건, `/muse status` 감시 상태·마지막 기록·마지막 보고, `/muse check` 지금 확인. 원격이 안 되면 마지막으로 확인한 기록을 캐시에서 보여줍니다. `state.json`에는 `muse.last_muse_updated_at`(쪼꼬 파일의 `updated_at`)과 최상위 `last_muse_updated_at`을 함께 남깁니다. `/status`에도 `🍫 쪼꼬 기록: 전체 N건 · 마지막 기록 … · 감시 5분 · 확인 …` 한 줄을 더했습니다. `MUSE_WATCH=0`이면 감시를 끕니다.
- **텔레그램 단톡방 지원 — `TELEGRAM_CHAT_ID`에 쉼표로 개인방 + 단톡방을 함께** — 지금까지는 방 하나만 받아 단톡방(음수 ID)을 넣으면 개인방 보고가 끊겼습니다. `notify.parse_chat_ids()`가 `123,-1001234567890`·줄바꿈·공백·세미콜론을 모두 받아 숫자만 남기고(순서 유지·중복 제거) **설정된 모든 방으로 보고**하며, `notify.send`·`tg_bot._send`는 한 방이 실패해도(봇이 나간 방·차단) 나머지 방 전송을 계속하고 전부 실패했을 때만 예외를 올립니다. 값이 없으면 예전처럼 `getUpdates`에서 첫 방을 찾아 `.env`에 고정하므로 **기존 단일 `TELEGRAM_CHAT_ID` 동작과 100% 호환**됩니다. 단톡방에서는 `/명령@봇이름`을 `/명령`으로 읽고(`getMe`로 봇 사용자명을 확인, 이름을 못 받아도 붙은 이름을 떼고 처리하며 **다른 봇을 부른 명령은 무시**), **명령과 `@봇이름` 멘션에만 답하고 잡담에는 끼어들지 않습니다**(개인방은 그대로 모두 응답). 답장은 명령이 들어온 방으로 갑니다. 인라인 버튼(승인·저장소 전환)도 어느 방에서 눌러도 동작하되 허용된 방의 콜백만 처리합니다.
- **검증(2026-12-11)** — `python3 -m py_compile tools/monomint/*.py` 통과, `python3 -m unittest discover -s tools/monomint/tests` **144항목 PASS**(기존 69 + 새 75: 응답 정규화·리스트/dict/문자열 입력·지문 안정성·새 기록 판정·순서 변경 무시·기준선/첫 보고/중복 보고 방지/전송 실패 시 반복 보고 방지·수신 실패 조용히 넘김·캐시 폴백·`tick` 5분 스로틀·`+09:00` 시각 비교·`/muse` 문구·방 ID 파싱·다중 방 전송/부분 실패/전체 실패·`/명령@봇`·다른 봇 무시·단톡방 잡담 무시·허용 밖 방/콜백 거절), `python3 tools/qa.py --json` **PASS·WARN 0**. 실물 확인: 쪼꼬 파일 5건을 읽어 `/muse` 문구·연동 안내·새 기록 1건 보고·중복 없음까지 실행.
- **자율 루프 `tools/monomint/autoloop.py` — 큐가 비어 있어도 정해진 시각에 혼자 돌고 텔레그램으로 보고한다** — 봇은 지금까지 30초마다 `inbox.json`만 보므로, 큐가 비면 아무 일도 하지 않았습니다. 이제 `AUTONOMOUS_LOOP`(기본 `1`)이 켜져 있으면 `AUTONOMOUS_HOURS`(기본 `08:00,20:00`)의 슬롯에 한 회차를 돌립니다: ① 활성 저장소 `git pull --rebase --autostash`(`repos.sync`) ② `qa.py --live --json`(**11페이지**) ③ `collector.collect_trends(write=False)`로 Show HN·레딧 수집 ④ `router.ask(tier="light")`(무료 API 또는 로컬 올라마)로 **수익화·검색유입 관점의 오늘의 아이디어 1건**(`IDEA:`/`CMD:` 두 줄) ⑤ 요약 **한 통**(저장소·pull·QA·트렌드 건수·아이디어·전체 소요)을 텔레그램으로 보고. 보고의 **[🚀 큐에 넣기]** 를 누르면 그 `CMD`가 `inbox.json`에 `pending`으로 들어가(`by: autoloop`) 30초 뒤 봇이 실행하고, **[건너뛰기]** 는 기록만 남깁니다(버튼은 `autoq:<날짜>T<슬롯>` 16바이트, 72시간 뒤 만료). **중복 실행 방지**: 슬롯 판정은 `state.json`의 `last_auto_run`(날짜·슬롯)으로 하고, 실행 **전에** 슬롯을 적어 두어 회차가 중간에 죽어도 30초마다 재시도하지 않으며, 놓친 슬롯은 `AUTONOMOUS_GRACE_MIN`(기본 720분) 안에서 한 번만 따라잡습니다. **큐 우선**: `inbox.json`에 `pending`/`running` 항목이 있거나 `.inbox.lock`이 살아 있으면 이번 차례는 건너뛰고 슬롯을 소비하지 않습니다(다음 30초에 다시). `.autoloop.lock`(30분 stale)으로 CLI와 봇의 동시 실행을 막습니다. **실패 처리**: QA FAIL·pull 실패는 요약 전에 🚨 한 통을 먼저 보내고, 관측 실패(브라우저·playwright 없음)는 사이트 결함이 아니므로 ⚠️로 요약에만 남깁니다. 예외는 전부 잡아 `tg-bot` 메인 루프를 죽이지 않습니다. 설정은 `AUTONOMOUS_LOOP`·`AUTONOMOUS_HOURS`·`AUTONOMOUS_QA_LIVE`(0이면 로컬 검증)·`AUTONOMOUS_IDEA`(0이면 토큰 0)·`AUTONOMOUS_GRACE_MIN`이고, `/autoloop off`·`on`은 `state.json`의 `auto_loop.enabled`에 남겨 재시작해도 유지됩니다.
- **손으로 돌려 보는 두 갈래** — 텔레그램 `/autoloop [run|status|on|off]`(인자 없으면 지금 한 번, `/auto_run`도 같은 동작)과 `python3 -m tools.monomint.cli auto-loop [--once|--status] [--local] [--force] [--notify]`. `/status`에는 `자율 점검: 켜짐 · 08:00, 20:00 · 다음 12-11 20:00 · 마지막 … PASS` 한 줄을 더했고 `/help`도 갱신했습니다. 봇 메인 루프는 인박스를 처리한 **뒤** 30초마다 `autoloop.tick()`을 부릅니다.
- **Python 3.9 호환** — 새 모듈은 `from __future__ import annotations`로 `dict | None` 같은 PEP 604 타입을 런타임에 평가하지 않습니다. 기존 `agent.py`·`indexnow.py`·`intent.py`·`notify.py`·`repo_agent.py`·`repos.py`·`router.py`·`tg_bot.py`도 PEP 604 애노테이션을 쓰면서 future import가 없어 **3.9에서는 import 자체가 실패**하던 것을 같은 방식으로 막았습니다(동작 변화 없음).
- **검증(2026-12-11)** — `python3 -m py_compile tools/monomint/*.py` 통과, `python3 -m unittest tools.monomint.tests.test_autoloop` **67항목 PASS**(슬롯 파싱·정렬·중복 제거, 시각 경계·이미 돈 슬롯·다음 날·grace 따라잡기·`off`·알 수 없는 슬롯, 인박스 pending/running/락이 있을 때 건너뛰고 슬롯을 소비하지 않는지, 락 배타·stale 회수, `IDEA:`/`CMD:` 파싱과 마크다운 제거·없는 slug·`/measure` 거부, 보고·경보 문구와 3,800자 상한·버튼 64바이트, 회차 성공/QA FAIL 경보/관측 실패 무경보/pull 실패/아이디어 없음/예외 잡기, `state.json` 기록·이력 10건 상한·수동 회차가 슬롯을 소비하지 않는지, 큐 등록 중복 방지, 3.9 문법·PEP 604 검사). 실물 1회 `cli auto-loop --once`: pull ok · **라이브 QA PASS 11페이지 33.1s** · Show HN 8건 수집(레딧은 이 환경에서 403) · 아이디어는 이 환경에 모델 키·올라마가 없어 "응답 없음"으로 정상 처리(36s). `python3 tools/qa.py --json` **PASS·WARN 0**.
- **04-quick-decision v1.1.0 — 화면만 있던 v1.0.0을 실제로 도는 결정 도구로 교체** — 2026-12-10 봇이 만든 `apps/04-quick-decision/`은 `<script>`가 한 줄도 없어 4개 탭·버튼이 전부 무반응이었고, `brand.css`도 붙지 않은 자체 색(`#0f172a`) 페이지였습니다. 이번 회차에 `index.html`·`style.css`·`app.js`·`guide.html`·`manifest.webmanifest`를 `DESIGN.md`·`brand.css` 규격으로 다시 만들었습니다. ① **네 방식이 실제로 동작**: 룰렛(항목 2~12개, 직접 입력·삭제·예시 3종, 캔버스 회전 3초), 동전(3D 플립 1.15초, 앞/뒤 카운트), 주사위(6·12·20면·1~2개, 6면은 눈·그 외는 숫자, 두 개면 합계), 제비뽑기(2~30개 중 1~5개 당첨 번호, 카드 순차 공개). ② **결과를 먼저 정하고 애니메이션을 맞춤** — 난수는 `crypto.getRandomValues`(나눠떨어지지 않는 구간은 버리고 다시 뽑아 편향 제거), 룰렛은 도는 중간에 끊어도 결과가 바뀌지 않습니다. ③ **결과 카드 + 결과 복사**(`1초 결정기 — 룰렛: 김치찌개` 한 줄, 클립보드 차단 시 안내 토스트). ④ **상태**는 `localStorage`의 `quickdecision.v1` 하나에 항목·마지막 모드·주사위 면/개수만 저장(서버·계정·광고 없음), `prefers-reduced-motion`에서 애니메이션 생략. ⑤ **SEO·공유**: `<title>`·`meta description`·`og:*`·`twitter:*`·`canonical`·`referrer(strict-origin-when-cross-origin)`·`robots`·`manifest`·`WebApplication`+`BreadcrumbList` JSON-LD, 아이콘은 기존 `assets/icon-*.png`만 사용(새 이미지 0). ⑥ **가이드 전면 재작성**: 네 방식 비교표, 실생활 활용 예시 3가지(**점심 메뉴**·**주말 계획**·**업무 우선순위**), 결과가 정해지는 방식, FAQ 4문항(`FAQPage` JSON-LD 포함), 관련 도구 내부 링크(03·02·01·포털), 하단 도크 `지금 결정하기`.
- **구조화 데이터 빈 곳 3페이지 보강** — 사이트맵 11개 URL을 훑어 `canonical`·`og:url`·`og:image`·`description`이 모두 맞는 것을 확인했고, JSON-LD가 없던 세 페이지에만 넣었습니다: 포털 `index.html`에 `WebSite`+`Organization`(이름·URL·로고·inLanguage), `apps/01-orbit-merge/index.html`에 `VideoGame`(가이드와 같은 문구), `apps/03-five-sec/index.html`에 `VideoGame`. 화면·버전 pill·게임 로직은 그대로라 앱 버전은 올리지 않았습니다.
- **포털·검증·문서 동기화** — 포털 `index.html` 앱 그리드에 `NO.04 · PLAYABLE` 카드(`<!--MM:CARD:04-quick-decision-->` 마커, 가이드·바로 쓰기 줄)를 넣어 사이트맵에만 있던 04를 포털에서도 열 수 있게 했습니다. `tools/qa.py`는 04 두 페이지 기대 pill을 `v1.1.0`으로 올리고 **`QUICKDECISION coin` 스모크 검사**(코인 탭 → 던지기 → 1.6초 뒤 `#resultText`가 앞면/뒷면, busy 해제, 카운트 1)를 추가했습니다 — 스크립트 없는 껍데기도 통과하던 구멍을 막은 것이라 `QA.md` §6.5·대상 11페이지·버전 표·해상도 매트릭스를 같은 날짜로 고쳤습니다. `DESIGN.md` 페이지 맵에 03·04 네 줄, `README.md`에 §2-2, `sitemap.xml`의 포털·04 두 URL `lastmod 2026-12-11`.
- **검증(2026-12-11)** — 로컬 `python3 tools/qa.py` **PASS·WARN 0**(11페이지 × 390·320·1280, 콘솔 에러 0·가로 스크롤 0·탭<44 0·pill 일치, `QUICKDECISION coin ok`, `CALC 2,611,530 / 2,604,590` 유지). 실물 플레이 확인: 룰렛 `김치찌개`, 동전 `뒷면`, 주사위 `8 + 4 = 12`, 제비뽑기 `3, 4번` 모두 결과 카드에 표시, 320px 가로 스크롤 0, 콘솔 에러 0.
- **로컬 Ollama(`tools/monomint/router.py`) — 맥미니 16GB가 클라우드 무료 API의 마지막 줄이 된다** — `PROVIDERS` 옆에 키가 필요 없는 로컬 제공자 `ollama`를 두고, `ALL_PROVIDERS`로 `status`·`daily_counts`·`서킷 브레이커`를 한 줄에 함께 본다. 주소는 `OLLAMA_BASE_URL`(기본 `http://127.0.0.1:11434`), 모델은 `OLLAMA_MODEL`(비우면 `/api/tags`에서 자동 선택 — `qwen2.5-coder` → `qwen2.5` → `qwen3` → `llama3` 순, 임베딩 모델 제외). 생존 확인은 `/api/tags`를 **1.0초 타임아웃**으로 한 번만 보고 60초 캐시하므로, 꺼져 있는 기기(Codespaces·클라우드)에서는 연결이 즉시 거부돼 **클라우드 경로에 지연이 0**이다. 서버가 없거나 설치된 모델이 없으면 체인에서 조용히 빠지고 기존 Groq·AI Studio·OpenRouter·Cloudflare로 그대로 돈다. `OLLAMA_PRIORITY`로 순서를 정한다: `fallback`(기본 — 클라우드 먼저, 실패·한도 시 로컬, 데스크탑 램 절약) 또는 `first`(로컬 최우선). 클라우드가 살아 있는 동안에는 `/api/tags`조차 부르지 않도록 체인에 빈 이름으로 넣고 닿는 순간에만 모델을 정한다. 호출은 `/api/chat`(`stream:false`, `num_ctx` 기본 8192, `num_predict`는 요청값·`OLLAMA_MAX_TOKENS`(기본 2048) 중 작은 값, `OLLAMA_TIMEOUT` 기본 180초), `qwen3` 계열이 답을 비우고 `thinking`만 줄 때를 대비했고, 모델 404는 기존 서킷 브레이커로 1시간, **연결 거부는 2분(`COOLDOWN_DOWN`)** 쉰다. `cli status`에 `- Ollama (로컬): qwen2.5-coder:7b (자동) · 모델 2개 · 우선순위 fallback` 한 줄, `cli test-ai`에 로컬 항목(서버·모델이 없으면 `건너뜀`), 텔레그램 `/status`에 `로컬:` 한 줄을 더했다. `RETIRED_MODELS`·`DEFAULT_TIERS`·`providers_for`·캐시 키는 그대로다.
- **검증(2026-12-10)** — `python3 -m py_compile tools/monomint/*.py` 통과, 임시 mock 테스트 **39항목 전부 PASS**(`/api/tags`·`/api/chat`를 로컬 HTTP 서버로 흉내: 서버 없음에서 1.0초 이내 실패·`up=False`·클라우드만 사용 문구, 자동 선택이 `qwen2.5-coder:7b`를 고르고 임베딩 모델을 빼는지, `first` 체인이 맨 앞·`fallback`이 맨 뒤인지, `ask()`가 `ollama:모델`로 답하고 `daily_counts.ollama`가 오르는지, 60초 TTL 캐시로 `/api/tags`가 한 번만 불리는지, **클라우드가 살아 있으면 `/api/tags` 호출 0회**, 클라우드 전멸 시 로컬 폴백, 서버를 내린 뒤 클라우드 응답이 0.5초 이내, 없는 모델 404가 `ollama:llama9:404b` 3600초 쿨다운을 남기고 다음 호출에서 건너뛰는지). 같은 mock을 기본 포트(11434)에 띄운 `cli status`·`cli test-ai` 실물 실행에서 `qwen2.5-coder:7b (자동)` 표시와 `OK -> OK(qwen2.5-coder:7b)`를 확인. 임시 테스트 스크립트는 커밋하지 않는다.
- **텔레그램 봇 멀티 사이트 — `/repo` 로 저장소를 바꿔 가며 일한다** — 봇이 한 번에 한 저장소를 **활성**으로 두고, 그 저장소에서 `/status`·`/qa`·`/improve`·`/build`가 돕니다. 등록된 다섯 곳: `Monomint.Web-Arcade`(별칭 `arcade`·`web-arcade`, 기본값), `Monomint.Tools`(`tools`), `Monomint.ReviewReply`(`review`, `reviewreply`), `Monomint.ClipBrief`(`clip`, `clipbrief`), `monomint-lab.github.io`(`root`, `portal`). 활성 값은 `tools/monomint/state.json`의 `active_repo`에 남아 재시작해도 유지되고, 등록 밖 저장소도 `/repo owner/name`으로 전환합니다. Web-Arcade는 지금 체크아웃을 그대로 쓰고 나머지는 `~/.cache/monomint-repos/<이름>`(`MONOMINT_REPO_CACHE`로 변경)에 clone·`pull --rebase --autostash` 하며, 전환 보고에 브랜치·파일 수·커밋 안 한 변경·**최근 커밋 3개**를 붙입니다. clone이 실패하면 활성을 이전 저장소로 되돌려, 받지도 못한 저장소에서 이후 작업이 전부 실패하는 일을 막습니다.
- **인라인 저장소 전환 버튼** — `/repo`를 인자 없이 보내면 활성 저장소 안내와 함께 다섯 저장소 버튼(`repo:arcade`·`repo:tools`·`repo:review`·`repo:clip`·`repo:root`)이 뜨고, 누르면 그 저장소로 바꿔 같은 패널을 다시 그립니다. 버튼 데이터는 텔레그램 64바이트 제한 안에서만 싣고 실제 상태는 봇 메모리에 둡니다.
- **한국어 자연어 → 실행 버튼(`tools/monomint/intent.py`)** — `/` 없는 문장은 무료 모델(light 티어·캐시)이 `improve`·`build`·`qa`·`measure`·`collect`·`indexnow`·`psi`·`repo`·`status`·`chat` 중 하나로 분류하고, 모델이 죽어 있거나 JSON을 못 주면 키워드 규칙이 대신합니다(인사·추임새는 모델을 부르지 않음). 실행 의도면 **바로 실행하지 않고** `▶ /improve 03-five-sec 버튼 크기 확대`처럼 실제 명령과 저장소를 보여 주는 카드에 `[🚀 바로 실행]`·`[❌ 취소]` 버튼을 붙입니다. 버튼에는 `act:<8자>`·`cancel:<8자>`만 싣고 명령은 메모리(`PENDING`, 1시간·40건)에 매핑해 두며, 실행을 누르면 `answerCallbackQuery`로 즉시 응답하고 버튼을 걷어낸 뒤 `dispatch(...)`로 실행해 결과를 보냅니다. 이미 처리했거나 1시간 지난 버튼은 실행하지 않고 만료를 알립니다. 잡담으로 분류되면 기존 전략 대화로 답합니다.
- **`callback_query` 폴링 지원** — `getUpdates`가 `allowed_updates: [message, callback_query]`로 콜백을 함께 받고, 처리 진입점을 `_handle_update()` 하나로 모았습니다. `answerCallbackQuery`·`editMessageText`(버튼 정리)·`sendMessage`(`reply_markup`)를 쓰고, 대표님 대화방이 아니면 실행하지 않습니다.
- **Web-Arcade 밖 저장소 작업(`tools/monomint/repo_agent.py`)** — 활성이 Web-Arcade가 아니면 `/improve <지시>`는 지시에 맞는 파일(`index.html` 우선, 이름·본문 단어로 점수)을 무료 모델이 통째로 다시 쓰게 하고, **python `compile`·html 태그 짝·js/css 괄호·json 파싱**을 통과한 것만 남긴 뒤 `git diff --stat`을 보고 `commit`·`pull --rebase`·`push` 합니다. 검사에 걸리면 파일을 이전 내용으로 되돌리고 커밋하지 않습니다. 저장소 밖 경로(`..`)·다룰 수 없는 확장자는 거부합니다. `/build <지시>`는 새 파일과 `index.html` 연결을 함께 만들고, `/qa`는 이 저장소들에서 파일 전체 문법·구조 점검으로 답합니다(`qa.py`는 Web-Arcade 전용이라 그대로 유지).
- **`cli repo [이름]`** — 텔레그램 `/repo`와 같은 전환을 터미널에서 하고, `cli status`에 활성 저장소를 한 줄 더했습니다.
- **검증(2026-12-10)** — `python3 -m py_compile tools/monomint/*.py` 통과, 임시 mock 테스트 **64항목 전부 PASS**(텔레그램 API는 전부 mock: `/repo`·`/repo tools` 전환과 `state.json` 유지·clone 실패 시 되돌림, 의도 분류와 버튼 payload 64바이트, `act`/`cancel`/`repo` 콜백의 `answerCallbackQuery`·`dispatch` 호출·버튼 정리·만료·남의 방 무시, 잡담은 버튼 없이 답변, 저장소 밖 경로 거부·깨진 결과 되돌림) + 수정 후 재검증 **12항목 PASS**(네 저장소 실물 clone 문법 점검 `mmt`·`mmR`·`mmC`·`mmp` 문제 0, `Monomint.Tools` 지면이 ```를 쓰는 게 정상이라 코드펜스 판정을 '파일이 ```로 시작'으로 좁혔다), `python3 tools/qa.py` **PASS·WARN 0**(11페이지 × 390·320·1280, 26.5s). 임시 테스트 스크립트는 커밋하지 않고 삭제.

### Added
- **03-five-sec v1.0.2 — 도전장 공유 링크 (`?challenge=NN`)** — 결과 화면의 `결과 공유`가 보내는 링크에 **내 기록(오차 ms)** 을 담습니다(`…/apps/03-five-sec/?challenge=380`, 일일 챌린지 판이면 `&mode=daily`). 지금까지는 링크를 열어도 받는 사람이 무엇을 깨야 하는지 알 수 없었습니다. 이제 링크로 들어오면 시작 패널의 소개 문장 자리에 **`도전장: 0.02초(PERFECT) 기록 깨기!`** 카드(`#challengeCard`)와 `바로 도전` 버튼이 뜨고(같은 일을 하는 기본 `시작하기`는 감춤), 플레이 중에는 스테이지 위쪽에 같은 문구의 띠(`#challengeStrip`)가 남습니다. 한 판을 마치면 결과 패널에 `✓ 도전장 성공 — 0.40초 기록을 깼습니다`(민트) 또는 `도전장 기록 0.02초 · 내 오차 407ms (387ms 차이)`(코랄)가 붙고, 공유 문구에도 도전장 결과 한 줄이 들어갑니다. **판정은 내 오차 < 링크의 기록**(동점은 미달)이고, 링크의 값은 그 판의 목표로만 쓰여 **`localStorage`(`fivesec.best`·`fivesec.stats`)를 전혀 건드리지 않습니다** — 링크를 연 사람의 최고 기록은 그대로입니다. `challenge`가 없거나 `abc`·`99999`처럼 깨진 값이면 평소 화면으로 열립니다. GA4 이벤트 `challenge_open`·`challenge_result` 추가. 가이드에 `도전장 공유` 문단과 FAQ 한 문항(+JSON-LD 4문항), pill·`?v=`·`tools/qa.py` 기대 pill을 **v1.0.2**로, `tools/qa.py`에는 `?challenge=20` 스모크 검사(카드 문구·바로 도전으로 `running` 진입·최고 기록 불변)를 추가했습니다.
- **02 계산기 v1.1.1 — 공유 링크가 내 조건을 들고 갑니다** — `apps/02-salary-2027`의 `내 결과 복사`·`공유하기`가 보내는 주소에 연봉(만 원)·급여 단위(월급)·비과세 식대·부양가족·자녀·고용보험 토글을 담습니다(`?a=6000&f=2&c=1&e=1`, 기본값과 같은 값은 생략해 링크를 짧게). 지금까지는 공유 문구에는 숫자가 있는데 링크를 열면 기본값(4,500만·부양가족 1)으로 계산돼 **보낸 사람과 받는 사람의 금액이 달랐습니다**. 이제 받는 사람이 열면 보낸 사람과 똑같은 금액이 계산된 화면이 뜨고, 입력 패널에 `공유받은 조건으로 열었어요…` 안내 한 줄(`.link-hint`)과 `기본값으로` 버튼이 함께 나옵니다. 값을 바꾸면 `history.replaceState`로 주소창도 같이 바뀌어 **주소를 복사하거나 홈 화면에 추가해도 같은 결과**가 열립니다. 링크로 들어온 방문은 기기의 저장값을 덮어쓰지 않아, 링크를 닫고 다시 열면 원래 내 조건이 그대로입니다. `a`가 없거나 값이 깨진 주소(`?a=`·`?a=abc`·범위 초과)는 평소 페이지로 열리거나 입력 범위로 클램프됩니다. **계산 공식·회귀값(월 300만·비과세 0·부양가족 1 → 2026 2,611,530 / 2027 2,604,590)·`localStorage` 키(`monomint.salary2027.v1`)는 그대로**입니다.
- **연봉이 주소에 들어가는 만큼 referrer를 못박음** — `index.html`에 `<meta name="referrer" content="strict-origin-when-cross-origin">`를 넣어, 공유 링크로 들어온 화면에서 푸터의 외부 링크(GitHub 등)를 눌러도 연봉이 담긴 전체 주소가 아니라 origin만 전달됩니다. 서버 전송은 없고, 주소는 보낸 사람의 브라우저와 그가 고른 상대에게만 남습니다.
- **02 가이드 동기화** — `apps/02-salary-2027/guide.html` 04 계산 방법에 공유 링크 설명 한 단락, FAQ에 `공유한 링크를 받으면 어떤 화면이 열리나요?` 항목(JSON-LD `FAQPage`도 함께 6문항으로), pill `v1.1.1`.
- **버전** — 02 앱 **v1.1.1**(앱·가이드 pill, `style.css`·`app.js` `?v=`), `tools/qa.py`의 02 기대 pill 두 줄, `DESIGN.md` 페이지 맵·버전 규칙, `README.md` §2 설계 메모, `sitemap.xml`의 02 두 URL `lastmod 2026-12-10`.
- **검증(2026-12-10)** — 로컬 `python3 tools/qa.py` **PASS·WARN 0**(11페이지 × 390·320·1280, 콘솔·가로 스크롤·탭<44·pill 모두 통과, CALC `2,611,530 / 2,604,590` 유지) → 커밋 `c24263d` → 라이브 `python3 tools/qa.py --live` **PASS·WARN 0**(9개 페이지 전 해상도 + 게임 딥링크 + 계산 회귀), 라이브 `?a=6000&f=2&c=1&e=1`에서 `4,232,370 → 4,217,240` 표시·안내 문구·콘솔 에러 0 확인, IndexNow 접수(HTTP 200).
- **무료 모델로 유료급 결과물 — `tools/monomint/agent.py` 템플릿 조립으로 전환** — 앱의 셸(상단 바 `.mm-top`·푸터 `.mm-foot`·제작자 표기 `by Carpe.diem`·GA4 `G-SLP33NQ8TS`·og/twitter·파비콘·`assets/brand.css`·44px 터치 규칙·`viewport-fit=cover`)을 `agent.py`가 고정 템플릿으로 만들고, 무료 모델은 앱마다 달라지는 네 부품(`css_extra`·`body_html`·`app_js`·가이드 문구)만 JSON으로 쓰게 바꿨습니다. `build_app(plan)`이 이를 `apps/{slug}/index.html`·`style.css`·`app.js`·`guide.html` 4개 파일로 조립하고, `qa.py` PAGES·`sitemap.xml`(앱·가이드 URL, `lastmod` 오늘)·포털 `index.html` 앱 그리드 카드(중복 방지, `<!--MM:CARD:slug-->` 마커)까지 자동 등록합니다. 모델이 JSON을 못 주면 1회 재시도하고, `<style>`·`<script>`를 body에 섞으면 각각 `style.css`·`app.js`로 옮겨 붙입니다.
- **`improve_app(slug, instruction)` · `verify_and_heal(slug)` 핀셋 수리** — 기존 앱을 지시대로 부분 개선하고(패치 버전 +1, pill·`?v=`·`qa.py` 기대값·sitemap 동기화), QA 실패 시에만 실패 항목과 관련된 부품(`app_js`/`css_extra`/`body_html`)을 골라 고칩니다. 이전의 "2차 검수"가 HTML 전체를 다시 쓰던 경로(12,000자 절단)를 없애고, `qa.py --json`의 실패·경고를 앱 단위로 걸러 씁니다. 모델·네트워크가 죽어 있으면 수리만 건너뛰고 검증 루프는 계속 돕니다.
- **`indexnow.py` — IndexNow 즉시 색인(무료, 키 발급 없음)** — 사이트 주소의 UUID5를 키로 저장소 루트에 `15b7855f8f4b5076b53c6797fe3271aa.txt`를 만들고(내용 동일), `ping(urls)`이 `https://api.indexnow.org/indexnow`로 `sitemap.xml`의 URL을 보냅니다. `cli indexnow [--url …] [--dry-run]`, 텔레그램 `/indexnow`.
- **`pagespeed.py` — Google PageSpeed Insights 모바일 점수(무료)** — 성능·접근성·SEO 카테고리와 FCP/LCP/TBT/CLS/SI를 출력합니다. 키 없는 호출은 공용 할당량이라 대부분 429이므로 `PSI_API_KEY`(무료, 하루 25,000건)를 `.env`에 넣는 것을 전제로 안내합니다. `cli psi [--url] [--strategy]`, 텔레그램 `/psi`.
- **`collector.collect_trends()` — 무료 트렌드 피드** — Hacker News Show HN 상위 8건과 Reddit `r/SideProject`·`r/InternetIsBeautiful` 주간 상위 글을 UA를 밝혀 읽어 `refs/external_ideas.md`의 같은 절만 갱신합니다. 차단(403)되면 이유를 파일에 남기고 HN 결과로 계속합니다. `/collect`가 내부·GitHub 수집과 함께 실행합니다.
- **Cloudflare Workers AI 폴백** — `PROVIDERS`에 `cloudflare`(`CLOUDFLARE_API_TOKEN`+`CLOUDFLARE_ACCOUNT_ID`)를 추가하고 `@cf/meta/llama-3.3-70b-instruct-fp8-fast`로 호출합니다. `fallback` 티어는 `openrouter/free` → Cloudflare 순서이고, 계정 ID가 없으면 조용히 건너뜁니다.
- **텔레그램 작업 큐 `tools/monomint/inbox.json`** — 꼬망이 `{"cmd": "/qa", "status": "pending"}` 항목을 main에 푸시하면 봇이 30초마다 `git pull --rebase --autostash`로 받아 실행합니다. 실행 전 `running`으로 바꿔 커밋·푸시(claim)해 중복 실행을 막고, 끝나면 `done`/`error`·`done_at`·`result`로 저장해 다시 커밋·푸시한 뒤 텔레그램으로 결과를 보냅니다. `cli enqueue "<cmd>" [--push]`로 큐에 넣습니다.
- **텔레그램 명령 확장** — `/status`(일일 사용량·키·서킷 브레이커·앱·인박스), `/qa`, `/improve <slug> <지시>`, `/psi`, `/indexnow`, `/collect`, `/help`. 전략 대화 프롬프트에 `DESIGN.md` 톤(딥 차콜+민트 하나, 로그인·서버 없는 정적 웹, `by Carpe.diem`)을 짧게 넣었습니다.

### Changed
- **`router.py` 무료 모델 함대 정리 + 서킷 브레이커** — 존재하지 않는 `gemini-4-hydrogen`·`gemini-3.6-flash`·`gemini-3.8-flash`(+`qwen/qwen3.8-27b`)를 `RETIRED_MODELS`로 몰아 호출하지 않고, 실제로 응답하는 `gemini-3.5-flash-lite`·`openai/gpt-oss-20b`·`openai/gpt-oss-120b`·`openrouter/free` 중심으로 티어를 다시 짰습니다(`light`=flash-lite→oss-20b, `hard`=oss-120b→flash-lite→oss-20b, `fallback`=openrouter→Cloudflare). `state.json`에 `cooldowns: {"pid:model": expire_epoch}`를 두고 404는 1시간, 429·5xx는 10분간 그 조합을 건너뛰어 같은 실패를 반복하지 않습니다. 사용자가 `models.json`을 고친 경우 그 선택을 존중하되, 빠졌거나 죽은 이름만 기본값으로 메웁니다.
- **QA 실패 시 자동 롤백** — `/build`·`/improve`가 `verify_and_heal`로 끝내 통과하지 못하면 새 앱은 폴더째 지우고 `qa.py`·`sitemap.xml`·포털 카드 등록을 걷어내고, 기존 앱은 개선 전 파일로 되돌립니다(패치 버전·pill 기대값도 복구). 깨진 상태로 `main`에 올라가지 않습니다. 롤백은 포털 카드 삽입 전후를 바이트 단위로 같게 되돌립니다.
- **무중단 예외 처리** — 텔레그램 루프·인박스 처리·`indexnow`·`pagespeed`·`collector` 어디서 네트워크/API 오류가 나도 메인 루프는 죽지 않고, 같은 경고는 5분에 한 번만 텔레그램으로 보냅니다 (429·502·타임아웃은 아래 Fixed 백오프 참고 — 이때는 경고를 보내지 않습니다). 인박스는 로컬 락 파일(`.inbox.lock`, 10분 지나면 회수)로 한 실행만 처리합니다.

### Fixed
- **수박이 폴링 429·타임아웃 백오프 — 막힌 동안 `sendMessage` 경고를 쏘지 않고 충분히 쉰다** — 맥미니 로그에서 `getUpdates`가 `HTTP Error 429: Too Many Requests`·`502`·`timed out`을 내면 `except Exception`이 `_warn("telegram", …)`으로 텔레그램 API를 또 찌르고 5초 뒤 바로 다시 폴링해 429 차단이 계속 연장되고 있었습니다. 이제 `tools/monomint/tg_bot.py`에 `_retry_after()`·`_telegram_error()`·`_rest()`를 두고 ① **429**는 응답 본문 `parameters.retry_after`(없으면 `Retry-After` 헤더)를 읽어 **+2초, 최소 30초·최대 300초** 쉬며 콘솔에만 `[텔레그램 429] N초 쉬고 다시 붙는다`를 남기고, 쉬는 동안 `_warn()`은 sendMessage 대신 `[경고 보류·429]`로 콘솔에만 씁니다(429 담장이 선 동안 다른 경고도 Telegram을 찌르지 않고, 담장이 풀리면 다음 경고는 정상 발송). ② **502/503/504·`TimeoutError`·`socket.timeout`·연결 실패**는 통신이 안 되는 상태라 경고를 보내지 않고 **12초** 쉬었다가 다음 루프로 넘어갑니다. ③ 긴 대기는 `_rest()`가 **5초 조각**으로 나눠 `cli.is_stopped()`를 조각마다 확인하고(중지가 늦지 않음), 조각마다 30초 주기 작업을 불러 **429로 텔레그램만 쉬는 동안에도 인박스·쪼꼬 감시·자율 점검은 `PULL_EVERY`(30초) 그대로 돕니다**. 토큰 오류·409 같은 그 밖의 오류는 지금처럼 5분에 한 번 경고하고 5초 쉬어 다음 루프로 갑니다. **검증(2026-12-11)** — `python3 -m py_compile tools/monomint/*.py` 통과, `python3 -m unittest discover -s tools/monomint/tests` **193항목 PASS**(기존 169 + 새 24: `retry_after` 본문/헤더/본문 우선/없음, 429 +2초·최소 30·최대 300, 502·503·504·타임아웃·DNS·연결 리셋 → 12초, 401·일반 예외 → 5초, `_rest` 조각 틱·중지 즉시 탈출·tick 예외 무해·0/음수 즉시 반환, 429 중 `_warn` 침묵·담장 해제 후 재발송, `run()` 429 → 30초/42초 대기·경고 없음·인박스 1회·타임아웃 12초·502 12초·401만 경고).### Fixed
- **P1 두 건 — 게임 `#holdBtn`의 실제 탭 높이 44px, 포털 `매주 한 판` 문구** — ① `apps/01-orbit-merge`의 HOLD는 보이는 알약이 34px(320px에서 31px)인 채 `::after`로 히트 영역만 44px를 덮고 있어, 화면에는 작은 버튼으로 보이고 그 히트 영역이 푸터 줄까지 내려가 있었습니다. 이제 **버튼 상자가 곧 44px**(`min-height: 44px`, `::after` 제거)이라 보이는 크기·히트 영역·QA 측정값이 모두 44px입니다. 늘어난 10px은 `.tray` 위 여백을 8px→6px로 줄여 일부만 쓰고, 보드는 남은 높이에 맞춰 다시 계산되어 390×844·320×640 모두 페이지 스크롤 0·가로 스크롤 0·시작 패널 안쪽 스크롤 0 그대로입니다(게임 규칙·계산·`localStorage` 키 불변, 게임 버전도 v1.8.0 유지). ② 포털 `index.html`의 `og:title`·`twitter:title`·히어로 h1 세 곳 `한 손으로, 매주 한 판.`을 **`한 손으로, 매일 쓰는 도구함.`** 으로 바꿔 격일 제작·실용 도구 방향과 맞췄습니다(`DESIGN.md` Voice 예시도 같이).
- **`sitemap.xml`에 04-quick-decision 두 URL 등록** — 새 앱이 포털·`qa.py`에는 들어갔는데 사이트맵에는 빠져 있었습니다(`lastmod 2026-12-10`, 앱 0.9·가이드 0.8).
- **03-five-sec (5초 감각 챌린지) v1.0.1 UI·포털·가이드 전면 복구** — 외부 모델이 생성한 스켈레톤 HTML(`button` 태그로 된 오버레이, 미완성 CSS, `brand.css` 미연결)과 포털 `index.html`의 한글 인코딩 깨짐(`5? ?? ???`) 및 중복 `soon03` 카드를 `DESIGN.md`·`brand.css` 규격으로 전면 재작성했습니다. 가이드(`apps/03-five-sec/guide.html`)도 실제 `game.js` 규칙(2.0초 블라인드, PERFECT ±50ms ~ MISS >600ms, 9초 자동 종료)에 맞춰 전면 개편했습니다.

### Added
- **`privacy.html` · `terms.html` 신설 (애드센스·앱 심사 대비 필수 페이지)** — 사이트 루트에 개인정보처리방침과 이용약관을 추가했습니다. 방침은 ① 수집하는 개인정보 없음(가입·로그인·서버 DB 없음) ② 기기 내 `localStorage` 저장 항목과 브라우저별 삭제 방법 ③ Google Analytics 4(`G-SLP33NQ8TS`) 전송 항목·쿠키(`_ga`, `_ga_SLP33NQ8TS`)·거부 방법 ④ 제3자 처리(Google·GitHub Pages)와 국외 이전 ⑤ 향후 광고·제휴 도입 시 사전 고지 원칙 ⑥ 이용자 권리·보관·문의를 담았고, 약관은 무료 이용 조건, 급여·세금 계산기 결과의 모의계산 성격과 한계, MIT 라이선스와 브랜드 표기의 구분, 금지행위, 면책, 준거법을 담았습니다. 두 페이지 모두 `.mm-*` 셸·44px 탭 규격·`assets/brand.css?v=1.9.0`을 따르고, 문서 레이아웃만 `assets/legal.css`(신규)에 두었습니다.
- **푸터·사이트맵 연결** — 포털·01 가이드·02 계산기·02 가이드 푸터 `mm-foot-links` 맨 앞에 `개인정보처리방침 · 이용약관`을 넣고, `sitemap.xml`에 두 URL(`lastmod` 2026-12-09, `priority` 0.5)을 등록했습니다. 링크 줄은 44px를 유지했고, 01 게임 플레이 화면의 축약 푸터는 그대로 두었습니다.
- **Search Console 소유권 확인 메타태그** — `index.html`의 `<head>`에 `<meta name="google-site-verification" content="wJCiyip86tYqG421WBAFusxLeYrUx5jmwJlMSEUXIbk" />`를 넣었습니다. `monomint.lab@gmail.com` 계정의 URL 접두어 속성(`https://monomint-lab.github.io/Monomint.Web-Arcade/`)용이고, 이 태그를 지우면 확인된 속성이 해제됩니다. `sitemap.xml`을 Search Console에 제출했습니다.

### Changed
- **제작자 표기 `by @woong0327` → `by Carpe.diem`** — 사이트에 노출되는 제작자 표기를 브랜드 이름 **Carpe.diem**으로 바꿨습니다. 대상은 ① 포털 상단 부제(`index.html`의 `.mm-brand-txt i`) ② 개인정보처리방침·이용약관 문의란 `운영 MonoMint · by Carpe.diem` ③ 이용약관 4조(지식재산권)의 저작자 표기와 5조(금지행위)의 사칭 금지 대상 ④ `DESIGN.md` 디자인 규격 ⑤ `LEGAL.md` 저작자 표기 ⑥ `README.md` 제작자 표기 설명, 그리고 LICENSE 저작권 고지에 `Carpe.diem`을 병기했습니다.
  - **상단 부제 대소문자 유지** — `assets/brand.css`의 `.mm-brand-txt i`에서 `text-transform: uppercase`를 `none`으로 바꿔, 입력한 그대로 `by Carpe.diem`으로 보이게 했습니다. 같은 규칙을 쓰는 다른 부제(`NO.0X · NAME`, `LEGAL · TERMS`)는 마크업이 이미 대문자라 화면은 그대로이고, 히어로 눈썹줄 등 다른 요소의 규칙은 건드리지 않았습니다. `DESIGN.md` 규격에도 이 원칙을 한 줄 넣었습니다.
  - **바꾸지 않은 것** — GitHub 저장소 주소 `Monomint-Lab/Monomint.Web-Arcade`, 계정 핸들 `@woong0327-debug`, 연락처 `monomint.lab@gmail.com`, LICENSE의 법적 이름 `지성웅 (Seongung Ji)`, 과거 `CHANGELOG.md`·`README.md`의 날짜별 역사 기록. 화면 문구만 바뀌었으므로 버전 pill(사이트 v1.9.1 · 게임 v1.8.0 · 02 앱 v1.1.0)과 `localStorage` 키는 올리지 않았습니다.
- **`tools/qa.py` 검증 대상 7페이지로 확대** — `PAGES`에 `/privacy.html`·`/terms.html`(pill `v1.9.0`)을 추가해 매 회차 콘솔 에러·가로 스크롤·44px 탭·pill 검사가 두 문서에도 적용됩니다. `DESIGN.md` 페이지 맵과 `QA.md` 대상·명령에도 두 페이지를 넣었습니다.
- **GA4 측정 ID 교체** — 포털·게임·계산기·가이드 두 장의 `gtag.js`와 `config`, 그리고 `game.js` 주석의 `G-5F50D54827`을 새 속성 `MonoMint Web Arcade`(계정 `MonoMint Lab`, 스트림 `MonoMint Portal`, 스트림 ID `16509470095`)의 **`G-SLP33NQ8TS`** 로 바꿨습니다. 보내는 이벤트 종류와 익명 집계 원칙은 그대로입니다. `README.md`·`LEGAL.md`의 표기도 함께 바꿨습니다.
- 분석 스크립트만 바뀌었으므로 화면·버전 pill은 올리지 않았습니다(사이트 v1.9.0 · 게임 v1.8.0 · 02 앱 v1.1.0 유지).

## [1.9.1] — 2026-12-09

### Added
- **새 브랜드 로고 — 1번 '민트 프레임 M' 시안** — `downloads/logo-preview/`의 세 시안 중 사용자가 고른 1번을 사이트 아이덴티티로 확정했습니다. 딥 차콜 `#060809` 바탕 위 `#0d1216` 둥근 카드(`#1c252b` 4px 외곽선), 그 안의 `#38f2c7` 민트 둥근 사각 프레임, 프레임 안 흰색 `#f1f5f9` 단일 `M` 모노그램(두 기둥 + 가운데 V), 우상단 민트 스파크 점으로 구성됩니다.
  - `assets/icon.svg`를 순수 SVG(외부 폰트·이미지 0)로 다시 썼습니다. 512 기준 프레임 `x95 y95 322×322 rx46`, M 줄기 중심 `x162·350`·`y184~331`, V 꼭짓점 `(256,283)`, 점 `(354,148) r14` — 16px에서도 프레임과 M이 붙지 않도록 원본 시안(프레임 21px·M 27.5px)보다 획을 굵게(프레임 34·M 37) 잡았습니다.
  - PNG 3종을 Pillow 4× 슈퍼샘플링 → Lanczos로 같은 도형에서 직접 뽑았습니다: `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`(바탕 꽉 채움 + 마크 78%로 원형·스퀴클 크롭 안전 영역 80% 확보).
  - SNS 프사용 `downloads/monomint-profile.png` 1024×1024(마크 87.4%, 원형 크롭에서 민트 프레임·M·점 모두 안쪽). 인스타·스레드·페이스북·티스토리 프사에 그대로 씁니다.

### Changed
- **7페이지 상단 마크·파비콘 통일** — 포털·01 게임·01 가이드·02 계산기·02 가이드·개인정보처리방침·이용약관의 인라인 마크(`.mm-mark` 6곳 + 게임 시작 화면 `.st-mark` 1곳)를 같은 심볼(민트 프레임 + 흰 M + 민트 점)로 바꿨습니다. 마크 상자(24px)·헤더 높이(56px)·탭 영역(44px)은 그대로라 레이아웃은 1px도 움직이지 않습니다.
- **파비콘 캐시 무효화** — 세 아이콘 링크(`icon.svg`·`icon-192.png`·`apple-touch-icon`)에 `?v=1.9.1`을 붙여, 이미 예전 로고를 캐시한 탭도 새 마크를 받게 했습니다. `og:image`·매니페스트 아이콘 경로는 그대로입니다.
- **버전 — 사이트 v1.9.1** — 포털·법적 문서 pill, `portal.css`·`legal.css`·`brand.css` 쿼리(7페이지 공통), `tools/qa.py`의 페이지별 pill 기대값, `QA.md`·`README.md`·`DESIGN.md`의 버전 표기를 함께 올렸습니다. 게임 v1.8.0·02 앱 v1.1.0은 변경 없음.

### Notes
- 게임 로직·점수·난이도·`?mode=daily`·`localStorage` 키(`orbitmerge.*`, `monomint.salary2027.v1`)·계산 공식 변화 0. 마크업은 마크 SVG 세 줄과 파비콘 쿼리만 바뀌었습니다.
- 아이콘 원본은 로고 미리보기 PNG를 픽셀 단위로 측정해 옮겼습니다(카드 39~472, 프레임 95~416, 줄기 폭 27.5, V 꼭짓점 y298). 미리보기의 SVG 파일은 PNG와 도형이 달라(네 번 꺾인 W형) 쓰지 않았습니다.

## [1.9.0] — 2026-12-09

### Added
- **`assets/brand.css` — 사이트 공통 디자인 시스템** — 포털·게임·계산기·가이드 두 장이 함께 쓰는 첫 공유 스타일시트입니다. 페이지 고유 레이아웃은 각자 파일에 남기고, 색·타이포·상단 바·푸터·버튼·pill·카드·하단 도크는 이 파일 하나를 따릅니다. 다크 전용, 프레임워크·외부 폰트 0.
  - **토큰** — `--mm-bg #060809` · `--mm-bg-2 #0b0f10` · `--mm-ink #f0f4f2` · `--mm-dim #7f8a87` · `--mm-soft #b6c1be` · `--mm-mint #38f2c7` · `--mm-mint-deep #2ee6b8` · `--mm-mint-dim #1fcfa6` · `--mm-coral #ff7a6b` · `--mm-line rgba(255,255,255,.085)` · `--mm-line-2 rgba(255,255,255,.15)`. 기존 `portal.css`·`02 style.css`·가이드 두 장의 중복 토큰은 `var(--mm-*)` 별칭으로 접었습니다.
  - **타이포 5단** — `--mm-fs-h1 clamp(30px, 8vw, 48px)` · `h2 clamp(18px, 4.6vw, 23px)` · `h3 clamp(14.5px, 3.6vw, 16.5px)` · `본문 clamp(14px, 3.7vw, 15.5px)` · `캡션 11.5px`. `.mm-h1`·`.mm-h2`·`.mm-h3`·`.mm-body`·`.mm-cap` 클래스로 적용했고, `word-break: keep-all` / `overflow-wrap: break-word`를 `body`에서 한 번만 겁니다.
  - **셸 클래스** — `.mm-top`(상단 바) · `.mm-top-in` · `.mm-brand` · `.mm-mark` · `.mm-brand-txt` · `.mm-pill` · `.mm-navlink`(44px) · `.mm-btn` · `.mm-btn--ghost` · `.mm-btn--chip` · `.mm-card` · `.mm-foot` · `.mm-foot--compact` · `.mm-dock`(하단 고정 CTA).
- **`.mm-dock` — 한 손 도크** — 가이드 두 장 끝과 02 계산기 맨 아래에 `position: sticky; bottom: 0`인 44px CTA 줄을 넣었습니다(`▶ 지금 플레이` / `내 실수령액 계산하기 →` / `내 결과 복사`). 페이지 끝에서는 흐름 자리로 돌아가 푸터를 가리지 않고, 스크롤 중에는 엄지 위치에 머뭅니다.

### Changed
- **상단 바 통일 (포털 · 02 계산기 · 두 가이드)** — 제각각이던 `.top`/`.bar` 네 벌을 `.mm-top` 하나로 바꿨습니다. `position: sticky; top: 0`, `env(safe-area-inset-top)` 패딩, 스크롤 시 `blur(12px)` 배경, 안쪽 높이 **56px**(테두리 포함 57px), 좌우 패딩 18px(≤380px에서 14px). 왼쪽은 MonoMint 마크 + 워드마크 + 부제(`NO.01 · ORBIT MERGE` / `NO.02 · SALARY 2027` / 포털은 `by @woong0327`), 오른쪽은 `vX.Y.Z` pill(24px) + 보조 링크(`플레이`/`가이드`/`계산`).
- **푸터 통일** — 문구와 순서를 하나로: `MonoMint — 100% 오리지널 코드 · 서버 없음 · 개인정보 수집 없음` + `LEGAL · CHANGELOG · GitHub · 포털`(02 계산기만 `계산값 수집 없음`). 링크는 모두 최소 44px 탭 영역이고, 페이지별 안내 한 줄(포털의 홈 화면 추가, 가이드의 요율 기준 등)만 남겼습니다.
- **01 게임 MonoMint 리브랜딩** — 네이비(`#04060e`·`#14203c`, 시안 `#4fe3ff`·바이올렛 `#a765ff`)를 걷어내고 차콜 `#060809` + 민트 하나로 맞췄습니다. `theme-color`와 `manifest.webmanifest`의 `theme_color`/`background_color`도 `#060809`. 보드 배경(캔버스)은 차콜 위에 아주 옅은 민트 글로우, 궤도 호·그리드 테두리·콤보 텍스트·HOLD 라벨은 민트, 주 버튼은 민트 채움 + 어두운 글자, 보조 버튼은 민트 외곽선 고스트로 바꿨습니다. **코어 1~6등급 색과 FEVER·코어 폭발·NEW BEST·위험 표시는 게임 기능색이라 그대로 유지**했고, 등급 구분이 흐려지지 않는 것을 스크린샷으로 확인했습니다.
- **게임 시작 화면에 MonoMint 머리글** — 기존 궤도 로고 자리에 마크 + `MonoMint` + `NO.01 · ORBIT MERGE` + `v1.8.0`을 넣고, 마크·워드마크 전체를 포털로 가는 링크로 만들었습니다. 플레이 중에는 상단 바를 넣지 않고 HUD만 유지하며, 화면 맨 아래 푸터는 `.mm-foot--compact`(`← MonoMint · 가이드·공략`)로 교체했습니다. 데스크톱(호버 가능 + 760px 이상)에서만 두 키보드 힌트가 같은 줄에 붙습니다.
- **핀치 줌 허용** — 01 게임 viewport에서 `maximum-scale=1`을 제거했습니다(접근성). 게임 중 `user-select: none`은 그대로입니다.
- **한 손 규격** — 모든 링크·버튼의 탭 영역을 최소 44×44px로 맞췄습니다. 게임 HUD의 소리·기록 버튼과 시트 닫기는 그림 크기는 그대로 두고 `::after`로 탭 영역만 44px까지 넓혔습니다(레이아웃 1px도 움직이지 않게). 02 계산기의 탭·프리셋·슬라이더·스테퍼, 가이드의 목차 칩과 FAQ 질문(`summary`)도 44px입니다. 문서형 4페이지는 상·하·좌·우 `env(safe-area-inset-*)`를 같은 방식으로 씁니다.
- **버전** — 사이트 **v1.9.0**(포털 pill·`portal.css`·`brand.css` 쿼리), 게임 **v1.8.0**(`style.css`·`game.js`·`audio.js` 쿼리·`orbitSnapshot().version`·가이드 표기), 02 앱 **v1.1.0**(`style.css`·`app.js` 쿼리·가이드 표기). **pill 규칙을 코드 주석과 README에 명시**: 포털 pill = 사이트 버전, 앱·가이드 pill = 그 앱의 버전.
- **`sitemap.xml`** — URL 목록은 그대로 두고 `lastmod`만 다섯 개 모두 `2026-12-09`로 올렸습니다.

### Fixed
- **게임 HOLD 버튼 탭 영역 44px** — `#holdBtn`이 390에서 **111.5×34px**, 320에서 **108.5×31px**로 44px에 못 미치던 것을 `::after`(높이 44px)로 보정했습니다. 소리·기록 버튼과 같은 방식이라 그림은 그대로이고 트레이 레이아웃은 1px도 움직이지 않습니다. 아래로 늘어난 몇 px은 한 줄 푸터의 빈 자리라, 푸터 링크를 그 위 레이어로 올려(`.foot .mm-foot-links a { position: relative }`) 링크 탭을 하나도 빼앗지 않게 했습니다.
- **포털 신작 주기 문구** — 실제 주기(이틀에 하나)와 어긋나던 "매주" 두 곳을 `index.html`에서 바로잡았습니다: 7행 meta description("이틀에 하나씩 새 게임이나 도구가 추가됩니다")과 72행 본문("새 게임과 도구가 이틀에 하나씩 이 자리에 추가됩니다"). 다른 문장은 건드리지 않았습니다.

### Verified
- **5페이지 × 3해상도(390×844 · 320×640 · 1280×900)** — 콘솔·페이지 에러 **0**, 404 **0**, 가로 스크롤 **0**(`scrollWidth == viewport`). 상단 바는 4페이지 모두 **57px**(안쪽 56 · 좌우 18/14px · 마크 24px · 부제 9.5/8.5px · pill 24px), 스크롤 후에도 `y=0` 고정. 푸터 링크 줄은 5페이지 모두 **44px**, 링크 글자 11.5px(게임 축약판 11px).
- **탭 영역** — 44px 미만인 링크·버튼 **0개**(02 가이드 본문 속 인라인 텍스트 링크 1개 제외 — 문장 안 링크라 WCAG 2.5.8 예외). 본문 텍스트 대비는 차콜 바탕에서 모두 **4.5:1 이상**(가장 흐린 푸터 안내 5.6:1, 민트 바탕의 버튼 글자 13.4:1).
- **표 안쪽 스크롤** — 02 비교표(320·390)와 02 가이드 표 3개는 0. 01 가이드의 표 두 개는 320에서 300px 고정 폭 때문에 **54px 가로 스크롤이 원래 있던 것**을 없앴습니다(`min-width:0` + 400px 이하에서 칸 줄바꿈) — 이제 320에서 246/246, 390에서 316/316으로 **네 표 모두 안쪽 스크롤 0**. 페이지 가로 스크롤은 다섯 페이지 모두 0.
- **게임 스모크** — 시작 화면 → 시작하기 → 코어 낙하(키보드 1·3·5열) → 게임오버 → 다시 하기까지 320×640·390×844에서 정상. 시작 패널 **320에서 안쪽 스크롤 0**(패널 413px / 스테이지 498px), 결과 패널도 320에서 311px로 스크롤 0, 기록 시트 320에서 464px / 496px로 **한 번에 다 보임**. `?mode=daily` 딥링크는 시작 화면 없이 일일 판으로 바로 들어갑니다.
- **계산 회귀** — 월 300만 원·비과세 0·부양가족 1명: 2026 실수령 **2,611,530원** / 2027 **2,604,590원**(월 −6,940 · 연 −83,280), 국민연금 142,500 → 150,000, 장기요양 14,170 → 14,990 — v1.8.0 값과 완전히 일치.
- 스크린샷: `downloads/site-unify/` (`portal-390·320`, `01-start-390`, `01-play-320`, `01-over-320·390`, `01-guide-390`, `01-grades-390`, `02-app-390·320`, `02-guide-390`).

### Notes
- **게임 로직·점수·난이도·조작·`?mode=daily`·`localStorage` 키(`orbitmerge.*`)·계산 공식·`monomint.salary2027.v1` 변화 0.** 이번 커밋은 마크업·CSS·캔버스 색·버전 문자열만 건드렸습니다.
- **코어 6등급 팔레트는 의도적으로 유지**했습니다(1 시안 · 2 파랑 · 3 보라 · 4 핑크 · 5 주황 · 6 금색). 차콜 배경에서 대비가 오히려 올라갔고, 등급 구분이 브랜드 통일보다 우선하는 게임 기능색입니다.
- 게임 화면의 두 키보드 힌트(`끌어서 놓기 / ← → Space`·`Space ×2 착지`)는 폰 푸터에서 빠지고 데스크톱에서만 보입니다 — 390px 폰에서도 보이던 것을 44px 푸터 규격에 맞춘 결과이고, 같은 내용이 가이드 01장에 그대로 있습니다.

## [1.8.0] — 2026-12-09

### Added
- **NO.02 앱 — `apps/02-salary-2027/` (2026 vs 2027 연봉 실수령 비교기)** — 연봉과 가족 조건만 넣으면 2026년과 2027년의 월 실수령액을 항목별로 나란히 계산하는 실용 계산기입니다. 순수 HTML/CSS/JS 한 벌(`index.html`·`style.css`·`app.js`·`manifest.webmanifest`)이고 외부 라이브러리·폰트는 없습니다.
  - **입력** — 연봉/월급 탭(전환 시 금액을 12로 나누거나 곱해 유지), 직접 입력과 슬라이더 동기화(연봉 1,200만~3억, 월급 100만~2,500만), 프리셋 `3,500만·4,500만·6,000만·8,000만·1억`, 비과세 식대 0~50만(기본 20만), 부양가족 1~7명(본인 포함), 8~20세 자녀 0~4명(부양가족−1로 자동 제한), `2027 고용보험 1.0% 정부안 반영` 토글(기본 OFF·미확정 라벨).
  - **결과** — 2027년 예상 월 실수령액 히어로, 2026년 대비 월·연 차액(줄면 코랄), 2026/2027 실수령 막대, 항목별 비교표(급여·국민연금·건강보험·장기요양·고용보험·소득세+지방세·실수령의 2026/2027/증감), 부양가족 공제 완화 팁, 계산 기준·면책 문구.
  - **공유** — `내 결과 복사`(클립보드)와 Web Share API(미지원·차단 시 복사로 대체). 공유 문구에 연봉·차액·라이브 링크를 담습니다.
  - **저장** — 마지막 입력값만 `localStorage` 키 `monomint.salary2027.v1`에 저장해 다음 방문에 그대로 복원하고, 기본값과 다르면 `기본값으로` 버튼을 노출합니다.
- **계산 엔진 (2026년 12월 기준 공표 자료)** — 과세월급 = 월 급여 − 비과세액. 국민연금은 기준소득월액(천 원 미만 절사, 41만~659만 원 클램프) × 4.75%(2026)/5.00%(2027, 국민연금법 부칙). 건강보험은 과세월급 × 3.595%로 두 해 동일(7.19% 동결). 장기요양은 건강보험료 × 13.14%(2026)/13.90%(2027). 고용보험은 과세월급 × 0.9%, 토글 시 2027년만 1.0%. 소득세는 연간 총급여 → 근로소득공제 → 인적공제(150만 원 × 부양가족) → 국민연금·보험료 공제 → 산출세액(6~45%) → 자녀세액공제(1명 25만·2명 55만·3명 이상 55만+1명당 40만)·근로소득세액공제(55%/71.5만+30%, 총급여 구간별 한도) → ÷12, 지방소득세 10%. 모든 보험료·세금은 10원 미만 절사.
- **가이드 `apps/02-salary-2027/guide.html`** — 2027년 요율 변화표, 월 300만 원 상세 예시, 연봉 3,000만·3,500만·4,500만·6,000만·8,000만·1억 구간별 실수령 변화표, 소득세 계산 순서와 2027년 부양가족 공제 완화(총급여 500만→750만 원·소득금액 100만→300만 원), FAQ 5개, `WebApplication`·`FAQPage` JSON-LD, `canonical`·`og:*`.
- **포털 승격** — 예정 카드였던 `NO.02`를 `NO.02 · PLAYABLE` 라이브 카드로 올렸습니다(2026/2027 막대 아트, `지금 계산 →`, `가이드·2027 요율`, `바로 계산 →`, 마지막 계산 연봉 칩). `NO.03` 예고 카드는 다음 타겟 `5초 감각 챌린지`(12/11 공개 예정)로 바꿨습니다.
- **sitemap.xml** — `apps/02-salary-2027/`와 `guide.html` 두 URL을 추가해 5개가 되었습니다(포털 lastmod 2026-12-09).

### Changed
- 포털 버전 `v1.8.0` — 상단 pill과 `assets/portal.css?v=1.8.0`을 함께 올렸습니다. `portal.css`에는 02 카드 아트(`.card-art--calc`)와 `.card-state[hidden]` 보정, 3열 그리드 비율(1.15fr·1.15fr·.78fr)을 반영했습니다. 게임(01)의 버전·자산은 v1.7.8 그대로입니다.

### Verified
- **계산 검증** — 월 급여 300만 원·비과세 0·부양가족 1명: 국민연금 142,500 → 150,000원, 건강보험 107,850원(동일), 장기요양 14,170 → 14,990원, 고용보험 27,000원, 소득세+지방세 96,950 → 95,570원, 실수령 2,611,530 → 2,604,590원(월 −6,940원·연 −83,280원). 고용보험 토글 시 2027년 30,000원.
- **화면 검증** — 390×844·320×640·1280×900에서 콘솔·페이지 에러 0, 페이지 가로 스크롤 0, 320px에서도 비교표 내부 스크롤 0, 탭·프리셋·스테퍼·토글·복사·복원·초기화 동작 확인. 스크린샷 `downloads/salary2027-verify/`.

### Notes
- 새 `localStorage` 키는 앱 전용 `monomint.salary2027.v1` 하나뿐이며, 포털 카드는 이 값을 **읽기만** 합니다. 기존 `orbitmerge.*` 키와 게임 로직 변화는 없습니다.
- GA4 `calc_compare` 이벤트에는 연봉 금액을 보내지 않고 구간(`salary_bucket`)·부양가족·자녀·토글 여부만 담습니다.

## [1.7.8] — 2026-12-08

### Changed
- **저장소 이전에 따른 주소 일괄 교체** — 저장소가 `woong0327-debug/web-arcade`에서 `Monomint-Lab/Monomint.Web-Arcade`로 옮겨지고 GitHub Pages 주소가 `https://monomint-lab.github.io/Monomint.Web-Arcade/`가 되었습니다. 저장소 안의 절대 주소를 모두 새 주소로 바꿨습니다.
- 포털·게임·가이드의 `og:url`·`og:image`·`twitter:image`·`canonical`, 가이드 JSON-LD `@id`·`url`·`isPartOf`, `robots.txt`의 `Sitemap`, `sitemap.xml`의 `loc` 3개가 새 주소입니다.
- 게임 `game.js`의 `LIVE_URL`도 새 주소라서, 결과 공유 문구의 ‘지금 플레이’ 링크와 `?mode=daily` 딥링크가 새 사이트로 열립니다. 푸터·LEGAL·README의 GitHub 링크(LEGAL·CHANGELOG·저장소)도 `Monomint-Lab/Monomint.Web-Arcade`로 바꿨습니다.
- 버전 동기화: 포털 pill·`portal.css?v=1.7.8`, 게임 footer·세 자산 `?v=1.7.8`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.7.8, 가이드 pill·본문·푸터, README.

### Notes
- **`localStorage` 키(`orbitmerge.*`)·저장 데이터·게임 로직 변화 0.** 주소가 바뀌어도 기존 기록·연속일·설정은 그대로 남습니다. 다만 옛 주소(`https://woong0327-debug.github.io/web-arcade/`)는 404가 되므로, 예전에 공유한 링크와 홈 화면 바로가기는 새 주소로 바꿔야 합니다.
- 제작자 표기 `by @woong0327`(포털 상단)와 LEGAL·LICENSE의 저작자 핸들 `@woong0327-debug`는 브랜드·저작자 표기라서 유지합니다.

## [1.7.7] — 2026-12-08

### Changed
- **포털 간판 `WEB ARCADE` → `MonoMint`** — 1인 스튜디오 브랜드 확정(`monomint.lab@gmail.com`)에 맞춰 포털의 브랜드 표기·메타·매니페스트·푸터를 한 이름으로 맞췄습니다. 상단은 `MonoMint`(`Mint`만 민트) + `by @woong0327`, 히어로 눈썹줄은 `MONOMINT · ORIGINAL MINI ARCADE`, `<title>`은 `MonoMint — 오리지널 미니 아케이드`입니다. **저장소 주소(`/web-arcade/`)와 `localStorage` 키(`orbitmerge.*`)는 그대로**입니다.
- **컬러 팔레트 “모노 + 민트”** — `assets/portal.css`를 다시 썼습니다. 배경 딥 차콜 `#060809`, 글자 오프화이트 `#f0f4f2`, 포인트는 민트 `#38f2c7`/`#2ee6b8` 하나뿐입니다. 기존 시안(`#4fe3ff`)·바이올렛(`#a765ff`) 그라데이션과 금색(`#ffd76a`)은 포털에서 모두 제거하고, 오늘 클리어·이번 주 7/7 같은 “해냈다” 상태는 **민트 반전 칩**(민트 바탕 + `#04120e` 글자)으로 바꿨습니다. 연속일 칩은 무채색으로 물러나 색이 하나만 남습니다. 카드 아트(궤도 오브)도 민트 코어 + 무채색 위성으로 다시 칠했습니다.
- **로고·아이콘 재작성** — `assets/icon.svg`를 딥 차콜 바탕 + 민트 모노그램 `M`(두 기둥 + 깊은 V)으로 새로 그렸습니다. `icon-192.png`·`icon-512.png`·`icon-maskable-512.png`도 이 SVG에서 다시 뽑았고(마스크용은 안전 영역을 위해 88% 축소), 헤더·가이드의 인라인 브랜드 마크도 같은 `M`으로 교체했습니다.
- **매니페스트** — 포털 `name`/`short_name` `MonoMint`, 설명·`background_color`/`theme_color` `#060809`. 게임 매니페스트는 이름 `Orbit Merge` 그대로 두었습니다.
- **Orbit Merge 쪽 동기화** — `<title>`·`og:title`·`og:site_name`·`twitter:title`이 `Orbit Merge · MonoMint`, 게임오버의 복귀 버튼이 `아케이드` → `MonoMint`, 결과 공유 문구에 `MonoMint · 오리지널 미니 아케이드` 서명 줄 추가(링크 바로 위).
- **가이드** — 상단 브랜드 `MonoMint`(+ 민트 `M` 마크), `MonoMint 홈` 링크 두 곳, JSON-LD `publisher.name` `MonoMint`, `<title>` `Orbit Merge 가이드·공략 · MonoMint`.
- 버전 동기화: 포털 pill·`portal.css?v=1.7.7`, 게임 footer·세 자산 `?v=1.7.7`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.7.7, 가이드 pill·본문·푸터, README, `?v=1.7.6` 잔여 0.

### Added
- **SNS 프로필 에셋** — `downloads/monomint-profile.png`(1024×1024, 저장소 밖). 포털 아이콘과 같은 모노그램을 더 큰 여백으로 앉혀 원형 크롭에서도 잘리지 않게 했습니다.

### Notes
- 새 `localStorage` 키 0, 런타임 로직 변화 0(공유 문구 한 줄 제외). 게임 화면의 색(오비트의 시안·바이올렛)은 게임 고유 아이덴티티로 남겨 두었습니다.

## [1.7.6] — 2026-12-08

### Added
- **일일 챌린지 목표 달성 연출(`DAILY CLEAR!`)** — 오늘의 챌린지 판에서 `S.score >= S.dailyRun.target`이 되는 순간 판을 끝내지 않고 바로 알립니다. `S.dailyCleared`(판당 1회, `reset()`에서 `false`)를 세우고 `onDailyClear(justNewBest)`가 민트(`#38f2c7`) 배너·링·파티클을 터뜨린 뒤 `Sfx.dailyClear()` 4음 팡파레를 울립니다. 판이 도는 중에 달성 사실을 알 수 없던 v1.7.5까지의 동작을 채우는 변경입니다.
- 배너 위치는 `NEW BEST!`(`gridH × 0.28`)와 겹치지 않게 잡았습니다 — 같은 점수 갱신에서 둘 다 터지면 `gridH × 0.40`, 따로 터지면 `gridH × 0.30`. `calm()`(모션 줄이기)이면 링·파티클 없이 제자리 배너로만 보이고, 효과음은 그대로 납니다.
- **HUD 클리어 표시** — 일일 판의 점수 라벨이 달성 전 `SCORE / 목표`에서 달성 후 **`✓ CLEAR / 목표`**로 바뀌고 민트색(`.hud-label.is-clear`)으로 물듭니다. 320px에서도 한 줄에 들어가도록 일일 판에서 자간을 좁혔습니다(`.hud-label.is-tight`).
- `orbitSnapshot().dailyCleared`(불리언)를 추가해 밖에서 달성 여부를 읽을 수 있습니다. **새 `localStorage` 키 0**.

### Changed
- `Sfx.goal`(오늘 목표 도달음)을 `Sfx.dailyClear`(4음 팡파레)로 확장했습니다. 이 함수를 부르던 곳은 `onDailyClear()` 한 곳뿐입니다.
- 가이드 `04 일일 챌린지` 절에 실시간 클리어 안내 한 줄을 보강했습니다.
- 버전 동기화: 포털 pill·`portal.css?v=1.7.6`, 게임 footer·세 자산 `?v=1.7.6`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.7.6, 가이드 pill·본문·푸터, `?v=1.7.5` 잔여 0.

## [1.7.5] — 2026-12-08

### Added
- **오늘의 챌린지 딥링크(`?mode=daily`)** — `apps/01-orbit-merge/?mode=daily`로 열면 시작 화면(`#oscr`)을 띄우지 않고 **오늘의 챌린지 판이 바로 시작**됩니다. 부팅 때 `new URLSearchParams(window.location.search).get('mode')`를 한 번 읽어 `'daily'`일 때만 `startGame(true)`를 호출하므로, 판 초기화·시드·HUD(`SCORE / 목표`)·GA4 `game_start(mode:'daily')`가 시작 화면 버튼과 같은 경로입니다. 다른 값·쿼리 없음이면 기존 시작 화면 그대로. `orbitSnapshot().daily`(`{date, target}` 또는 `null`)로 어느 판인지 밖에서 확인할 수 있습니다(v1.7.4까지는 노출되지 않던 값).
- **포털 카드의 `오늘의 챌린지 →` 바로가기** — Orbit Merge 카드 하단 `가이드·공략` 줄(`.card-aux`)에 같은 딥링크 버튼이 붙어 한 번에 일일 판으로 들어갑니다. 오늘 클리어했으면 `✓ 오늘 챌린지`(금색 `.is-clear`)로 바뀌고, 카드 위 `오늘` 칩과 **같은 `orbitmerge.daily` 기록**을 읽습니다. 탭은 GA4 `select_app`에 `mode: 'daily'`를 함께 보냅니다.

### Fixed
- **딥링크 진입 때 시작 화면이 깜빡이지 않습니다** — 게임 `index.html`의 `<head>`에 있는 한 줄짜리 인라인 스크립트가 `?mode=daily`일 때 `<html data-boot="daily">`를 먼저 달고, `style.css`의 `html[data-boot="daily"] #oscr { display: none; }`가 본문이 그려지기 전에 시작 오버레이를 숨깁니다. `game.js`는 일일 판을 깔기 직전에 태그를 지우므로, 스크립트가 늦게 도착하거나 실패하면 평소 시작 화면으로 돌아갑니다(스크립트 없이도 화면이 비어 보이지 않음).

### Changed
- **공유 링크가 모드에 따라 갈립니다** — 일일 챌린지 판의 `결과 공유`는 링크 끝에 `?mode=daily`를 붙여, 받은 사람이 열면 같은 날의 챌린지로 바로 들어갑니다. 일반 판 공유는 기존 URL 그대로이고, 두 주소 모두 `LIVE_URL` 한 접두사에서 만들어 도메인 이전 대비 일관성을 유지합니다.
- 포털 `.card-aux`를 `space-between`으로 바꿔 좌측 `가이드·공략`·우측 `오늘의 챌린지 →`로 배치하고, 320px에서도 두 칩이 한 줄에 들어가도록 패딩·글자를 맞췄습니다.
- 이후 `다시 하기`·`일반 모드로 플레이`(v1.7.4)·`아케이드` 복귀는 손대지 않았습니다. **새 `localStorage` 키 0**.
- 버전 동기화: 포털 pill·`portal.css?v=1.7.5`, 게임 footer·세 자산 `?v=1.7.5`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.7.5, 가이드 pill·본문·푸터, `?v=1.7.4` 잔여 0.

## [1.7.4] — 2026-12-08

### Added
- **게임오버 패널에서 일반 모드 ↔ 오늘의 챌린지 원탭 전환** — `다시 하기` 아래에 모드 전환 버튼(`#overSwitchBtn`)이 붙었습니다. 일반 모드로 끝나면 `오늘의 챌린지 · 목표 N`(그날 이미 클리어했으면 `오늘의 챌린지 · ✓ 클리어`), 오늘의 챌린지로 끝나면 `일반 모드로 플레이`로 바뀌고, 누르면 **그 자리에서 반대 모드의 새 판**이 시작됩니다. 아케이드로 나갔다 돌아오거나 새로고침할 필요가 없고, `다시 하기`는 지금처럼 직전 모드를 이어갑니다.
  - 문구는 `gameOver()`가 `paintOverSwitch()`로 다시 계산합니다. 기준은 시작 화면의 오늘의 챌린지 버튼(`#dailySub`)과 **같은 날짜·기록**(`dateKey()`·`dailyTarget()`·`todayCleared()`)이라, 두 화면이 다른 목표를 말하지 않습니다. 클리어 상태의 금색 톤도 `.btn--daily.is-clear`와 같은 `.is-clear` 클래스로 맞췄습니다.
  - 판정·점수·저장 로직은 그대로이고 **새 `localStorage` 키는 없습니다**(`orbitmerge.daily`·`orbitmerge.streak`을 읽기만 함).

### Fixed
- **가로 모드에서 오늘의 챌린지 결과 패널이 안쪽으로 스크롤되던 문제** — 844×390에서 12px, 667×375에서 27px이 넘치던 상태였습니다. `@media (max-height: 480px)`에서 `#oscrOver` 패널만 폭을 460px로 넓혀 `다시 하기`와 모드 전환 버튼을 **나란히 2열**로 놓고(세로 폰은 지금처럼 위아래), 오버레이 여백·점수 크기·일일 결과 줄 여백을 조금씩 당겨 **두 크기 모두 안쪽 스크롤 0**으로 맞췄습니다.
- 새 버튼이 한 줄 늘어난 만큼 세로 화면도 다시 확인해, 320×640 일일 결과까지 포함해 패널이 스테이지 안에 남습니다(`#oscrOver .panel`의 `max-height: 100%`+`overflow-y: auto` 가드는 유지).

### Verified
- 로컬 **186항목 통과**: 네 세로 크기(390×844 · 360×740 · 320×640 · 1280×800)에서 실제 조작 판(합체 1회 → 꽉 찬 열 2개로 종료)을 게임오버까지 진행해 ① 버튼 문구가 `오늘의 챌린지 · 목표 N`이고 N이 시작 화면 `#dailySub`의 목표와 같은지, ② 클릭 한 번에 `S.dailyRun`이 오늘 날짜로 채워진 **새 판**(점수 0 · 낙하 0 · 두 화면 닫힘 · HUD `SCORE / 목표`)이 바로 시작되는지 확인했습니다. 일일 챌린지로 끝낸 390×844·320×640에서는 문구가 `일반 모드로 플레이`로 바뀌고 클릭 시 `S.dailyRun === null`인 일반 판이 시작됩니다.
- 오늘 클리어를 시드한 경우(`orbitmerge.daily` `{date:오늘, clear:true}`) `오늘의 챌린지 · ✓ 클리어` + `.is-clear` 금색 톤, 클릭 시 오늘의 챌린지 판 시작.
- 레이아웃(안쪽 스크롤 · 페이지 스크롤 · 겹침/잘림): 패널 높이 **390×844 342.2px · 360×740 342.2px · 320×640 318.9px · 1280×800 342.2px**(일일 결과 포함 371.5 / 371.5 / 348.2 / 371.5px), 스테이지 아래 간격 **173.6 / 131.2 / 95.9 / 159.7px**(일일 159 / 116.6 / 75.8 / 145.1px), 가로 모드 **844×390 32.7px(일일 21.4px)**·**667×375 25.2px(일일 13.9px)** — 여섯 크기 모두 안쪽 스크롤 0 · 페이지 가로/세로 스크롤 0 · 버튼 겹침 0 · 라벨 잘림 0(`scrollWidth ≤ clientWidth`).
- 가로 모드에서 두 버튼이 같은 줄(중심 y 오차 3px 이내)·폭 226px·높이 35px로 나란히 서고, `결과 공유` 줄과도 겹치지 않습니다. 세로 화면에서는 폭 330px(390·1280) / 302px(360) / 262px(320)로 `다시 하기`와 같은 폭입니다.
- **실제 플레이 1판**(시작 → 키보드 낙하/착지 반복, 390×844)이 게임오버까지 도달해 버튼 문구가 목표로 채워지고, 클릭하면 일일 챌린지 판이 점수 0으로 시작합니다. 콘솔·페이지 에러 0, 4xx·실패 요청 0, `localStorage` 키 구성 불변.
- 버전 동기화: 포털 pill·`portal.css?v=1.7.4`, 게임 footer·세 자산 `?v=1.7.4`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.7.4, 가이드 pill·본문·푸터, `?v=1.7.3` 잔여 0.
- 라이브(GitHub Pages 게시 후) **109항목 통과**: 서빙된 `style.css`에 `.btn--switch`·`.over-primary`·480px 2열 단계가, `game.js`에 `paintOverSwitch()`·`version: '1.7.4'`가 실제로 들어 있습니다. 여섯 크기에서 **실제 키보드 플레이**로 게임오버까지(390×844 36드롭 · 360×740 37 · 320×640 43 · 1280×800 31 · 844×390 36 · 667×375 32) 진행해 패널 높이 **344.2 / 344.2 / 320.9 / 344.2px**·아래 간격 **172.6 / 130.2 / 94.9 / 158.7px**, 가로 **195.2px(간격 31.2 · 23.7px)**, 일일 챌린지로 끝낸 가로는 **218px(간격 19.9 · 12.4px)** — 전부 안쪽 스크롤 0·페이지 스크롤 0, 버튼 문구와 폭(세로 330/302/262px, 가로 226×36px)도 같습니다. 각 크기에서 버튼을 한 번 눌러 `SCORE / 3,800` 일일 판이 점수 0으로 시작하고, 가로 일일 종료에서는 누르면 `SCORE` 일반 판으로 돌아갑니다. 콘솔·페이지 에러 0, 4xx·실패 요청 0.
- 스크린샷: `tmp/v174_final_390x844`·`v174_over_gen_{390x844,360x740,320x640,1280x800}.png`·`v174_over_daily_{390x844,320x640}.png`·`v174_over_clear_390.png`·`v174_final_667x375.png`·`v174_final_844x390_daily.png`·`v174_guide_360.png`.

## [1.7.3] — 2026-12-08

### Added
- **게임오버 패널에 이번 판 요약 세 칸** — 점수·BEST 아래, 일일 결과 문구 위에 **최고 콤보 `×N`** · **코어 폭발 `N회`** · **생존 `N수`**가 3열 균등 칩으로 붙습니다. 방금 끝난 판에서 몇 콤보를 냈는지, 코어 폭발을 몇 번 했는지, 몇 수를 버텼는지가 공유 문구를 열지 않아도 바로 보입니다.
  - 값은 판이 도는 동안의 실제 기록에서 옵니다. `S.run.bestChain`·`S.run.bursts`에 더해 **낙하한 코어 수 `S.drops`**를 `land()`에서 세고, `gameOver()`가 `#overStats`에 반영합니다. 콤보는 게임 중 HUD의 `CHAIN ×N`·결과 공유 문구와 **같은 기준(2연쇄부터)** 이라 화면·공유·HUD가 서로 다른 숫자를 보여 주지 않습니다.
  - 0인 칸은 숫자만 흐리게(`#6f7d9b`) 가라앉아 "이번 판에는 없었다"가 한눈에 읽힙니다. 색만으로 구분하지 않도록 칸마다 라벨(`최고 콤보`·`코어 폭발`·`생존`)이 붙어 있고, 컨테이너에 `aria-label="이번 판 요약"`을 두었습니다.
  - 패널이 한 줄 길어졌으므로 `#oscrOver .panel`에 `max-height: 100%`·`overflow-y: auto`·`overscroll-behavior: contain` 가드를 두어, 어떤 화면에서도 패널 아래 테두리가 스테이지 안에 남습니다. 이어서 밀도 단계: `max-height: 640px`(칩 15px·여백 축소), `max-width: 375px`(칩 16px), `max-height: 480px`(가로 모드 — 칩 13px·점수 38px·버튼 여백 축소)로 844×390·667×375에서도 안쪽 스크롤 0.
- `orbitSnapshot().run`(`bestChain`·`bursts`·`drops`) — 결과 패널이 요약한 값을 브라우저 밖에서 읽기 전용으로 확인할 수 있습니다.

### Unchanged
- 판정·난수·점수·합체·저장 로직 없음. **새 `localStorage` 키·새 파일·새 이미지 0** — `S.drops`는 메모리에만 쌓입니다. 결과 공유 문구·기록 시트 내용은 그대로입니다. 가이드에는 결과 화면 설명 한 줄과 버전 표기만 더했습니다.

### Verified
- 로컬 **149항목 통과**: 네 크기에서 조작한 판(연쇄 2 · 6+6 폭발 1 · 낙하 3수)을 게임오버까지 진행해 칩이 `×2`·`1회`·`3수`로 스냅샷 값과 일치. 패널 높이 **390×844 284.2px · 360×740 284.2px · 320×640 260.9px · 1280×800 284.2px**, 스테이지 아래 간격 **202.6 / 160.2 / 124.9 / 188.7px**, 안쪽 스크롤 0·가로 스크롤 0·세로 페이지 스크롤 0. 일일 챌린지 결과 문구가 함께 뜬 360×740(313.5px)·320×640(290.2px)도 안쪽 스크롤 0. 칩 세 개 폭 오차 1.5px 이내, 높이 49.2/49.2/41.9px.
- 0 상태(합체 없이 2수 만에 종료)에서 `×0`·`0회`만 흐려지고 `2수`는 그대로 — 칩 세 개 중 두 개만 `is-zero`.
- **실제 플레이 1판**(시작 → 키보드 낙하/착지 반복)이 게임오버까지 도달해 `×4`·`0회`·`34수`를 표시, 낙하 수가 스냅샷과 일치. 콘솔·페이지 에러 0, 4xx·실패 요청 0, `localStorage` 키 구성 불변(새 키 없음).
- 가로 모드 844×390·667×375에서 패널이 스테이지 안(아래 간격 26.2·19.7px)에 있고 안쪽 스크롤 0, 시작 화면의 두 진입 버튼도 스테이지 안.
- 버전 동기화: 포털 pill·`portal.css?v=1.7.3`, 게임 footer·세 자산 `?v=1.7.3`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.7.3, 가이드 pill·본문·푸터, `?v=1.7.2` 잔여 0.
- 라이브(GitHub Pages 게시 후) **79항목 통과**: 서빙된 `style.css`에 `.over-stats`·`repeat(3, 1fr)`·`#oscrOver .panel` 가드·`is-zero`·480px 단계가 실제로 들어 있고, `game.js`에 `paintRunSummary()`·`S.drops += 1`·`version: '1.7.3'`가 서빙됩니다. 네 크기에서 **실제 키보드 플레이**로 게임오버까지(390×844 24드롭 · 360×740 35드롭 · 320×640 38드롭 · 1280×800 32드롭) 진행해 칩 값이 `orbitSnapshot().run`과 일치(`×3 0회 24수` / `×4 0회 35수` / `×4 0회 38수` / `×3 0회 32수`), 패널 높이 **284.2 / 284.2 / 260.9 / 284.2px**·아래 간격 **202.6 / 160.2 / 124.9 / 188.7px**·안쪽 스크롤 0·가로 스크롤 0, 가이드 pill·본문 v1.7.3, 에러·4xx·실패 요청 0. 라이브 스크린샷: `tmp/v173_live_over_{390x844,360x740,320x640,1280x800}.png`.
- 스크린샷: `tmp/v173_over_390x844.png`·`v173_over_360x740.png`·`v173_over_320x640.png`·`v173_over_1280x800.png`·`v173_over_zero_390.png`·`v173_over_play_390.png`·`v173_over_daily_360x740.png`·`v173_over_daily_320x640.png`·`v173_over_844x390.png`·`v173_start_844x390.png`·`v173_guide_360.png`.

## [1.7.2] — 2026-12-08

### Fixed
- **기록 시트가 작은 폰에서 스테이지 밖으로 밀려나던 문제** — 360×740에서는 시트가 화면 아래로 **50px**, 320×640에서는 **158px** 넘게 밀려나 사운드·접근성 토글이 보이지 않았습니다(기록이 꽉 찬 상태 실측값). 390×844·1280×800도 기록이 꽉 차면 0~4px씩 스크롤이 생겼습니다.
  - `.sheet-panel`에 `max-height: 100%`와 `overflow-y: auto`를 추가해, **어떤 화면 크기에서도 패널의 아래 테두리는 스테이지 안에 머뭅니다**. 넘치는 내용은 패널 안에서만 스크롤되고(`overscroll-behavior: contain`), 페이지·시트가 같이 밀리지 않습니다.
  - `max-height: 760px` 단계: 390×740 같은 짧은 폰에서 패널·구역 여백, 통계 타일 패딩, 차트 높이를 1~2px씩 당깁니다.
  - `max-height: 690px` 단계: 360×640·320×640·375×667은 구역·라벨을 **하나도 버리지 않고** 밀도만 올립니다(숫자 19→15px, 차트 24px·히스토그램 10px·7일 스트립 10px, 설정 행 한 줄).
  - `max-width: 375px`: 좁은 폰은 패널 안쪽 여백·구역 간격을 조금 더 줄입니다.
- **최근 7판 차트의 점수 라벨이 머리글과 겹치던 문제** — 가장 최근 판이 최고점일 때 막대 위 `5,230` 라벨이 `평균 2,789` 바로 밑에 붙어 두 숫자가 겹쳐 보였습니다. 차트 위 **12px을 라벨 레인**으로 비워 두어 라벨과 머리글 사이에 9.5~12px 간격이 남습니다.

### Unchanged
- 마크업·판정·난수·점수·저장 로직 없음. 바뀔 파일은 `style.css` 하나이고, 새 `localStorage` 키·새 파일·새 이미지 0. 시트 내용(통계·차트·설정 행)은 전부 그대로입니다.

### Verified
- 로컬 **169항목 통과**: 기록이 꽉 찬 상태로 360×740 · 320×640 · 390×844 · 1280×800 · 375×667 · 390×740에서 패널이 시트 안에 있고(아래 간격 8.8~26.7px) **안쪽 스크롤 0**, 가로 스크롤 0, 콘솔·페이지 에러 0. 빈 기록 상태·가로 모드(844×390)·1280×560도 확인(패널은 화면 안에 남고 내용만 안쪽에서 스크롤). 실제 키보드 플레이·재시작·기록 저장 정상, `localStorage` 키 구성 그대로.
- 라이브(GitHub Pages 게시 후) **64항목 통과**: 서빙된 `style.css`에 `max-height: 100%`·`overflow-y: auto`·760/690px 단계·라벨 레인·`overscroll-behavior`가 실제로 들어 있고, 360×740·320×640·390×844·1280×800에서 패널 아래 간격 **26.67 / 8.83 / 15.02 / 13.17px**·안쪽 스크롤 0·가로 스크롤 0·구역 잘림 0. `orbitSnapshot().version` 1.7.2, 실제 키보드 12드롭에서 코어 착지·점수 정상, 가이드 pill·본문 v1.7.2, 에러·4xx·실패 요청 0.

## [1.7.1] — 2026-12-08

### Changed
- **상단 띠 세 덩어리를 실측 배치로** — 보드 위 띠 한 줄에 함께 뜨는 왼쪽 `상승 N수`, 가운데 `1 → 2 → 3 → 4 → 5 → 6 → ✦` 도감, 오른쪽 `꽉 찬 열 N/2`가 좁은 화면에서 겹치거나 도감을 덮던 경로를 없앴습니다.
  - `layoutCodex()`가 두 배지의 폭을 **가장 긴 문구(`상승 10수`, `꽉 찬 열 2/2`)로 미리 재고**, 도감은 남은 폭 안에서만 가운데 정렬합니다. 숫자가 바뀌어도 배지 좌표·폭이 흔들리지 않습니다.
  - 폭이 모자라면 도감 칩 지름을 **11px까지** 줄이고, 그래도 모자란 극단 폭(뷰포트 약 260px 이하)에서는 `꽉찬 1/2`로 문구를 줄입니다. 띠 높이는 **22px 고정**이라 보드가 밀리지 않습니다.
  - 예전 fallback(오른쪽 → 왼쪽 끝 → **도감 위 가운데**)을 삭제했습니다. 280px 뷰포트에서 오른쪽 배지가 도감 가운데를 덮던 실제 겹침이 이 경로에서 나왔습니다.
  - 측정값(간격은 도감–배지 사이): 360px **44 / 44px**, 390px **42.8 / 42.8px**, 320px **24 / 24px**, 280px **7 / 7px**(도감 지름 12.6px), 1280px **131 / 131px**. 260px 이하에서는 `꽉찬 1/2` 축소 문구로 내려가고, 띠 높이 22px·간격 양수는 그대로라 겹침 0입니다. 캔버스 픽셀 스캔에서 세 덩어리가 이어진 구간 0건.
- **HUD 한 줄 유지(≤375px)** — `.hud` 간격·`.hud-center` 폭(128→108px)·점수 폰트(25→23px)를 한 단계 줄이고, `.hud-value`·`.chain`·`.tray-k`·`.foot span`에 `white-space: nowrap`을 걸었습니다.
- **footer 한 줄 유지(≤375px)** — 터치폰에 의미 없는 키보드 안내 두 개(`끌어서 놓기 / ← → Space`, `Space ×2 착지`)를 숨겨 360px에서 footer가 두 줄로 접혀 보드 높이를 잡아먹던 것을 없앴습니다.
- **포털 예정 신작 카드 02·03을 확정 로드맵으로 교체** — `구독료 새는 돈 검거 영수증`(12/9) → **`2026 vs 2027 월급 변화 비교기`**(12/9), `스카이 스택`(12/11) → **`5초 감각 챌린지`**(12/11). 카드 제목은 `다음 신작`·`그 다음 신작`, 설명도 각 앱에 맞게 바꿨고, 포털 리드·메타 설명은 "새 게임과 도구가 매주"로 넓혔습니다. 12/9부터 실용앱과 게임이 번갈아 나오는 로드맵(`02-salary-2027` → `03-five-sec` → `04-korea-rank` → `05-sky-stack`)과 포털이 어긋나지 않습니다.

### Added
- `orbitSnapshot().codex.strip` — `상승`·`도감`·`꽉 찬 열` 세 덩어리의 좌표·폭·폰트 크기(읽기 전용). 겹침을 브라우저 밖에서도 확인할 수 있습니다.

### Unchanged
- 판정·난수·점수·저장 로직 없음. 새 `localStorage` 키·새 파일·새 이미지 0. 게임 가이드의 규칙 설명은 바뀌지 않았고 버전 표기만 `v1.7.1`로 올렸습니다.

### Verified
- 로컬(360×740 · 390×844 · 1280×800 · 320×640 · 280×560) + 포털 3폭 + 가이드 2폭 = **230항목 통과**. 라이브(GitHub Pages 게시 후) **58항목 통과**: 포털 02·03 카드 펼침·토스트, 게임 `orbitSnapshot().version` 1.7.1과 띠 간격·픽셀 겹침 0, 실제 키보드 플레이, 가이드 pill. 콘솔·페이지 에러·4xx·실패 요청 0, 가로 스크롤 0.

## [1.7.0] — 2026-12-08

### Changed
- **천장 경고를 세 상태로 분리** — 같은 7칸이라도 꽉 찬 열이 있느냐에 따라 게임오버까지 한 수인지가 달라지므로, 보드의 열 상태를 세 가지로 나눠 그립니다.
  - **7칸 열 · 꽉 찬 열 0개(경고)** — 빈 8번째 칸에 호박색(주황) 점선 테두리와 은은한 펄스, 그 열의 천장선을 호박색으로 덮고 칸 안에 `!`를 그립니다. 펄스는 느립니다(≈260ms 주기 sin).
  - **7칸 열 · 꽉 찬 열 1개 이상(매치포인트)** — 다음 한 수가 곧 게임오버이므로 빨간색으로 격상합니다. 펄스가 빨라지고(132ms) 표시가 `!!`로 늘며, 점선 테두리 안에 이중 테두리를 하나 더 그려 색을 구분하기 어려운 화면에서도 "한 단계 더 급함"이 읽힙니다.
  - **8칸 열(닫힘)** — 경고가 아니라 막힌 열이므로 펄스 없이 정지한 마감선(밝은 분홍 2.8px + 얽은 안쪽 1px 선)과 옅은 적색 틴트로만 표시합니다. 점선으로 펄스하는 7칸 열과 모양·움직임이 모두 달라 섞이지 않습니다.
  - `!` 표시에는 어두운 외곽선(`strokeText`)을 넣어 호박색·빨간색 위에서도 읽히고, 같은 열을 조준 중일 때는 이 점선 배지와 `!`를 그리지 않고, 그 열은 착지 칸의 굵은 실선 테두리와 사선 빗금으로 표시합니다(아래 조준 피드백).
- **조준 피드백(`drawAim`)** — 조준 중인 열의 천장 상태를 레인에 그대로 입힙니다. 7칸 레인이면 레인 바탕·세로 안내광·점선 가이드·착지 링·착지 칸이 경고색(매치포인트면 빨강)으로 바뀌고, 착지 칸 안에 사선 빗금과 굵은 실선 테두리(매치포인트는 안쪽에 한 겹 더)를 그립니다. 다른 열의 점선 배지·`!`/`!!`와 모양이 겹치지 않아 조준한 열이 곧바로 구분됩니다. 착지 칸에서 합체가 가능하면(탈출 가능) 경고색 대신 금색 합체 프레임·합체 연결선을 그대로 쓰므로 "한 수로 빠져나갈 수 있는지"가 색과 모양으로 동시에 읽힙니다. 8칸 열을 조준하면 열 전체에 정지한 점선 테두리를 그려 여기에는 놓을 수 없다는 것을 보입니다.
- **접근성** — `모션 줄이기`에서는 펄스·점선 흐름·회전을 멈추고 같은 점선·테두리를 정적으로 그립니다(경고 위계는 색·굵기·`!`/`!!`로 유지). `색약 대비 강화`에서는 경고 선 두께(1.5→2.6~3px)와 불투명도를 올립니다.
- **스크린리더 요약** — `#board`의 `aria-label`에 `위험 열 N개`(7칸 열 수)를, 꽉 찬 열과 함께 있으면 `매치포인트`를 덧붙입니다. 기존 `꽉 찬 열 N/2`·`바닥 상승까지 N수` 순서와 형식은 그대로입니다.

### Added
- **`orbitSnapshot().dangerCols`** — 7칸(천장 한 칸 잔여) 열 수를 읽기 전용으로 노출합니다. 기존 `fullCols`·`heights`와 같은 성격이고 setter는 없습니다.

### Technical
- **새 상태·새 저장 없음** — `columnDanger()`·`fullCols()`이 이미 계산하던 높이만 읽어 그리므로 규칙·판정·난수·점수는 바꾸지 않았습니다. 새 `localStorage` 키·새 파일·새 이미지·새 의존성 없음(전부 캔버스 드로잉).
- **문서·버전** — 가이드 ⑥절 경고 단락과 접근성 항목, `README`(천장 경고 절·접근성 절), 이 CHANGELOG를 `v1.7.0`에 맞췄습니다. 포털 pill·`portal.css?v=1.7.0`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.7.0`, 세 스크립트/스타일 헤더, `orbitSnapshot().version` `1.7.0`, guide pill·본문·푸터 동기화. 상대 경로와 `github.io` 절대 URL 접두사는 그대로라 도메인 이전에 영향이 없습니다.
- **검증** — 로컬 headless Chromium 390×844(터치·dpr2) / 1280×800에서 **82항목 전부 통과**, 라이브(GitHub Pages)에서 **51항목 전부 통과**. 캔버스 픽셀 계수(`getImageData`, dpr 보정, hue 분류)로 세 상태의 색·표시를 확인했고(7칸=호박색 천장선과 `!`, 매치포인트=빨강과 `!!`, 8칸=분홍 마감선·호박색 0, 다른 열 오염 0), 같은 영역을 120~140ms 간격으로 반복 샘플해 **경고·매치포인트는 펄스(변동 25+)**, **꽉 찬 열과 모션 줄이기는 정지(변동 12 이하)**임을 확인했습니다. 조준은 실선 테두리·사선 빗금 픽셀과 합체 탈출 시 금색 프레임(2100여 픽셀)으로, 8칸 조준은 `preview.blocked`와 열 전체 점선 테두리로 확인했습니다. 키보드·터치 드래그 실제 플레이로 위험 열·매치포인트가 나타나고 꽉 찬 열 2개에서 게임오버(콘솔·페이지 에러 0, 실패·4xx 요청 0, 가로 스크롤 0), 새 `localStorage` 키 0. 자세한 항목은 `scheduled-actions/🎮-매일-웹게임-자동-개선/notes.md`에 있습니다.

## [1.6.9] — 2026-12-08

### Added
- **기록 시트 점수 분포 히스토그램** — 끝낸 모든 판을 다섯 구간(`~999` · `1k~` · `3k~` · `5k~` · `8k+`)으로 나눠 구간별 누적 판수를 막대로 보여 줍니다. 시트 머리에 `누적 N판`, 막대 위에 그 구간 판수, 아래에 구간 라벨이 붙고, 막대 높이는 가장 많은 구간 대비 비율입니다. `3k~`는 일일 목표 진입 구간, `5k~`는 최고 목표 달성 구간입니다.
- **`orbitmerge.stats.bins`** — `[0, 0, 0, 0, 0]` 다섯 칸 배열을 같은 기록 키 안에 추가했습니다. 게임오버 때 `recordRecentScore()`가 해당 구간을 +1하고 저장하며, `recent`(최근 7판)가 창으로 미끄러져도 이 누적은 그대로 쌓입니다.

### Technical
- **구버전 기록 호환** — `bins`가 없거나, 배열이 아니거나, 길이가 5가 아니거나, 음수·문자·`NaN`이 섞여 있어도 `distBins()`가 다섯 개 0으로 정규화합니다. 새 최상위 `localStorage` 키·새 파일·새 의존성은 없습니다.
- **레이아웃** — 330px 시트 안에서 5칸 `grid`와 24px 트랙(높이 820px 이하 창에서는 16px)으로 잡고, 시트 안 여백과 최근 7판 차트 높이(58→46px)도 함께 줄여 390×844에서 패널 651/663px로 스크롤 없이 들어갑니다(1280×800은 634/636px). 가로 스크롤은 두 화면 모두 0입니다. 색만으로 구간을 구분하지 않아(판수·라벨 병기) 색약 대비 모드에서도 읽히고, 대비 모드에서는 막대 테두리·라벨 대비를 더했습니다.
- **문서·버전** — 가이드 04절에 히스토그램 5구간 설명 1단락, `README`(기능 절·저장 키 표), 버전·캐시 쿼리를 `v1.6.9`로 동기화했습니다(포털 pill·`portal.css?v=1.6.9`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.9`, 세 스크립트/스타일 헤더, `orbitSnapshot().version` 1.6.9, guide pill·본문·푸터).
- 검증(**로컬 89항목·라이브 43항목 전부 통과**, headless Chromium, 390×844 터치·1280×800·844×390) — 기록 없음, 시드 분포 `[2,5,3,1,1]`의 5칸 렌더와 막대 높이(40/100/60/20/20%), `bins` 없는 구버전 기록, 비정상 `bins` 3종, 기록 초기화 뒤 한 판 카운트, 실제 키보드 플레이로 게임오버 1판이 `bins`에 한 번만 기록, 시트 오버플로·가로 스크롤 0, 콘솔·페이지 에러 0.

## [1.6.8] — 2026-12-08

### Added
- **`robots.txt`** — `User-agent: *` / `Allow: /`로 전체를 열고 `Sitemap: https://woong0327-debug.github.io/web-arcade/sitemap.xml`을 알립니다.
- **`sitemap.xml`** — 포털(`/`), Orbit Merge(`/apps/01-orbit-merge/`), 가이드(`/apps/01-orbit-merge/guide.html`) 세 URL을 `lastmod 2026-12-08`, `changefreq`(weekly·weekly·monthly), `priority`(1.0·0.9·0.8)와 함께 `urlset`으로 등록했습니다.
- **`<link rel="canonical">`** — 포털·게임·가이드 세 페이지 모두 자기 주소를 절대 URL로 가리킵니다(`https://woong0327-debug.github.io/web-arcade/`, `.../apps/01-orbit-merge/`, `.../apps/01-orbit-merge/guide.html`).
- **가이드 JSON-LD** — `guide.html` `<head>`에 `application/ld+json` 블록 하나로 `@graph`를 넣었습니다. `VideoGame`(이름·URL·설명, `applicationCategory` `GameApplication`, `genre` `Puzzle`, `gamePlatform` `Web browser`, `inLanguage` `ko`, `isAccessibleForFree` `true`, `publisher` Web Arcade)과 `FAQPage`(본문 05절의 FAQ 7문항과 같은 질문·답변)입니다.

### Changed
- **가이드 FAQ는 7문항입니다** — JSON-LD를 만들면서 확인해 보니 기존 문서(README·CHANGELOG)의 “FAQ 6문항” 표기는 v1.6.0 당시 개수이고, 지금 화면에는 “6등급보다 위가 있나요?”를 포함해 7문항이 있습니다. README의 현재 설명을 7문항으로 고쳤습니다(과거 CHANGELOG 항목은 그대로 둠).

### Technical
- **도메인 이전 대비** — canonical·`og:url`·`og:image`·`robots.txt`의 Sitemap·`sitemap.xml`의 `loc`이 모두 `https://woong0327-debug.github.io/web-arcade/...` 한 접두사라, 개인 도메인으로 옮길 때 이 문자열만 일괄 치환하면 됩니다. 내부 링크·에셋·매니페스트는 계속 상대 경로(`./`, `../../`)입니다.
- **버전·캐시 쿼리를 `v1.6.8`로 동기화**했습니다(포털 pill·`portal.css?v=1.6.8`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.8`, `game.js`/`style.css`/`audio.js` 헤더, `orbitSnapshot().version` 1.6.8, guide pill·본문·푸터, README·CHANGELOG).
- 새 런타임 코드·새 `localStorage` 키는 없습니다. 가이드 페이지는 여전히 아무것도 저장하지 않습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·1280×800) **116항목 전부 통과** — 세 페이지 콘솔 에러 0·페이지 에러 0·실패 요청 0·4xx/5xx 0, 가로 스크롤 0, canonical href 일치, `robots.txt` 200과 세 줄, `sitemap.xml` `xml.etree.ElementTree` 파싱·3 URL·`lastmod`/`changefreq`/`priority`·각 `loc` 200, JSON-LD `JSON.parse`와 `VideoGame`/`FAQPage` 노드, FAQ 7문항 질문·답변이 화면 본문과 공백 정규화 후 완전 일치, 게임 6드롭 정상 진행·스냅샷 `1.6.8`.

## [1.6.7] — 2026-12-08

### Added
- **포털 연속일 칩** — Orbit Merge 카드에 연속 클리어 일수를 따로 표시합니다. **오늘 아직 클리어 전이어도** 어제까지 이어진 기록이 `3일 연속 중`으로 남아, 게임에 들어가기 전에 지키고 있는 연속을 바로 볼 수 있습니다. 오늘 클리어하면 `3일 연속`으로 바뀌고, `✓ 오늘 클리어` 칩에서는 연속 문구를 빼 중복되지 않습니다. 연속이 끊긴 기록은 표시하지 않습니다.
- **포털 누적 판수 칩** — `orbitmerge.stats.games`가 1 이상이면 `총 N판`을 보여 주고, 한 판도 없으면 숨깁니다. 새 저장 키 없이 게임이 이미 쓰던 기록을 그대로 읽습니다.

### Changed
- **일일 결과 문구** — 목표에 미달했을 때 `목표 5,000 · 320점 부족` → **`목표까지 320점 부족 · 오늘 목표 5,000`**으로 바꿔, 남은 점수를 앞세워 다음 판의 목표를 바로 읽게 했습니다.
- 가이드 04절에 포털 카드의 연속일·이번 주「N/7」·누적 판수와 미달 결과 문구를 적었습니다.

### Technical
- 칩이 다섯 개가 되면서 390px 모바일에서 줄이 넘칠 수 있어, 숨김 칩이 `.state { display: inline-flex }`에 밀리지 않도록 `.state[hidden] { display: none; }`을 명시했습니다.
- 연속일 칩은 보라색, 오늘 클리어·주간 7/7은 금색이라 상태가 색으로도 구분됩니다.
- 버전·캐시 쿼리를 `v1.6.7`로 동기화했습니다(포털 pill·`portal.css?v=1.6.7`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.7`, `orbitSnapshot().version` 1.6.7, guide pill·본문·푸터, README·CHANGELOG).
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·1280×800) — 포털 배지 5가지 상태(기록 없음·어제까지 3일 연속·오늘 클리어·주간 7/7·끊긴 연속), 두 화면 모두 가로 스크롤 0·칩 두 줄 정돈, 일일 미달/클리어 결과 문구와 저장값, 콘솔·페이지 에러 0. 새 `localStorage` 키·새 파일 없음.

## [1.6.6] — 2026-12-08

### Changed
- **FEVER 게이지 요구량** — `FEVER_PER_MERGE`를 `0.13` → **`0.10`**으로 낮췄습니다. 게이지가 가득 차는 데 필요한 연쇄 단위가 약 8 → **10**이 되어, 대충 떨어뜨려도 초반 연쇄 한두 번에 FEVER가 켜져 점수가 튀던 경우가 줄어듭니다. 연쇄 3단계를 세 번(90%) 하고 1단계를 한 번 더 하면 정확히 가득 찹니다.
- **일일 챌린지 목표 무변** — `DAILY_TARGETS = [3000, 3400, 3800, 4200, 4600, 5000]`을 그대로 두었습니다. 튜닝 뒤에도 5,000은 무작위 2.5% · 잘 두면 47~49%(3판 안에 86~87%), 3,000은 무작위 8.2% · 잘 두면 73~78%라 "대충 두면 거의 못 깨고 제대로 두면 1~3판"이 유지됩니다.
- 가이드 ⑤ FEVER 절의 수치를 실제 동작에 맞춰 고쳤습니다(연쇄 1단계당 **10%**, 3연쇄 한 번 = 게이지 30%, 3연쇄 세 번 + 1연쇄 = 가득). 버전·캐시 쿼리를 `v1.6.6`으로 동기화했습니다(포털 pill·`portal.css?v=1.6.6`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.6`, `orbitSnapshot().version` 1.6.6, guide pill·문서 표기, README·CHANGELOG).

### Technical
- **실측**(같은 시드, 실제 엔진, 두 값으로 동일 표본) — 무작위 400판: 중앙값 1,477 → 1,440, 평균 1,808 → 1,745, 표준편차 1,552 → 1,452, p90 2,873 → 2,857, p95 3,671 → 3,722, 4,000점 이상 4.2% → 4.0%, **FEVER 드롭 비중 28.7% → 24.0%**(판당 FEVER 평균 2.33 → 1.94회), 상위 10% 평균 점수 4,973 → 4,745(-4.6%). 합체 자리만 보는 200판: 중앙값 5,292 → 4,066 · FEVER 5.10 → 4.37회/판 · 드롭 비중 38.7% → 33.6%. 연쇄·보류까지 보는 200판: 중앙값 5,861 → 4,841 · FEVER 5.27 → 4.56회/판 · 드롭 비중 39.0% → 33.9%.
- **해석** — 같은 시드 쌍대 비교에서 무작위 −2.6%(중앙값, 95% CI −4.3~−1.8%), 합체만 −3.3%, 연쇄·보류 −5.6%였습니다. 0.13 대비 **우연한 FEVER 가동 시간은 뚜렷이 줄었지만(4.7%p) 극단 꼬리는 그대로**입니다: 4,000점을 넘은 무작위 판도 여전히 판 길이 중앙값 61수이고, p99·최고점은 표본에 따라 흔들립니다. v1.6.5와 같은 결론(꼬리의 뿌리는 판 길이)입니다. 후보 `0.09`(약 12단위)도 재봤지만 실력 플레이 중앙값을 −9.7%까지 깎으면서 무작위 중앙값은 −5.8%로, 얻는 것에 비해 목표 밴드를 더 좁히므로 0.10을 택했습니다.
- **보조 확인** — 한 수 간격 0.7초(빠른 플레이)로 같은 두 값을 재면 FEVER 드롭 비중이 무작위 37.5% → 31.9%로 같은 방향으로 줄고, 실력 플레이의 5,000 통과율은 56%로 같았습니다(합체 자리만 49% → 46%). 목표 밴드가 플레이 속도에 기대지 않음을 확인했습니다.
- **버전** — `game.js` 헤더·`FEVER_PER_MERGE` 주석, `style.css`·`audio.js` 헤더, `orbitSnapshot().version`, 게임 `index.html` 푸터·세 자산 쿼리, 포털 pill·`portal.css`, 가이드 pill·본문·푸터. 새 `localStorage` 키·새 파일 없음.

## [1.6.5] — 2026-12-07

### Changed
- **초반 고등급 확률 절반** — `CURVE` 첫 앵커(점수 0)를 `[0.62, 0.30, 0.08, 0.00]` → **`[0.64, 0.32, 0.04, 0.00]`**로 바꿨습니다. 판 초반의 3등급 확률을 8% → 4%로 낮추고, 뺀 0.04는 1·2등급에 2:1 비율로 돌려 앵커 합을 1.00으로 유지했습니다. 처음 계획대로 3번째 값만 0.04로 적으면 합이 0.96이 되어 `rollLevel`의 마지막 갈래가 그 4%를 **4등급**으로 내보내므로(즉 3등급을 줄이려다 4등급을 새로 만드는 셈) 재분배했습니다.
- **구제 보정 완화** — 천장 한 칸 앞에서 1·2등급 쪽으로 확률을 미는 `RESCUE_MIX`를 `0.35` → **`0.25`**로 낮췄습니다. 구제 장치는 유지하되, 한 번의 구제가 판을 크게 되돌려 주던 폭을 줄였습니다.
- **일일 챌린지 목표 유지** — `DAILY_TARGETS = [3000, 3400, 3800, 4200, 4600, 5000]`을 그대로 두었습니다. 튜닝 뒤 가장 낮은 3,000은 무작위 11.0% · 잘 두면 83.0%, 가장 높은 5,000은 무작위 2.3% · 잘 두면 51.7~54.7%(3판 안에 91%)로 "대충 두면 거의 못 깨고 제대로 두면 1~3판"이 유지됩니다.

### Technical
- **실측 비교**(같은 시드, 실제 엔진, 조정 전/후 동일 표본) — 무작위 600판: 중앙값 1,458 → 1,464, 평균 1,841 → 1,832, 표준편차 1,603 → 1,600, p90 3,145 → 3,078, **p95 4,002 → 3,714**, p99 10,212 → 9,939, 최고점 15,613 → 17,636, 4,000점 이상 5.0% → 4.2%, 5,000점 이상 3.3% → 2.3%. 합체만 보는 플레이 300판: 중앙값 5,990 → 5,478 · 평균 7,556 → 7,287. 연쇄·보류까지 보는 플레이 300판: 중앙값 6,092 → 6,016 · 평균 8,083 → 8,380 · 5,000점 이상 56.7% → 54.7%.
- **해석** — 극단 꼬리는 줄지 않았습니다. 무작위로 두고도 4,000점을 넘은 판은 **전부 6등급까지 갔고 판 길이 중앙값이 64수**(4,000 미만은 45수), 8,000점 이상은 66~86수였습니다. 고득점은 초반의 고등급 한 번이 아니라 오래 살아남아 6등급을 만드는 운에서 나옵니다. 이번 두 값은 중상위(p95·4,000점 이상)만 조금 깎았습니다.
- 2×2 조건(초반 3등급 0.08/0.04 × 구제 0.35/0.25)을 200판씩 나눠 재보면 어느 축도 단독으로 유의한 변화를 만들지 못했습니다 — 무작위 p95가 기준 4,809에서 초반 축만 바꾼 쪽 4,002, 구제만 바꾼 쪽 5,034, 둘 다 4,382로 방향이 잡음 범위에서 뒤집혔습니다. 표본을 600판으로 키운 최종 비교에서야 p95 4,002 → 3,714가 나왔습니다.
- 버전·캐시 쿼리를 `v1.6.5`로 동기화했습니다(포털 pill·`portal.css?v=1.6.5`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.5`, `orbitSnapshot().version` 1.6.5, guide pill·문서 표기, README·CHANGELOG). 새 `localStorage` 키·새 파일은 없습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·1280×800) **109항목 전부 통과** — 콘솔·페이지 에러 0, 실패 요청 0, 4xx/5xx 0, 초반 분포 실측(1등급 64.05% · 2등급 31.94% · 3등급 4.00% · 4등급 0.00%, 20,000회), 구제 혼합 0.25 확인, 일일 시드 결정성, 실제 낙하·합체·BGM(124 BPM)·바닥 상승·목표 달성·2열 게임오버·포털 배지.

## [1.6.4] — 2026-12-07

### Changed
- **일일 챌린지 목표 재조정** — `DAILY_TARGETS`를 `[2600, 2800, 3000, 3200, 3400, 3600]` → **`[3000, 3400, 3800, 4200, 4600, 5000]`**으로 바꿨습니다. 2,600~3,600은 v1.0.2(다섯 열이 모두 차야 종료) 때 정한 값이라 v1.6.1(꽉 찬 열 2개 게임오버)·v1.6.2(바닥 8~10수 상승) 규칙의 점수 분포와 맞지 않았습니다.
- **실측** — v1.6.3 엔진을 그대로 헤드리스 Chromium에서 돌려(로컬 `python3 -m http.server`, `page.route`로 시드 PRNG·입력 루프만 주입) 시드 100개 × 3가지 플레이 스타일로 한 판씩 측정했습니다. 실제 `drop()`·`land()`·`resolveDrop()`·`riseFloor()`·`gameOver()`가 그대로 돌고, 낙하 시간은 0(모션 줄이기)으로 두었으며 사람 한 수 간격 1.1초로 시간을 전진시켜 FEVER 7초 지속을 재현했습니다.
  - 무작위(5열 중 아무 곳) : 중앙값 **1,497** · 평균 2,173 · p25 958 · p90 3,461 · 최대 15,613 · 판 길이 중앙값 45수(30~83).
  - 합체·연쇄만 보는 플레이 : 중앙값 **6,044** · 평균 8,184 · p25 3,429 · p90 16,390 · 판 길이 중앙값 75수(59~154).
  - 연쇄·동시합체·보류까지 보는 플레이 : 중앙값 **6,620** · 평균 9,180 · p25 3,289 · p90 17,187 · 판 길이 중앙값 74수(58~162).
  - 700~1,800ms/수 구간에서도 순서는 같았습니다(무작위 중앙값 1,258~1,666, 잘 두는 플레이 3,755~8,566).
- **새 목표의 목표 성질** — 가장 낮은 3,000은 무작위 플레이가 **16%**만 넘고 제대로 둔 플레이는 83%, 가장 높은 5,000은 무작위 **6%**·제대로 둔 플레이 61%(3판 안에 94%)입니다. 400점 간격 여섯 단계를 그대로 두어 날짜별 난이도 차이를 유지했습니다.
- 가이드 `04`의 목표 문구를 새 여섯 값으로 바꾸고, 왜 이 값인지(대충 두면 거의 못 닿고 제대로 두면 한두 판) 한 줄을 더했습니다. 포털 `index.html`의 `TARGETS` 배열(카드의 `오늘 미완료 · 목표 N`)도 같은 값으로 맞췄습니다.

### Technical
- 버전·캐시 쿼리를 `v1.6.4`로 동기화했습니다(포털 pill·`portal.css?v=1.6.4`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.4`, `orbitSnapshot().version` 1.6.4, guide pill·문서 표기). 새 `localStorage` 키는 없습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·1280×800) — 아래 v1.6.4 보고 참고.

## [1.6.3] — 2026-12-07

### Added
- **8비트 아케이드 BGM** — 게임 내내 흐르는 오리지널 칩튠 루프를 `audio.js`에 추가했습니다. 외부 음원 파일·샘플·네트워크 요청 0으로 Web Audio API가 그 자리에서 합성합니다. `square` 리드 멜로디(A 단조 · F · G) + `triangle` 통통 튀는 베이스(근음·5도·옥타브) + 아주 옅은 하이패스 노이즈 칩 펄스로 이루어진 **32스텝(4마디)** 루프를 **A·B 두 변주**로 번갈아 반복합니다.
- **BGM 전용 서브 게인** `bgmGain`(master 0.30 아래 **0.16**) — 효과음은 master에 직접 붙어 있어 탭·낙하·착지·합체·연쇄·폭발 소리가 항상 음악 위로 올라옵니다. 개별 노트는 8ms 어택·짧은 플럭 엔벨로프로 작게 유지합니다.
- **FEVER 연동** `Sfx.setBgmFever(true/false)` — FEVER 동안 템포가 **124 → 138 BPM**으로 빨라지고 현재 마디 근음 기준 **옥타브 아르페지오**가 더해지며, FEVER가 끝나면 원래 템포로 돌아옵니다. 다음 스케줄 스텝부터 적용되어 재생 중인 음을 끊지 않습니다.
- **BGM API** — `Sfx.startBgm()` · `Sfx.stopBgm()` · `Sfx.isBgmEnabled()` · `Sfx.setBgmEnabled(v)` · `Sfx.isBgmPlaying()` · `Sfx.setBgmFever(v)` · `Sfx.bgmState()`. 룩어헤드 스케줄러(`setInterval` 25ms, 0.18초 선예약)로 오디오 시계에 노트를 미리 걸어 타이머가 밀려도 루프가 끊기지 않습니다.
- **배경음악 개별 토글** — 기록·설정 시트 `사운드` 영역에 `배경음악 (8비트 BGM)` 스위치(`#optBgm`). 효과음은 켜 둔 채 음악만 끄고 켤 수 있고, 설정은 `localStorage` `orbitmerge.bgm`(`'1'`/`'0'`, 기본 ON)에 저장됩니다.
- `orbitSnapshot()`에 `bgmEnabled`·`bgmPlaying`·`bgmFever`·`bgmBpm`을 추가했습니다.

### Changed
- **생명주기** — `startGame()`에서 `Sfx.startBgm()`, `gameOver()`에서 즉시 `Sfx.stopBgm()`(게임오버 징글은 음악 없이), FEVER 진입/종료에서 `Sfx.setBgmFever()`, `visibilitychange`·`pagehide`에서 정지하고 다시 보일 때 `S.mode === 'playing'`이면 재개합니다.
- **자동재생 정책** — 음소거 상태가 아니면 첫 사용자 제스처(`Sfx.unlock()`) 이후에만 스케줄러가 가동됩니다. 잠김 상태에서 요청되면 `unlock()` 시점에 시작합니다.
- **전체 음소거(M·소리 버튼)** — `Sfx.setEnabled(false)`가 BGM도 즉시 멈추고(0.04초 페이드), 해제하면 플레이 중일 때 이어집니다. 음악만 끄려면 시트의 토글을 씁니다.
- 가이드 `04`에 `사운드` 절(토글·자동 정지·FEVER 템포·저장 키)과 `M` 키 설명(전체 음소거)을 추가하고, 포털 Orbit Merge 태그에 `8비트 BGM`을 넣었습니다. README에 `8비트 아케이드 BGM (v1.6.3)` 절과 `orbitmerge.bgm` 저장 키를 추가했습니다.

### Technical
- 버전·캐시 쿼리를 `v1.6.3`으로 동기화했습니다(포털 pill·`portal.css?v=1.6.3`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.3`, `orbitSnapshot().version` 1.6.3, guide pill·문서 표기). 새 `localStorage` 키는 `orbitmerge.bgm` 하나입니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·320×568·844×390 가로·1280×800) **84항목 전부 통과**: 재생 전 `AudioContext` 0개(제스처 전 무음), 시작 시 `bgmPlaying: true`·BPM 124, 실제 그래프 출력 RMS 0.0108·피크 0.0415, `bgmGain` 0.16·master 0.30 확인, 스텝 전진, `setBgmFever(true)` → BPM 138·1,046Hz 이상 아르페지오, 게임 내 FEVER 진입/7초 만료 복귀, 병합 효과음이 음악 위에서도 발생, `M` 음소거 시 무음(RMS 0)·해제 시 재개, BGM 토글 OFF 즉시 정지·ON 재개·새로고침 유지, 게임오버 즉시 정지, `visibilitychange`·`pagehide` 정지·복귀 재개, 설정 시트 레이아웃(390×844·844×390·320×568에서 가로 스크롤 0, 토글 도달 가능), 콘솔·페이지 에러 0건, 실패 요청·4xx/5xx 0건.

## [1.6.2] — 2026-12-07

### Added
- **바닥 솟아오름(Rising Floor)** — 일정 수마다 보드 바닥이 한 줄씩 솟아오릅니다. 처음에는 낙하 **10수**마다, 점수가 올라 PHASE가 높아지면 **9수·8수**(최소 8수)마다로 빨라집니다(`RISE_BASE`·`RISE_MIN`, `risePeriod()`).
- 상승은 `land()`에서 착지·동시 합체·연쇄가 모두 끝난 뒤 아직 게임오버가 아닐 때 `S.riseIn`을 1 줄이고, 0이 되면 다섯 열 맨 아래(`index 0`)에 새 코어를 하나씩 `unshift`해 기존 코어를 한 칸씩 위로 밀어 올립니다.
- 아래에서 올라오는 코어는 **바로 위 코어(기존 index 0)와 왼쪽 열의 맨 아래 코어**와 등급이 겹치지 않도록 1~4등급 중에서 고릅니다. 난수는 `rnd()`(`S.rng`)를 써서 **일일 챌린지 시드 결정성이 유지**됩니다(`Math.random()` 미사용).
- 이미 8칸인 열은 더 밀지 않고 그 자리에 머무르며, 상승 후 `fullCols()`를 다시 세어 **2열 이상이면 즉시 `gameOver()`** 합니다. 7칸 열은 상승 한 번에 꽉 찬 열이 됩니다.
- 화면 위 도감 바 왼쪽에 **`상승 N수`** 카운터를 그립니다(평소 은은한 슬레이트, 2수 이하 주황, 마지막 1수 붉은 펄스). 마지막 1수에는 보드 바닥에 붉은 점선·글로우·위쪽 화살표로 다음 줄 자리를 예고합니다.
- 실제 상승 순간 바닥을 훑는 붉은 선(`drawRiseSweep`), 보드 흔들림, `RISE! +1줄` 플로팅, 짧은 상승음 `Sfx.rise()`를 추가했습니다. `calm()`(모션 줄이기)에서는 흔들림·플래시·흐름 없이 정적인 예고선만 남습니다.
- `updateBoardLabel()` 스크린리더 요약에 `바닥 상승까지 N수`를 넣고, `orbitSnapshot()`에 `riseIn`·`risePeriod`를 추가했습니다.

### Changed
- 시작 화면 규칙에 `바닥이 몇 수마다 한 줄씩 솟아오름` 한 줄을 더했습니다(320×568에서도 여덟 줄과 두 버튼이 스크롤 없이 들어가도록 확인).
- 가이드 `01 소개`에 바닥 상승 설명, `03 고득점`에 ⑦ 바닥 상승 타이밍 절, `04 접근성` 보드 요약 문구, `FAQ`(바닥이 왜 올라오나요)를 추가하고 버전 표기를 `v1.6.2`로 올렸습니다.
- 포털 카드 설명에 `일정 수마다 한 줄씩 솟는 바닥`을, 태그에 `바닥 상승`을 더했습니다.

### Technical
- 버전·캐시 쿼리를 `v1.6.2`로 동기화했습니다(포털 pill·`portal.css?v=1.6.2`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.2`, `orbitSnapshot().version` 1.6.2). 새 `localStorage` 키는 없습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·1280×800·320×568): 낙하마다 `riseIn` 감소, 1수 예고선 표시, 0 도달 시 5열 1칸 상승·기존 코어 위로 이동·새 코어 인접 비겹침, `RISE! +1줄` 표시, 상승으로 2열 8칸 도달 시 즉시 게임오버, 일일 챌린지 시드 재현, 콘솔·페이지 에러 0건, 실패 요청 0건, 가로 스크롤 0을 확인했습니다.

## [1.6.1] — 2026-12-07

### Changed
- **게임오버 조건 — 꽉 찬 열 두 개** — 판이 끝나지 않던 문제를 고쳤습니다. 이제 5개 열 중 **2개 열이 맨 위(8칸)까지 차면** 그 판이 끝납니다(`MAX_FULL_COLS = 2`). 8칸까지 쌓인 열의 수를 낙하·연쇄 처리가 끝난 뒤 세므로, 8칸이 된 열이 같은 낙하의 합체로 7칸 이하로 줄면 게임오버가 나지 않고, 한 열이 꽉 차도 나머지 열로 계속 플레이할 수 있습니다.
- **꽉 찬 열 배지** — 한 열이 꽉 차면 보드 위 도감 바 옆에 `꽉 찬 열 1/2` 작은 배지가 떠 남은 여유(한 열)를 알려 줍니다. 0열일 때는 그리지 않고, 처음 꽉 찼을 때는 보드 중앙에 같은 문구가 알약으로 잠깐 뜨며 경고음이 울립니다.
- **스크린리더 보드 요약** — `꽉 찬 열`이 있을 때 `꽉 찬 열 1/2`를 함께 읽습니다.
- **시작 화면 규칙** — `5개 열 중 2개 열이 맨 위까지 차면 게임 종료` 한 줄을 더했습니다. 규칙 목록의 불릿을 행잉 인던트로 바꿔 좀은 화면에서 굵은 글자 사이가 끊기지 않게 했고, 높이 600px 이하(320×568)에서 일곱 줄과 `시작하기`·`오늘의 챌린지`가 스크롤 없이 들어가도록 여백을 조정했습니다.

### Docs
- `guide.html` 01 소개·조작법의 게임 종료 조건, 03 고득점의 천장 DANGER 대처, FAQ(한 열이 꽉 찼을 때), 접근성(보드 요약) 문구를 새 규칙으로 고쳤습니다.
- README 규칙·꽉 찬 열 게임오버 절, 버전 표기를 동기화했습니다.

### Technical
- 버전·캐시 쿼리를 `v1.6.1`로 동기화했습니다(포털 pill·`portal.css?v=1.6.1`, 게임 footer·`style.css`/`audio.js`/`game.js?v=1.6.1`, `orbitSnapshot().version` 1.6.1). 새 `localStorage` 키는 없습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치·1280×800): 한 열이 8칸일 때 계속 진행되고 `꽉 찬 열 1/2`가 표시되는지, 두 번째 열이 8칸이 되는 순간 `gameOver()`가 뜨는지, 8칸 열이 합체로 줄면 게임오버가 나지 않는지, 기존 기능(터치 조준·드롭, 숫자 키 `1`~`5`, 보류, 기록 시트, 일일 챌린지, 가이드 링크) 회귀와 콘솔·페이지 에러 0건·가로 스크롤 0을 확인했습니다.

## [1.6.0] — 2026-12-07

### Added
- **가이드·공략 페이지** — `apps/01-orbit-merge/guide.html`을 새로 만들었습니다. 게임 소개와 터치·키보드 조작법(드래그 조준·손 떼어 낙하·두 번째 탭 슬램), 코어 1~6등급의 문양·색·기본 점수 표, 6+6 코어 폭발, 동시 합체(DOUBLE +50% / TRIPLE ×2) 도식과 연쇄 예상 배지, 코어 보류 3회·두 수 미리보기·FEVER 게이지·천장 DANGER 대처, 일일 챌린지(시드·목표 2,600~3,600점)·기록·접근성, FAQ 6문항, 점수 공식 요약을 한 페이지에 담았습니다. 390×844와 1280×800에서 가로 스크롤이 없고, GA4(`G-5F50D54827`)·파비콘·OG/Twitter Card(`og:type` `article`, `og:url`은 이 페이지 주소)를 넣었습니다. 외부 이미지·폰트·라이브러리 0, 이 페이지 자체는 `localStorage`를 쓰지 않습니다.
- **키보드 `1`~`5`** — 숫자 키로 1~5번째 열에 바로 조준할 수 있습니다.

### Changed
- **포털 Orbit Merge 카드 구조** — 카드를 `<a>` 하나로 감싼 구조에서, 게임으로 가는 링크(`a.card-main`)와 그 아래 `가이드·공략` 바(`.card-aux` → `a.card-guide`)를 형제로 둔 구조로 바꿨습니다. `<a>` 안에 `<a>`를 넣지 않는 유효한 마크업을 지키면서, 카드 본문을 누르면 게임이, 오른쪽 아래 가이드 바를 누르면 가이드가 열립니다. 카드의 호버·그림자·등장 상태 배지는 그대로입니다.
- **게임 푸터** — `가이드·공략` 링크를 추가해 플레이 중에도 규칙을 바로 찾아볼 수 있습니다. 390×844에서 트레이·보드와 겹치지 않고 한 줄로 들어갑니다.

### Technical
- 버전·캐시 쿼리를 `v1.6.0`으로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG). 게임 규칙·난이도·점수·저장 키는 그대로입니다(새 `localStorage` 키 없음).
- 검증(headless Chromium, 로컬 `python3 -m http.server`): 390×844 모바일과 1280×800 데스크톱에서 포털·게임·가이드 세 페이지의 콘솔·페이지 에러 0건, 실패 요청 0건, 4xx/5xx 0건, 가로 스크롤 0건. 포털 카드 → 가이드 → 포털, 게임 푸터 → 가이드 → 게임 왕복 이동, 숫자 키 조준, 실제 낙하·합체, 코어 보류, 기록 시트 열기·닫기까지 126개 항목 통과.

## [1.5.9] — 2026-12-07

### Added
- **코어 등급별 고유 기하학 문양** — `drawCore()`가 숫자·색상에 더해 등급마다 다른 문양을 코어 안쪽(숫자 뒤)에 그립니다. 1 원 · 2 이중 원 · 3 삼각형 · 4 다이아몬드 · 5 오각형 · 6 육각형. 일반 모드는 `rgba(255,255,255,0.22)`의 가는 선으로 기존 네온 미감을 그대로 두고, `색약 대비 강화`에서는 알파 `0.55`와 더 굵은 선으로 바꿔 색 없이도 등급이 즉시 구분됩니다(기존 하단 점 개수도 그대로 유지).
- **스크린리더용 보드 상태 요약** — 보드 캔버스(`role="img"`)의 `aria-label`에 조준 열·내리는 코어 등급·가장 높은 열 높이를, 게임오버에는 점수·최고 점수를 덧붙입니다. 조준 칸·코어·높이·점수·모드가 실제로 바뀔 때만 문구를 다시 쓰며(라이브 리전·과한 DOM 조작 없음), 화면에는 아무 변화가 없습니다.

### Changed
- **대비 모드 착지 가이드 강화** — `색약 대비 강화` ON에서 `drawAim()`의 조준 열 세로 빔(끝 알파 `0.10`→`0.24`)과 점선 가이드(알파 `0.24`→`0.62`, 두께 `1.1`→`1.9`), 착지 칸 틴트·테두리(테두리 두께 `2.2`, 합체 자리는 금빛 `0.95`), 회전 착지 링(두께 `2.4`, 알파 `0.72+`), 고스트 코어(불투명도 `0.24`/`0.34`→`0.46`/`0.56`)를 함께 올려 밝은 야외·어두운 화면에서도 착지 위치가 또렷합니다. 일반 모드의 수치는 그대로입니다.

### Technical
- 버전·캐시 쿼리를 `v1.5.9`로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG). 게임 규칙·난이도·점수·저장 키는 그대로입니다(새 `localStorage` 키 없음).
- 검증(headless Chromium, 로컬 `python3 -m http.server`): 390×844 터치·1280×800 데스크톱 각각 일반 모드와 `색약 대비 강화` ON에서 드롭·합체·게임오버까지 플레이하며 콘솔·페이지 에러 0건, 실패 요청 0건, 스크린샷으로 문양·착지 가이드 확인.

## [1.5.8] — 2026-12-07

### Fixed
- **안드로이드에서 게임 효과가 거의 보이지 않던 문제**
  - 원인: 안드로이드(삼성 One UI의 "애니메이션 제거", 절전 모드, 접근성 기본값 등)는 사용자가 고르지 않았어도 `prefers-reduced-motion: reduce`를 켜 두는 경우가 많습니다. v1.5.7까지 `calm()`이 `A11Y.motion || SYS_REDUCE`여서, 이 값이 켜져 있으면 낙하 시간이 `dur = 0`이 되어 코어가 **즉시 순간 이동**하고, 유성 꼬리·낙하 스파크·착지/합체 파티클·충격파 링·스쿼시·화면 흔들림·플래시가 한꺼번에 꺼졌습니다. 게임 안 `모션 줄이기` 토글까지 `disabled`로 잠겨 손쓸 수 없었습니다.
  - `calm()`을 `A11Y.motion`만 보도록 바꿔 **OS 설정과 무관하게** 핵심 효과가 항상 동작하게 했습니다. 낙하(`400~720ms`), 꼬리, 스파크, 착지/합체 파티클, 충격파 링, 스쿼시, 흔들림, 플래시가 모두 살아납니다.
  - `optMotion`의 `disabled` 잠금을 없애 이제 언제든 직접 켜고 끌 수 있고, 설정 문구는 `화면 흔들림과 폭발 효과를 줄입니다`로 고정했습니다. `prefers-reduced-motion` 감지·리스너와 `SYS_REDUCE` 변수는 제거했습니다.
  - `style.css`의 `@media (prefers-reduced-motion: reduce)` 규칙 세 개(콤보 팝·FEVER 오라·전체 애니메이션/전환 무효화)도 `body.a11y-reduce`(앱 토글) 기준으로 옮겨, OS 설정이 HUD 애니메이션까지 죽이지 않게 했습니다.
- **안드로이드 터치 멀티포인터 오작동** — `activePointerId`를 추적해, 보드를 잡은 손가락 하나만 조준·낙하·취소에 관여합니다. 두 번째 손가락이나 안드로이드가 재사용한 포인터의 늦은 `pointerup`이 `drop()`을 다시 불러 낙하 중인 코어를 `slam()`(효과 스킵)하던 경로를 막았습니다.

### Changed
- **낙하·합체 이펙트 시인성 보강(약 20~30%)** — `drawFall()`의 낙하 빔(`.02/.085/.19` → `.026/.11/.24`), 유성 꼬리(받침·본체·흰 줄기 알파와 줄기 폭 `14%`→`15%`), 잔상 알파, `drawFx()`의 충격파 링 알파(`0.7` → `0.85`)·선 굵기(`×1.1`), 파티클 알파(`0.9k` → `1.05k`, 최대 1)와 반지름(≈`+20%`), 착지/합체 파티클·스파크 크기(`1.5~4.2`, `1.35~3.3`)를 올렸습니다. 밝은 야외·안드로이드 화면에서도 궤적과 폭발이 확실히 읽히면서 과하지 않은 범위입니다.

### Technical
- 버전·캐시 쿼리를 `v1.5.8`로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG). 게임 규칙·난이도·점수·저장 키는 그대로입니다(새 `localStorage` 키 없음).
- GA4(`G-5F50D54827`) 태그와 PWA·OG 메타태그는 건드리지 않았습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`): 390×844 안드로이드 모바일 컨텍스트에 `emulateMedia({ reducedMotion: 'reduce' })`를 켠 상태에서 낙하 중 `S.fall.dur`가 `400` 이상이고 실제로 떨어지는지, 꼬리·스파크·착지 파티클/링이 그려지는지, 토글이 잠기지 않고 켜고 끄면 즉시 반영되는지, 멀티터치·잔여 포인터가 슬램을 유발하지 않는지, 콘솔·페이지 에러 0건인지 확인했습니다.

## [1.5.7] — 2026-12-07

### Added
- **기록 시트｜최근 7판 점수 추이 바 차트 + 최근 평균 점수**
  - `기록` 시트에 `최근 7판 점수 추이` 섹션을 추가했습니다. 최근 일곱 판을 오래된 순으로 막대 그래프로 보여 주고, 각 막대 위에 점수를 늘 표시하며(호버 시 `3판 전 · 2,140점`), 가장 최근 판은 금빛 막대로 강조합니다.
  - 막대 높이는 그 7판 안의 최고 점수 대비 비율(최소 4%)이고, 섹션 머리 오른쪽에 최근 평균 점수를 답니다. 차트는 순수 HTML/CSS(`div` + `%` 높이)로, 차트 라이브러리·canvas·새 파일이 없습니다.
  - 한 판도 끝내지 않은 상태에서는 그래프 대신 안내 문구(`아직 기록이 없습니다. 한 판 끝내면 여기에 쌓입니다.`)만 보입니다.

### Technical
- **저장** — `orbitmerge.stats` 안에 `recent` 배열(최근 최대 7판 점수, 오래된 순 → 최신 순)만 추가했습니다. 새 `localStorage` 최상위 키는 없습니다.
  - `gameOver()`에서 이번 판 점수를 `stats.recent`에 push하고 7개만 남기며(`recordRecentScore()`), 기존 `stats`에 `recent`가 없거나 값이 깨진 구버전 데이터는 `recentList()`가 빈 배열로 정리합니다.
- 버전·캐시 쿼리를 `v1.5.7`으로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG). 게임 로직·난이도·다른 저장 키는 그대로입니다.
- GA4(`G-5F50D54827`) 태그와 PWA·OG 메타태그는 건드리지 않았습니다.
- 390×844(모바일) · 844×390(가로) · 1280×800(데스크톱)에서 시트가 넘치거나 잘리지 않도록 차트 높이(58px, 짧은 가로에서는 46px)와 상단 여백(점수 라벨 자리)을 맞췄습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`): 빈 상태, 3판·7판 누적 상태, 게임오버 후 `stats.recent` 갱신·7개 유지, 구버전 `stats` 마이그레이션, 세 해상도 레이아웃, 콘솔·페이지 에러 0건.

## [1.5.6] — 2026-12-07

### Added
- **SNS 공유 미리보기 (Open Graph / Twitter Card)**
  - 포털(`index.html`)과 게임(`apps/01-orbit-merge/index.html`)에 `og:type`(`website`), `og:site_name`, `og:locale`, `og:title`, `og:description`, `og:url`, `og:image`, 그리고 `twitter:card`(`summary`)·`twitter:title`·`twitter:description`·`twitter:image`를 넣었습니다.
  - 링크를 카카오톡·X·슬랙 등에 붙이면 제목·설명·아이콘이 뜨고, `og:url`은 각 페이지의 실제 GitHub Pages 주소, `og:image`는 기존 PWA 아이콘(`https://woong0327-debug.github.io/web-arcade/assets/icon-512.png`)입니다.
- **결과 공유 문구 확장** — `shareResult()`의 문구에 오늘의 챌린지 상태와 이번 주 진행, 라이브 플레이 링크를 담습니다.
  - 오늘의 챌린지: `✓ 오늘의 챌린지 클리어 · 목표 3,600`(클리어 후 2일 이상이면 `· 3일 연속`), 일일 모드 실패는 `오늘의 챌린지 목표 3,600 · 350점 부족`, 아직이면 `오늘의 챌린지 목표 3,600 · 미완료`.
  - `이번 주 N/7` — 기록 시트·포털과 같은 최근 7일 창.
  - 마지막 줄 `지금 플레이: https://woong0327-debug.github.io/web-arcade/apps/01-orbit-merge/`.

### Technical
- 버전·캐시 쿼리를 `v1.5.6`으로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG). 게임 로직·난이도는 그대로입니다.
- 공유 문구는 기존 `orbitmerge.daily`·`orbitmerge.streak`를 읽어 만들며 **새 `localStorage` 키나 외부 의존성을 추가하지 않았습니다**. `share_result` GA4 이벤트와 `navigator.share` → 클립보드 → 선택 가능한 textarea 폴백 동작은 그대로입니다.
- GA4(`G-5F50D54827`) 태그와 PWA 메타태그는 건드리지 않았습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치 + 1280×800): 두 페이지의 OG·Twitter 메타 값, `og:image` 512 아이콘 200 응답, 일반·일일 모드의 `sharePayload()` 문구와 공유 시트/클립보드 전달, 게임 플레이·콘솔 에러 0건.

## [1.5.5] — 2026-12-07

### Added
- **GA4 접속 통계 (`G-5F50D54827`)**
  - 포털(`index.html`)과 게임(`apps/01-orbit-merge/index.html`)의 `<head>`에 표준 GA4 태그를 넣었습니다. 페이지 조회와 아래 네 이벤트만 집계합니다.
  - `select_app` — 포털 앱 카드 클릭 (`app_id: '01-orbit-merge'`)
  - `game_start` — 한 판 시작 (`app_id`, `mode`: `normal`/`daily`)
  - `game_over` — 한 판 종료 (`app_id`, `mode`, `score`, `best_chain`, `bursts`, 일일 모드면 `daily_clear`)
  - `share_result` — 결과 공유 버튼 (`app_id`, `mode`)
  - 모든 계기는 `try { if (typeof window.gtag === 'function') window.gtag('event', name, params); } catch (_) {}` 래퍼를 거쳐, 광고 차단기·추적 방지 설정으로 `gtag.js`가 막혀도 게임은 아무 오류 없이 동작합니다.

### Changed
- **개인정보 고지 정리** — 실제 동작과 어긋나지 않도록 문구를 맞췄습니다.
  - 포털 footer `데이터 수집 없음` → `개인정보 수집 없음`, 게임 시작 화면 `서버 전송 · 회원가입 · 광고 없음` → `회원가입 · 광고 · 개인정보 없음`.
  - `LEGAL.md` 3절에 GA4 익명 통계(이벤트 항목·전송 값·사용자 ID 없음·IP 미저장·`_ga` 쿠키)를 명시하고, `README.md`·`LEGAL.md`의 "분석 도구·외부 요청 없음" 문구를 사실에 맞게 고쳤습니다.

### Technical
- 버전·캐시 쿼리를 `v1.5.5`로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG). 게임 로직·난이도·저장 키는 그대로입니다(새 `localStorage` 키 없음).
- 개인 식별 정보는 보내지 않습니다: 사용자 ID 없음, 이름·전화·이메일·위치·기기 식별자 없음. 게임 기록은 계속 기기 안에만 저장됩니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치 + 1280×800, 55항목 전부 통과):
  두 페이지 모두 `window.dataLayer`에 `config`(`G-5F50D54827`)가 적재되고 `gtag.js`가 실제 로드(`tid=G-5F50D54827` 수집 요청 수신),
  카드 클릭 `select_app`, `game_start`(`mode: normal`·`daily`), `game_over`(일반 모드 `score`·`best_chain`·`bursts`, 일일 모드 `daily_clear`), `share_result`가 순서대로 적재·전송됨,
  게임 오버까지 실제 플레이(일반 138회·일일 143회 낙하) 후 이벤트 확인, `gtag` 요청을 차단한 컨텍스트에서도 `dataLayer`에 이벤트가 쌓이고 게임·낙하 정상,
  콘솔·페이지 JS 에러 0(차단 시에는 차단된 리소스 안내만), 가로 스크롤 0(390·1280).

## [1.5.4] — 2026-12-07

### Added
- **합체 연결선 (Merge Link)**
  - 합체가 일어나는 칸에 조준하면, 착지 고스트 중심과 합체 대상 코어 중심을 잇는 **금빛 점선 연결선**을 그립니다. 떨어뜨리기 전에 어느 코어와 합쳐지는지가 바로 읽힙니다.
  - 동시 다중 합체(좌·우·아래) 자리에서는 **합체 대상마다 연결선이 하나씩** 그려져 한 번에 몇 개가 합쳐지는지 선의 개수로 보입니다.
  - 일반 모드에서는 점선이 대상 쪽으로 부드럽게 흐르고(`lineDashOffset`) 은은한 금빛 글로우가 붙으며, 두 코어 사이 좁은 틈에는 호흡하는 금빛 노드를 찍어 점선 틈이 걸려도 연결이 보입니다.
  - **모션 줄이기**에서는 점선·글로우가 멈춘 정적 연결선으로 그립니다.
  - 연결선은 `drawCores()`보다 아래 레이어에 그려 **코어 본체와 `×N` 연쇄 배지를 가리지 않고**, 대상 코어의 금빛 헤일로(v1.0.2)는 그대로 위에 남습니다.

### Technical
- 버전·캐시 쿼리를 `v1.5.4`로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG).
- `orbitSnapshot().preview.links`에 연결선 대상(`dir`·`x`·`y` 및 `from`)이, `orbitSnapshot().board`에 보드 기하(`gx`·`gy`·`cell`·`w`·`h`·`dpr`)가 담겨 자동 검증에서 캔버스 픽셀을 정확히 짚을 수 있습니다.
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치 + 1280×800, 33항목 전부 통과):
  합체 조준 시 연결선 틈 지점에 금빛 픽셀(모바일 105~147개, 데스크톱 126개)이 잡히고 합체 없는 조준에서는 0개,
  일반 모드에서 점선이 흐르고(`sig` 변화) 모션 줄이기에서는 380ms 간격 두 번 읽기가 완전히 동일(정적),
  `below`+`left` 동시 합체 조준에서 연결선 2개가 각각 그려지고 낙하 후 `lastMulti.kind='double'`·`neighbours=2`·점수 166→213,
  연쇄 `×2` 배지 조준에서도 연결선 정상, 18회 추가 낙하 정상, 코어 본체 픽셀은 코어 색(99,122,173)으로 금빛에 덮이지 않음,
  콘솔·페이지 에러 0·실패 요청 0·가로 스크롤 0(390·1280).

## [1.5.3] — 2026-12-07

### Added
- **포털 주간 클리어 배지**
  - 포털의 Orbit Merge 카드에 `최고`·`오늘 챌린지`에 더해 **`이번 주 N/7`** 배지를 붙였습니다. 게임 기록 시트와 같은 **최근 7일** 창으로 `orbitmerge.daily`를 세므로 두 화면의 숫자가 어긋나지 않습니다.
  - 7일을 모두 채우면 배지 테두리·숫자가 금빛으로 바뀝니다. 저장소가 비었거나 막혀 있으면 `0/7`로 조용히 표시합니다.
- **02·03 신작 예고 카드 인터랙션**
  - 준비 중 카드를 누르면(클릭·`Enter`·`Space`) 무반응 대신 카드 안에 예정 신작 정보가 펼쳐지고, 화면 아래 토스트가 같은 내용을 한 줄로 알려 줍니다.
    - `02 · 구독료 새는 돈 검거 영수증 · 12/9 공개 예정`
    - `03 · 스카이 스택 · 12/11 공개 예정`
  - 배지(`준비 중`/`대기`)는 날짜 배지로 바뀌고, 카드는 `aria-expanded`·키보드 포커스 링으로 현재 상태를 전달합니다. 토스트는 3.6초 뒤 사라지며 다시 누르면 다시 뜨고, 모션 줄이기에서는 애니메이션 없이 바로 표시됩니다.

### Technical
- 버전·캐시 쿼리를 `v1.5.3`로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`, README·CHANGELOG).
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치 + 1280×800, 59개 항목 전부 통과):
  기록이 없을 때 `0/7`, 최근 7일 중 3일 클리어 시드에서 `3/7`, 7일 시드에서 `7/7`+금빛 테두리(`rgba(255,215,106,.34)`), v1.0.2 단일 객체 형식 `{date, clear}`도 `1/7`로 읽힘,
  `02`·`03` 카드를 탭·`Enter`·`Space`로 열면 카드 안에 이름·`12/9`/`12/11 공개 예정`이 펼쳐지고 배지가 `12/9 공개`·`12/11 공개`로 바뀌며 토스트가 `02 · 구독료 새는 돈 검거 영수증 · 12/9 공개 예정` 형식으로 한 줄 표시(3.6초 뒤 사라짐, Space로 페이지 스크롤 없음),
  게임 진입·시작·16회 낙하 정상, 콘솔·페이지 에러 0·실패 요청 0·가로 스크롤 0(390·1280).

## [1.5.2] — 2026-12-07

### Added
- **연쇄 미리보기 배지**
  - 조준한 칸에 지금 코어를 떨어뜨렸을 때 **연쇄가 2회 이상** 이어지는 자리면, 착지 고스트 코어 옆에 금빛 알약 `×2`·`×3`… 을 그립니다. 숫자는 그 낙하가 실제로 만들 연쇄 횟수입니다.
  - 계산은 보드 사본 위에서 **가상 착지 → 동시 다중 합체 → findPair 연쇄 합체**를 실제 규칙 그대로 시뮬레이션해 구합니다(등급 상승·6 폭발 포함).
  - 조준 칸·현재 코어·낙하 중인 코어·보드가 바뀔 때만 다시 계산해 캐시하므로, 매 프레임 보드 복사가 일어나지 않습니다.
  - 한 번만 합쳐지는 자리는 기존 금빛 고스트·헤일로 그대로여서, 배지는 "연쇄가 이어지는 각"에서만 나타납니다.
  - 알약은 조준 칸 위·옆에 놓고 보드 사각형 안으로 잘라 넣어, 맨 윗줄이나 가장자리 칸에서도 화면 밖으로 나가지 않습니다. 모션 줄이기에서는 깜빡임 없이 고정된 밝기로 보입니다.

### Technical
- `window.orbitSnapshot().preview`에 `{ col, blocked, row, merges, chain, top, burst }`를 추가했고, `chain`(직전 낙하의 실제 연쇄 수)도 노출해 자동 검증이 미리보기와 실제 결과를 한 낙하 단위로 비교할 수 있습니다.
- 버전·캐시 쿼리를 `v1.5.2`로 동기화했습니다(포털 pill·`portal.css`, 게임 footer·`style.css`·`audio.js`·`game.js`, 스냅샷 `version`).
- 검증(headless Chromium, 로컬 `python3 -m http.server`, 390×844 터치 + 1280×800):
  미리보기 값과 실제 낙하 연쇄가 **70회 낙하 전부 일치**(0·1·2·3·5연쇄 포함, 불일치 0), 연쇄 2+ 조준 13회에서 `×2`~`×5` 알약 텍스트가 금빛 알약 위에 그려짐,
  연쇄 0·1 조준에서는 배지 미표시, 낙하 중 미리보기가 낙하 코어를 포함해 착지 줄을 한 칸 위로 계산, HOLD·슬램(120ms 가드)·재시작·합체 회귀 정상, 콘솔·페이지 에러 0·실패 요청 0.

## [1.5.1] — 2026-12-07

### Added
- **홈 화면에 추가 (PWA 설치)**
  - 포털과 Orbit Merge 모두 이제 **웹 앱 매니페스트**를 가집니다. 휴대폰 브라우저 메뉴에서 `홈 화면에 추가`(Chrome은 `앱 설치`)를 누르면 주소창·브라우저 UI 없는 **전체 화면 앱**으로 열리고, 홈 화면에 궤도 아이콘이 생깁니다.
  - 포털 매니페스트: 이름·짧은 이름 `Web Arcade`, 시작 `./`, `display: standalone`, 배경/테마 `#090b16`.
    게임 매니페스트: 이름·짧은 이름 `Orbit Merge`, 시작 `./`, `display: standalone`, 세로 화면 고정, 같은 색과 아이콘.
  - 앱 아이콘은 **직접 그린 SVG 한 장**(`assets/icon.svg` — 어두운 우주 배경 + 교차하는 궤도 고리 + 빛나는 코어)에서 192·512 PNG와 안드로이드 마스크용 PNG를 만들었습니다. 외부 이미지·아이콘팩 없음.
  - 각 페이지 `<head>`에 `manifest`, `theme-color #090b16`, `mobile-web-app-capable`, SVG/PNG `icon`, iOS용 `apple-touch-icon`·`apple-mobile-web-app-*`를 넣었습니다.
  - 포털 footer에 `브라우저 메뉴에서 홈 화면에 추가를 누르면 앱처럼 전체 화면으로 열립니다.`를 두 줄로 나누어 넣어(최대 폭 300px, 가운데 정렬) 작은 폰에서도 화면 끝에 붙지 않고 설치 방법을 바로 알 수 있게 했습니다.

### Changed
- 버전을 `v1.5.1`로 올리고 포털 pill·게임 footer·JS/CSS 헤더·`orbitSnapshot().version`과 캐시 쿼리(`?v=1.5.1`)를 함께 맞췄습니다.
- 테마 색을 `#04060e` → `#090b16`으로 통일했습니다(매니페스트 `background_color`·`theme_color`와 같은 값).

### Technical
- **Service Worker는 넣지 않았습니다.** GitHub Pages의 10분 캐시와 옛 파일이 겹쳐 "개선이 안 보이는" 문제를 만들지 않도록, 설치·전체 화면만 매니페스트로 얻고 파일은 항상 네트워크에서 받습니다(첫 로드 후 외부 요청 0이라 체감 차이 없음).
- 새 `localStorage` 키 없음(기존 6개 그대로). 매니페스트·아이콘도 정적 파일이라 개인정보 수집 0.
- 검증(headless Chromium, 로컬 `python3 -m http.server`): 포털·게임 모두 매니페스트 `application/manifest+json` 200, 아이콘 4종 200(SVG 2.9KB · PNG 23~176KB),
  필수 필드(name/short_name/start_url/display/색/아이콘 경로) 일치, `?v=1.5.1` CSS·JS 실제 로드, 콘솔·페이지 에러 0·실패 요청 0,
  드롭→낙하(720ms)→착지→연쇄 합체(등급 3, 26점) 스모크 확인. 390×844·1280×800 렌더 확인.

## [1.5.0] — 2026-12-07

### Added
- **합체 단계 미니 도감 바**
  - 보드 위 런처 여백에 아주 얇은 `1 → 2 → 3 → 4 → 5 → 6 → ✦` 칩 순서를 항상 띄웁니다. 각 칩은 실제 코어 색 그대로라, 지금 어느 등급까지 만들 수 있고 다음 합체가 어디로 이어지는지 한눈에 보입니다.
  - 이번 판에서 **도달한 등급까지는 발광**하고, 아직 못 만든 등급은 같은 색·숫자로 두되 흐리게 남겨 진화 사다리 전체를 처음부터 볼 수 있습니다. 마지막 폭발(`6+6`)은 금빛 별로 표시합니다.
  - 도감 바만을 위해 보드 위에 얇은 띠(최소 22px)를 따로 예약해, 21개 화면 크기 모두에서 그리드·런처·기록 버튼과 겹치지 않습니다.
- **낙하 스파크**
  - 떨어지는 코어가 20ms 간격으로 미세한 스파크를 흘리며 내려옵니다. 등급 색과 흰색이 섞인 작은 입자가 코어 뒤에 잠시 떠 있다 사라져, 정지 화면에서도 하강이 또렷합니다.
- **FEVER 보드 오라**
  - FEVER 7초 동안 보드 테두리에 금빛→바이올렛 네온 프레임이 맥동하고, 스테이지 테두리도 금빛으로 빛납니다(배경은 금빛·보라 톤으로 따뜻해짐).
  - 보드 둘레로 별빛 줄기가 회전하며, 게이지가 줄수록 회전·줄기 길이가 빨라져 마지막 1초가 "가속"처럼 느껴집니다. 모션 줄이기에서는 깜빡임 없이 고정된 오라로 보입니다.

### Changed
- **낙하 시간을 다시 1.4배 늘렸습니다**: `400 + (8-row)×45ms` (최대 720ms) — 빈 보드 720ms, 7줄 스택 약 445ms(이전 248~514ms). 낙하 꼬리 구간도 0.31 → 0.36으로 늘려 궤적이 더 길게 남습니다.
- **슬램 가드 120ms**: 코어를 떨어뜨린 직후 120ms 안의 두 번째 탭·키 입력은 슬램으로 잡지 않습니다. 드롭 탭의 잔여 이벤트로 코어가 곧바로 꽂히던 오발동을 막고, 120ms가 지나면 예전처럼 바로 착지시킵니다.
- FEVER 렌더를 가벼운 스트로크 두 겹 방식으로 바꿔, FEVER 중에도 60fps를 유지합니다(측정: 45 → 60fps, headless Chromium 390×844).

### Fixed
- **"개선했는데 여전히 안 보임"의 원인 — 캐시**: `style.css`·`audio.js`·`game.js`와 포털 `portal.css` 링크에 `?v=1.5.0`을 붙였습니다. GitHub Pages의 10분 캐시(`max-age=600`)로 예전 JS/CSS가 재사용되던 문제를 막고, 이제 버전이 바뀔 때마다 새 파일을 받습니다.

### Technical
- 새 `localStorage` 키 없음(기존 6개 그대로). 도감 진행도는 판 메모리에만 있습니다.
- `window.orbitSnapshot()`에 `fever`, `maxLvl`, `slamGuardMs`, `codex`(칩 좌표)를 추가했습니다(읽기 전용 진단용).
- 콘솔 에러 0 · 페이지 에러 0 (21개 화면 크기: 1440×900 · 1280×800 · 1280×560 · 1024×600 · 900×500 · 844×390 · 812×375 · 740×360 · 667×375 · 412×915 · 390×844 · 375×667 · 360×640 · 320×568 · 1920×1080 등, headless Chromium).

## [1.4.0] — 2026-12-07

### Added
- **동시 합체 보너스 (DOUBLE / TRIPLE MERGE)**
  - 떨어뜨린 코어가 상·하·좌·우 중 **두 개 이상 같은 등급**과 동시에 맞닿으면, 맞닿은 코어들이 한꺼번에 한 단계 위 코어로 합쳐집니다.
  - 이웃 2개(코어 3개)는 **DOUBLE MERGE +50%**, 이웃 3개(코어 4개)는 **TRIPLE MERGE ×2** 점수를 받습니다. 보너스는 일반 합체 점수에 곱해집니다(예: 1등급 3개 → +23점).
  - 합쳐진 자리에 `+N` 점수와 함께 금빛 알약 라벨(`DOUBLE MERGE +50%` / `TRIPLE MERGE ×2`), 넓은 금빛 충격 고리, 파편, 화면 플래시가 뜨고 전용 화음이 울립니다.
  - 동시 합체는 그 낙하의 **연쇄 1번째 고리**로 세어, 이어지는 연쇄 합체에 콤보 배수가 그대로 이어집니다. 최고 등급(6)끼리는 기존처럼 폭발입니다.
- **슬램 드롭 (빠른 착지)**
  - 코어가 떠 있는 동안 보드를 한 번 더 탭하거나 `Space`/`Enter`를 누르면, 남은 거리를 짧게 가속해 바로 착지합니다. 낙하 효과는 보고 싶을 때 보고, 급할 때는 건너뛸 수 있습니다.
  - 슬램은 진행 중인 낙하를 이어받아 같은 곡선으로 마저 내려가며(순간이동 없음), 착지 충격·파편·진동·착지음이 조금 더 강해집니다.
- **인게임 재시작 버튼**
  - 플레이 중 트레이 오른쪽의 ↻ 버튼으로 판을 새로 시작할 수 있습니다. 첫 탭은 **대기**(금빛 테두리·맥동·`한 번 더 누르면 다시 시작` 안내), 두 번째 탭에서 재시작됩니다.
  - 2.8초가 지나거나 코어를 떨어뜨리면 대기가 풀려 실수로 판이 날아가지 않습니다. `R` 키는 기존처럼 즉시 재시작합니다.
  - 시작·게임오버 화면에서는 버튼이 숨겨집니다.

### Changed
- **낙하 시간을 약 2배로** 늘렸습니다: `210 + (8-row)×38ms` → 빈 보드 약 514ms, 높은 스택 약 248ms (이전 88 + (8-row)×22ms, 110~264ms). 트레일과 착지 효과가 눈에 또렷하게 남습니다.
- **빛 꼬리 강화**: 꼬리 길이(0.24→0.31 구간)·폭·채도를 올리고, 가산 합성 위에 흰색 중심 줄기와 어두운 받침 리본을 더해 밝은 코어·조명 위에서도 꼬리가 분명히 보입니다. 잔상은 2개 → 3개.
- **착지 스쿼시·충격 강화**: 스쿼시 진폭 0.19~0.32 → 0.25~0.40, 정착 시간 300ms → 340ms, 착지 고리·파편·셰이크·진동을 키웠습니다. 슬램 착지는 더 세게 터집니다.
- **합체 팝 강화**: 합쳐진 코어의 튀어오르는 높이를 0.13 → 0.19칸으로 키웠습니다.
- 트레이에 재시작 버튼이 들어가면서 footer 문구를 `Space ×2 착지`로 바꾸고, 시작 화면 규칙에 동시 합체 항목을 추가했습니다.

### Fixed
- 짧은 화면(예: 1280×560, 900×500, 375×667)에서 시작 패널이 스테이지 하단 테두리를 넘어, 패널 마지막 줄(서버·기록 안내)이 테두리 위에 걸치던 문제를 고쳤습니다. 높이 구간별로 장식(태그라인·로고)과 안내 문구를 단계적으로 덜어 내고, 380px 이하 초저높이 가로 화면에서는 규칙 목록을 접어 제목과 두 버튼만 남깁니다.
- footer와 트레이가 줄어들지 않도록(`flex: 0 0 auto`) 하고 footer 여백·줄 높이를 정리해, 모든 화면 크기에서 footer가 스테이지 테두리와 겹치지 않게 했습니다(측정 최소 간격 8.9px).

### Accessibility
- **모션 줄이기**에서는 기존대로 낙하가 즉시 착지로 바뀌고 트레일·스쿼시·충격파·파티클이 생략됩니다. 슬램·동시 합체 라벨도 화면 흔들림 없이 표시됩니다.
- 재시작 버튼은 `aria-label`로 대기 상태(`다시 시작 — 한 번 더 누르면 판을 새로 엽니다`)를 알려 주고, 시작·종료 화면에서는 `hidden`으로 포커스 대상에서 빠집니다.

### Technical
- 새 `localStorage` 키 없음(기존 6개 그대로). 동시 합체 횟수·슬램 상태는 세션 메모리에만 있습니다.
- `window.orbitSnapshot()`에 `falling.slam`, `falling.p`, `multis`, `lastMulti`, `restartArmed`를 추가했습니다(읽기 전용 진단용, 개인정보 없음).
- 콘솔 에러 0 · 페이지 에러 0 (21개 화면 크기: 1280×800 · 1440×900 · 1280×700 · 1280×560 · 900×500 · 844×390 · 740×360 · 667×375 · 390×844 · 375×667 · 320×568 등, headless Chromium).

## [1.3.0] — 2026-12-06

### Added
- **진짜 낙하: 중력 곡선 + 빛 트레일**
  - 코어가 런처에서 손을 떠나 스택에 닿을 때까지 실제로 떨어집니다. 처음에는 천천히, 끝으로 갈수록 빠르게 가속하는 중력 곡선이며, 떨어질 칸이 높을수록 짧고 낮을수록 길게(약 0.1~0.26초) 낙하합니다.
  - 코어 뒤로 **빛 꼬리(코멧 트레일)** 가 따라붙습니다. 낙하가 빨라질수록 길어지고, 코어 뒤에 옅은 잔상 두 개가 남아 속도가 읽힙니다.
  - 낙하하는 동안 그 세로줄 전체가 은은한 안내광으로 밝아져, 어느 칸으로 내려가는지 한눈에 보입니다.
  - 떨어지는 동안 코어는 아래로 살짝 늘어나(스트레치) 착지를 예고합니다.
- **착지 탄성(스쿼시)과 충격**
  - 바닥·코어에 닿는 순간 코어가 납작해졌다가(가로로 퍼지고 세로로 줄어듦) 감쇠 진동으로 제자리를 찾습니다. 떨어진 높이가 클수록 더 세게 눌립니다.
  - 착지 지점에 작은 충격파 고리와 파편이 터지고, 짧은 진동과 낮은 착지음이 함께 납니다.
  - 낙하 중에는 다음 코어를 미리 조준할 수 있지만, 코어가 땅에 닿기 전에는 드롭·보류 입력이 잠깁니다(연타로 코어가 겹쳐 쌓이는 일 방지).
- **합체 팝과 플로팅 점수**
  - 새로 합쳐진 코어는 합체 지점에서 살짝 튀어 오르며(팝 바운스) 커집니다.
  - `+16`, `+64` 같은 점수 텍스트가 합쳐진 코어 위로 떠오르며 사라집니다. 처음에는 살짝 크게 나타나고, 좌우로 조금 흔들리며 올라가고, 절반 넘게 남아 있는 동안은 또렷하게 보입니다.
  - 점수 텍스트는 밝은 흰색 + 어두운 외곽선 + 등급 색 발광으로 어떤 코어 위에서도 읽힙니다.

### Changed
- 코어의 위치는 **착지하는 순간** 보드에 반영됩니다. 떠 있는 동안에는 보드에 코어가 그려지지 않으므로, 보드와 합체 결과가 낙하보다 먼저 바뀌어 보이던 이전의 어긋남이 없습니다.
- 런처와 NEXT 트레이는 코어를 놓는 즉시 다음 코어로 넘어가, 떨어지는 동안 다음 수를 준비할 수 있습니다.
- 착지음(`Sfx.land`)이 추가되어, 던지는 소리(낙하 시작)와 부딪히는 소리(착지)가 분리되었습니다.
- HOLD 버튼은 코어가 떠 있는 동안 비활성화되고 `낙하 중` 사유가 `aria-label`로 읽힙니다.
- 합체 대상 코어의 금빛 헤일로가 **한 칸 위**에 그려지던 위치 오류를 고쳐, 실제로 합쳐질 코어 위에 표시됩니다.

### Accessibility
- **모션 줄이기**에서는 낙하가 즉시 착지로 바뀌고 트레일·스태치·스쿼시·충격파·파티클이 모두 생략됩니다. 점수 텍스트는 제자리에서 사라지기만 합니다(위로 떠오르지 않음).
- 색약 대비 강화·기록 시트·일일 챌린지·공유는 그대로 동작합니다.

### Technical
- 낙하는 `requestAnimationFrame` 타임스탬프 기준으로 진행되어, 탭이 가려졌다 돌아오면 다음 프레임에 즉시 착지합니다.
- 새 `localStorage` 키 없음. 화면 상태는 `orbitSnapshot()`(읽기 전용 진단용)로만 노출되며 개인정보는 담지 않습니다.
- 콘솔 에러 0 · 페이지 에러 0 (데스크톱 1280×800 / 모바일 390×844 터치 / 소형 360×640 / 가로 844×390, headless Chromium).

## [1.2.0] — 2026-12-06

### Added
- **코어 보류 (HOLD) 슬롯**
  - 보드 아래 트레이의 `HOLD` 버튼 또는 `H` 키로 지금 코어를 보류하고, 이미 보류한 코어가 있으면 둘을 맞바꿉니다.
  - 한 판에 **3회**까지. 한 코어를 놓기 전에 다시 바꾸는 것은 막아(한 번 놓을 때마다 1회) 연속 교체로 판을 늘리는 일을 없앴습니다.
  - 슬롯에는 보류한 코어의 등급이 색·숫자로 남고, 남은 횟수(`3회` → `0회`)가 함께 표시됩니다. 횟수가 없거나 이번 코어를 이미 바꿨으면 버튼이 비활성화되고, 사유가 `aria-label`로 읽힙니다.
  - 보류 시 짧은 교체음과 미세 진동, `HOLD` 표시가 떠오릅니다.
- **다음 코어 2개 미리보기**
  - 트레이 오른쪽 `NEXT` 칩 두 개로 다음 코어와 그다음 코어를 함께 보여 줍니다.
  - 두 코어 모두 등급 색으로 표시되어, 한 수 뒤까지 보고 세로줄을 쌓을 수 있습니다.
- **천장 경고**
  - 한 세로줄이 바닥에서 7줄까지 차면 그 줄 위쪽에 붉은 경고 띠가 맥동하고, 다음 코어가 들어갈 칸이 붉은 점선으로 표시됩니다. 꽉 찬 줄은 띠가 더 진해집니다.
  - 색만으로 알리지 않도록 빈 칸에 `!` 표시를 함께 그립니다(그 칸을 조준 중일 때는 착지 고스트가 같은 정보를 보여 주므로 생략).
  - 그 높이에 처음 닿을 때 `DANGER · 천장 근접` 안내, 낮은 두 음 경고음, 짧은 진동이 한 번 나옵니다. 5줄 이하로 내려가면 다시 준비되어 다음에 또 알려 줍니다.

### Changed
- 하단에 HOLD·NEXT 트레이가 생기면서, 기존 footer의 `NEXT` 표시는 트레이로 옮겨지고 footer는 버전과 조작 안내만 남았습니다.
- 게임오버 화면·기록 시트·일일 챌린지·공유·접근성 설정은 그대로 동작하며, 보류는 일일 챌린지에서도 같은 3회 규칙으로 쓸 수 있습니다.
- 보류는 점수·난이도·시드에 영향을 주지 않습니다. 일일 챌린지는 같은 날 같은 시드·같은 입력이면 동일한 코어 순서를 유지합니다.

### Fixed
- 짧은 가로 화면(844×390 등)에서 시작 화면의 `시작하기`·`오늘의 챌린지` 버튼이 접힘 아래로 밀리던 문제를 줄였습니다. 480px 이하 높이에서는 로고·부연 문구를 줄이고 제목을 한 줄로 표시합니다.

### Technical
- 새 `localStorage` 키 없음. 보류 슬롯과 다음 코어 큐는 세션 메모리에만 있고 저장되지 않습니다.
- 보류·경고 효과음(`Sfx.hold`, `Sfx.warn`)은 기존과 같이 Web Audio 오실레이터로 실시간 합성하며, 오래된 `audio.js` 캐시와 만나도 `typeof` 가드로 무음 처리됩니다.
- 콘솔 에러 0 · 페이지 에러 0 (데스크톱 1280×800 / 모바일 390×844 터치 / 소형 360×640 / 가로 844×390, headless Chromium).

## [1.1.0] — 2026-12-06

### Added
- **기록 시트 (localStorage 전용)**
  - 시작 화면·게임오버 화면 오른쪽 위 아이콘 버튼으로 여는 `기록` 패널. 플레이 중에는 버튼과 패널이 숨겨져 보드는 그대로 깔끔합니다.
  - 총 플레이 판수, 최고 점수, 최고 콤보, 코어 폭발(6+6) 누적 횟수와 한 판 최다 횟수, 일일 챌린지 누적 클리어 일수.
  - 최근 7일 일일 챌린지 스트립(요일·✓/미달/기록 없음, 오늘 강조)과 이번 주 N/7, 연속 일수.
  - 키보드: `Esc`로 닫기, 시트 안에서 포커스 순환, 닫으면 기록 버튼으로 포커스 복귀.
- **콤보 단계별 상승 화음** (`audio.js`)
  - 한 번의 낙하에서 연쇄가 길수록 근음이 한 단계씩 올라가는 3화음(×1 → ×5+). 3연쇄부터 옥타브 반짝임이 더해집니다.
  - 6+6 코어 폭발은 서브베이스 저음 + 저역 노이즈 + 4음 스파클로 묵직하게 바뀌었습니다.
- **결과 공유**
  - 게임오버 화면 `결과 공유` 버튼: 점수·최고 콤보·코어 폭발·일일 챌린지 결과·라이브 URL을 담아 `navigator.share`(지원 기기) 또는 클립보드로 복사.
  - 공유/복사 실패 시 선택 가능한 텍스트 상자를 보여 주고, 어떤 경우에도 외부 서버로 보내지 않습니다.
- **접근성 설정**
  - `색약 대비 강화`: 코어 외곽선을 흰색으로 두껍게, 번호를 흰 글자+어두운 외곽선으로, 등급 수만큼의 점(1~6개)을 코어 하단에 찍어 색만으로 구분하지 않아도 되게 했습니다.
  - `모션 줄이기`: `prefers-reduced-motion`을 자동 존중하고, 토글로 화면 흔들림·플래시·파티클·회전·부유 텍스트 이동을 멈춥니다(기기 설정이 켜져 있으면 토글은 비활성 안내).
  - 설정은 `orbitmerge.a11y`에 저장되어 다음 방문에도 유지됩니다.
- **포털 일일 챌린지 연동**
  - 포털의 Orbit Merge 카드에 최고 점수와 오늘의 챌린지 상태(`오늘 미완료 · 목표 N` / `✓ 오늘 클리어 · N일 연속`)를 같은 기기의 `localStorage`에서 읽어 표시합니다.
  - 게임에서 돌아올 때(`pageshow`·`focus`·`visibilitychange`) 다시 읽어 바로 갱신됩니다.

### Changed
- 게임을 시작할 때 총 플레이 판수를 1 올리고, 게임오버 때 최고 콤보·폭발 통계를 확정 저장합니다.
- 일일 챌린지 기록이 최근 21일 배열로 확장되었고, 결과 문구에 `이번 주 N/7`이 붙습니다.
- 게임오버 화면이 `다시 하기` 아래 `결과 공유` + `아케이드` 2단 버튼 행으로 정리되었습니다.

### Fixed
- 짧은 화면(가로 844×390 등)에서 기록 시트와 시작/게임오버 패널의 위쪽이 잘려 닫기 버튼이 가려지던 문제를 고쳤습니다. 패널을 위에서부터 배치하고, 내용이 넘치면 시트 안에서 스크롤됩니다.

### Technical
- 새 저장 키: `orbitmerge.stats`(총 판수·최고 콤보·폭발 횟수·일일 클리어 일수), `orbitmerge.a11y`(대비·모션 설정).
- `orbitmerge.daily`는 `[{date, clear}]` 배열(최대 21일)로 바뀌었고, v1.0.2의 단일 객체 기록은 자동으로 읽어 마이그레이션합니다.
- 새 기록 키는 모두 `try/catch`로 감싼 `localStorage`에만 저장되며 서버 전송은 없습니다. 공유는 사용자가 고른 OS 공유 대상 또는 클립보드로만 전달됩니다.
- 콘솔 에러 0 · 페이지 에러 0 (데스크톱 1280×800 / 모바일 390×844 터치 / 소형 360×640, headless Chromium).

## [1.0.2] — 2026-12-06

### Added
- **모바일 조준 고스트 코어 + 착지 가이드**
  - 조준 칸에서 코어가 떨어질 자리에 반투명 고스트 코어와 점선 착지 링(회전), 착지 칸 은은한 틴트를 표시.
  - 바로 아래/옆 칸에 같은 등급이 있어 **떨어뜨리면 바로 합체**되는 자리면 착지 칸과 합체 대상 코어에 금빛 하이라이트.
  - 그 상태로 조준이 들어올 때 지원 기기에서 짧은 진동(12ms, `navigator.vibrate`).
- **일일 챌린지 모드**
  - 날짜 문자열을 시드로 한 고정 코어 시퀀스 + 날짜별 목표 점수(2,600~3,600).
  - 결과는 `orbitmerge.daily`에 날짜별로, 연속 달성일은 `orbitmerge.streak`에 저장.
  - 시작 화면에 `오늘의 챌린지 · 목표 N` 버튼과 클리어/연속 표시, 게임오버 화면에 결과 문구.
  - 플레이 중 HUD 라벨이 `SCORE / 목표`로 바뀌고 목표 달성 시 `목표 달성!` 연출 + 효과음.
- **NEW BEST 실시간 돌파 연출**
  - 기존 최고점(`best > 0`)을 플레이 중 처음 넘는 순간 `NEW BEST!` 배너, 금빛 링·스파크, 전용 아르페지오(한 판당 1회).
  - HUD `BEST`가 금색으로 바뀌고 팝 애니메이션.

### Changed
- `startGame()`이 일반/일일 모드를 인자로 받고, 재시작 키(`R`)와 `다시 하기`는 직전 모드를 이어갑니다.
- 난이도 뽑기는 `S.rng`(일일 모드에서만 시드 PRNG)를 통하도록 변경. 일반 모드는 기존 `Math.random()` 그대로.

### Technical
- 추가 저장 키는 `orbitmerge.daily`(오늘 결과 1건)와 `orbitmerge.streak`(마지막 날짜 + 연속 횟수) 뿐이며 서버 전송은 없습니다.
- 진동은 `navigator.vibrate`가 있을 때만 try/catch로 호출, 조준/코어가 바뀔 때 한 번만 울립니다.
- 콘솔 에러 0 · 페이지 에러 0 (데스크톱 1280×800 마우스 / 모바일 390×844 터치, headless Chromium).

## [1.0.1] — 2026-12-06

### Changed
- **점수 구간별 난이도 곡선** (v1.0.0의 고정 가중치 → 6개 앵커 보간)
  - 0 / 800 / 2,000 / 4,000 / 7,000 / 11,000점 앵커에서 1~4 등급 확률을 정의하고, 앵커 사이는 선형 보간.
  - 기대 등급이 1.46 → 2.44로 부드럽게 상승. 초반에는 4 등급이 나오지 않아 진입 장벽을 낮추고,
    7,000점 이후에는 3·4 등급 비중이 확실히 올라가 후반 긴장감을 만듭니다.
  - **구제 편향**: 가장 높은 칸이 천장 한 칸 앞(7/8)까지 차면 1·2 등급 쪽으로 35% 완화.
  - 새 구간 진입 시 보드에 `PHASE N` 표시 + 전용 상승 효과음.

### Added
- **합체 시각 피드백 강화**
  - 합체 지점에서 등급 색상의 충격파 고리가 퍼지는 연출(`S.rings`).
  - 코어 폭발 시 큰 금빛 고리, 3연쇄 이상이면 `×N COMBO` 라벨 + 넓은 콤보 고리.
  - HUD `CHAIN` 표시가 연쇄마다 튀는 펄스 애니메이션(`.chain.is-pop`).
  - 큰 라벨(FEVER·PHASE·COMBO)은 어두운 알약 배경으로 가독성 확보, 화면 밖으로 잘리지 않게 x축 클램프.
- `Sfx.phase()` — 구간 상승 전용 두 음 효과음.

### Fixed
- 모바일에서 합체 콤보 텍스트가 보드 왼쪽 밖으로 잘리던 문제(텍스트 폭 기준 클램프).

### Technical
- 파티클·링 배열 상한(320/24)으로 장시간 플레이에서도 메모리·렌더 비용 유지.
- 콘솔 에러 0 · 페이지 에러 0 (데스크톱 1280×800 / 모바일 390×844 터치, headless Chromium).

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
