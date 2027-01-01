# tools/qa.py — 다섯 페이지 검증 한 번에

1. `python3 tools/qa.py` — 저장소를 `http.server`로 띄워 로컬 검증. 통과 **exit 0**, P0 위반 **exit 1**(`FAIL` 목록 출력), 브라우저 실행 불가 등 관찰 실패 **exit 2**(원인 한 줄).
2. `python3 tools/qa.py --live` — `https://monomint-lab.github.io/Monomint.Web-Arcade/` 실서버 검증. `sitemap.xml`의 모든 `<loc>` 200까지 확인.
3. `python3 tools/qa.py --json` — 같은 결과를 JSON으로(`rows`·`fails`·`warnings`·`duration_s`, `--live`와 함께 사용 가능).
4. 차단은 P0(HTTP·콘솔 에러·가로 스크롤·게임 딥링크·계산 회귀)뿐이고, 탭 44px 미만·버전 pill·본문 대비는 `WARN`으로만 표시한다. 기준은 `QA.md`.
5. `LD_LIBRARY_PATH` — `/workspace/.libs/usr/lib/x86_64-linux-gnu`·`/workspace/tmp/libfix/root/usr/lib/x86_64-linux-gnu`가 있으면 스크립트가 자동으로 붙인다. 다른 경로는 `QA_LD_LIBRARY_PATH=/path[:/path2]`로 추가.

# tools/itch_pack.py — 해외 포털용 zip (01·19·20)

1. `python3 tools/itch_pack.py --out-dir /tmp/zips` — 3종 zip을 한 번에 만든다. `19 20`처럼 번호를 주면 그 게임만. `--out-dir`이 없으면 저장소 밖 `downloads/`.
2. zip을 쓰기 전에 항상 검사한다: 앱 폴더 파일 누락, 깨진 참조, 외부 주소·절대경로, 광고·분석 태그, 깨진 JSON, `index.html` 위치. 통과 **exit 0**, 문제 발견 **exit 1**(그 zip은 쓰지 않음), 인자·파일 오류 **exit 2**.
3. `python3 tools/itch_pack.py --verify 파일.zip` — 이미 있는 zip만 검사한다.
4. 앱에 파일을 추가하면 `GAMES` 목록에도 넣는다(빠지면 빌드가 실패한다). 업로드는 하지 않는다. 포털 제출은 Carpe.diem 결정 후에.

# tools/toss_pack.py — 토스 제출용 zip (01·19·20, 빌드·검사만, 업로드 없음)

# tools/toss_art.py · tools/toss_capture.py · tools/toss_ait.py — 토스 제출 자산 (1223-20, 제출·업로드 없음)

1. `MM_FONT_DIR=Pretendard/static python3 tools/toss_art.py` — 로고 600×600·썸네일 1932×828을 `tools/toss-assets/{01,19,20}/`에 만든다(게임별 세계관 색·그림, Pillow·cairosvg·node 필요).
2. `python3 tools/toss_capture.py` — 한국어 390×844 @2x로 게임당 3장(1223-12 캡션 장면)을 같은 폴더에 찍는다. 콘솔 오류가 있으면 exit 1. 이 파일을 바꾼 PR에서는 `Toss capture` 워크플로가 같은 9장을 아티팩트로 올린다.
3. `python3 tools/toss_ait.py 20 --app-name <콘솔 appName>` — toss_pack 검사를 통과한 zip을 `npx ait build`로 `.ait`에 묶는다. appName은 대표 결정 뒤에만 넣고, `ait deploy`는 하지 않는다.

# tools/content_check.js — 웹게임 3종 데일리 콘텐츠 검사

1. `node tools/content_check.js` — 킹받는 퀸(정답 1개·힌트·난이도·중복), 밀당(정답·가장 짧은 턴·중복), 별수없다(날짜 시드·목표), 날짜표와 자정 경계, 이미 공개된 날짜의 판이 그대로인지를 한 번에 본다. 통과 **exit 0**, 고장 **exit 1**(무엇이 왜 틀렸고 어떻게 고치는지 한 줄씩), 파일 오류 **exit 2**. CI의 Node 테스트가 같은 검사를 돌린다.
2. `node tools/content_check.js --freeze` — 날짜를 늘리거나 공개 전 판을 바꿨을 때 장부(`tools/content_published.json`)를 갱신한다. 이미 공개된 판이 바뀌어 있으면 거부한다.
3. `node tools/content_candidates.js queens|mildang --count 14 --seed 1 --out 파일.json` — 날짜표 다음 날부터 쓸 후보를 만든다. `apps/`에는 쓰지 않는다. 고른 판을 `puzzles.json`에 넣은 뒤 1·2번을 돌린다.

# tools/app/build_samguk_www.py — 삼국 대행진 Google Play 앱용 www 빌드

1. `python3 tools/app/build_samguk_www.py` — `apps/15-samguk-march/`와 그 페이지가 불러오는 공용 `assets/`를 `dist/samguk-www/`로 복사한다(표준 라이브러리만 사용). 앱은 www 루트에 오므로 `../../assets/...`는 `assets/...`로 바뀐다.
2. 앱 사본에서만 GA4·AdSense 태그, 교차 추천(`mm-cross.js`)·허브(`../../`)·다른 게임 카드 링크, `CHANGELOG.md`·`HANDOFF.md`를 뺀다. 복사 뒤 상대 경로·광고/통계 문자열을 스스로 검사한다. 통과 **exit 0**, 문제 **exit 1**, 인자·위험 경로 **exit 2**.
3. `--out <폴더>` 다른 출력 폴더, `--verify <폴더>` 이미 만든 폴더만 검사, `--smoke` 빌드 뒤 Playwright 390×844로 콘솔 오류 0·404 0·첫 화면 확인(Playwright 필요).
4. 다시 만들 때는 이 도구가 만든 폴더(표식 `.samguk-www-build.json`)이거나 빈 폴더일 때만 지우고 다시 쓴다. 저장소 원본·부모 폴더·원본 폴더 안쪽·심볼릭 링크는 거부한다.
5. `python3 -m unittest tools.app.test_build_samguk_www -v` — 빌드 결과·광고/통계 0·다른 게임/허브 링크 0·상대 경로 0·출력 폴더 안전·390×844 Playwright 시험. 업로드·서명·제출은 하지 않는다.
