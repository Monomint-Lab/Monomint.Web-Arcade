# tools/qa.py — 다섯 페이지 검증 한 번에

1. `python3 tools/qa.py` — 저장소를 `http.server`로 띄워 로컬 검증. 통과 **exit 0**, P0 위반 **exit 1**(`FAIL` 목록 출력), 브라우저 실행 불가 등 관찰 실패 **exit 2**(원인 한 줄).
2. `python3 tools/qa.py --live` — `https://monomint-lab.github.io/Monomint.Web-Arcade/` 실서버 검증. `sitemap.xml`의 모든 `<loc>` 200까지 확인.
3. `python3 tools/qa.py --json` — 같은 결과를 JSON으로(`rows`·`fails`·`warnings`·`duration_s`, `--live`와 함께 사용 가능).
4. 차단은 P0(HTTP·콘솔 에러·가로 스크롤·게임 딥링크·계산 회귀)뿐이고, 탭 44px 미만·버전 pill·본문 대비는 `WARN`으로만 표시한다. 기준은 `QA.md`.
5. `LD_LIBRARY_PATH` — `/workspace/.libs/usr/lib/x86_64-linux-gnu`·`/workspace/tmp/libfix/root/usr/lib/x86_64-linux-gnu`가 있으면 스크립트가 자동으로 붙인다. 다른 경로는 `QA_LD_LIBRARY_PATH=/path[:/path2]`로 추가.
