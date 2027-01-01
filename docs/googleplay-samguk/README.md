# 삼국 대행진 · Google Play 등록 문서 (3단계)

> **상태: 초안 · 문서 PR만.** 스토어 업로드·앱 빌드·발행·머지 없음. 게임 파일(`apps/`)과 빌드 스크립트는 한 줄도 고치지 않았습니다.
> **기준:** `Monomint-Lab/Monomint.Web-Arcade` · `origin/main` `9bc6d90`(삼국 대행진 v1.37.0) · 2027-01-01.
> 선행: 2단계 `tools/app/build_samguk_www.py`(PR #284, `dc258a3`).

이 폴더는 삼국 대행진을 구글 플레이에 등록하기 위한 **3단계 문서**입니다. 스토어에 붙여 넣을 문구와 개인정보처리방침 초안이고, 문구에 쓴 사실은 모두 코드·`guide.html`·`CHANGELOG.md`에서 직접 확인한 것만 적었습니다.

## 1. 파일

| 파일 | 내용 |
| --- | --- |
| `store_listing.md` | 스토어 등록 문구(KO/EN) — 앱 이름, 간단한 설명(80자), 자세한 설명(4,000자)과 글자 수 검산, 카테고리·콘텐츠 등급 참고, Play Console '데이터 보안' 응답 참고, 출시 전 빈칸, 문구의 사실 근거 |
| `privacy_policy.md` | 개인정보처리방침 초안(KO/EN) — **앱판 기준**. 시행일·개발자 표시 이름·연락처는 빈칸 |
| `README.md` | 이 안내 — 파일, 앱판·웹판 차이, 실측 근거, 발견한 문제, 빈칸 목록 |

## 2. 앱판과 웹판 — 무엇이 다른가

앱판은 2단계 빌드 도구(`tools/app/build_samguk_www.py`)가 웹판 원본(`apps/15-samguk-march/`)을 복사하며 코드를 걷어 낸 사본입니다. 게임 규칙·그림·소리는 같습니다.

| 항목 | 웹판(브라우저) | 앱판(빌드 도구가 만든 사본) |
| --- | --- | --- |
| GA4 접속 통계 | 있음 — `index.html` 47~53행, `guide.html` 213~218행 | **없음** — 걷어 냄 |
| AdSense 광고·소유 확인 | 있음 — `index.html` 65행, `guide.html` 308~309행 | **없음** — 걷어 냄 |
| 교차 추천 배너·다른 게임/포털 링크 | 있음 — `index.html` 519·554행, `guide.html` | **없음** — 배너 삭제, 바깥 링크는 글자로 바꾸고 버튼은 삭제 |
| 공용 파일 경로 | `../../assets/...` | `assets/...`(앱의 www 루트) |
| 개발 이력 문서 | `CHANGELOG.md`·`HANDOFF.md` 있음 | 빼고 배포(`*.md` 불포함) |
| 그 밖의 게임 코드 | 같음 (`game.js`·`engine.js`·`units.js`·`toon.js`·`audio.js`·`i18n.js`·`style.css`·`index.html`·`guide.html`) | 같음 |

웹판의 개인정보 안내는 저장소 루트 `privacy.html`, 앱판은 이 폴더의 `privacy_policy.md`입니다.

## 3. 앱판 실측 (이 작업에서 직접 확인)

- 빌드: `python3 tools/app/build_samguk_www.py --out <폴더>` — **지금 main에서는 실패합니다(4절)**.
- 그래서 저장소 **밖** 임시 사본(`/workspace/tmp-gp/x`, 저장소 파일은 그대로)에서 바이너리 제외 목록에 `.mp4`만 더해 같은 스크립트를 돌려 산출물을 확인했습니다. 결과: `OK … (19 files, 5581 KB, checked)`.
- 산출물 19파일: `index.html`, `guide.html`, `game.js`, `engine.js`, `units.js`, `toon.js`, `audio.js`, `i18n.js`, `monomint-opening.js`, `style.css`, `opening.mp4`, `manifest.webmanifest`, `assets/{brand.css, i18n.js, icon-192.png, icon-512.png, icon-maskable-512.png, icon.svg}`, `.samguk-www-build.json`.
- 추적·광고 문자열 검색: `googletagmanager`·`google-analytics`·`googlesyndication`·`adsbygoogle`·`google-adsense-account`·`ca-pub-`·`data-ad-client`·`pagead2`·`gtag`·`G-…` → **0건**.
- 남은 외부 문자열(요청이 아니라 글자): `http://www.w3.org/2000/svg`(SVG 네임스페이스), `monomint-lab.github.io`(`canonical`·`og:url`·공유 문구), `schema.org`(JSON-LD).
- 저장소 사용: `localStorage`만. 키는 4종 — `monomint.samguk.v1`(게임 기록), `monomint.lang`(언어), `monomint.samguk.admin.v1`·`monomint.samguk.adminOn`(관리자 시험 모드를 켰을 때만). 쿠키·IndexedDB·sessionStorage·`fetch`/XHR/WebSocket/sendBeacon·geolocation·getUserMedia·Notification 없음.
- 링크: 산출물 HTML의 `href`는 `index.html`↔`guide.html` 안쪽 링크뿐(외부 링크 0).
- 스모크(Playwright 390×844): `SMOKE OK … console error 0 · HTTP 4xx/5xx 0 · 외부 요청 0 · 시작 화면 '출진!' 표시`.
- 공유: 결과 화면 '공유' 버튼을 눌렀을 때만 `navigator.share`(기기 공유 창) 또는 클립보드로 결과 카드(PNG)와 문구를 넘깁니다(`game.js` `shareResult`). 앱이 스스로 외부로 보내는 요청은 없습니다.

## 4. 발견한 문제 — 빌드 스크립트가 지금 main에서 실패 (이 PR에서 고치지 않음)

- 증상: `python3 tools/app/build_samguk_www.py` → `FAIL  opening.mp4: not UTF-8` (종료 코드 1).
- 원인: v1.37.0(#286)이 `apps/15-samguk-march/opening.mp4`(4.1MB 바이너리)를 추가했는데, `tools/app/build_samguk_www.py`의 `verify_entries()`가 UTF-8 검사를 건너뛰는 확장자 목록(`.png .jpg .jpeg .webp .ico .woff .woff2`)에 `.mp4`가 없습니다. 그래서 mp4를 UTF-8로 읽으려다 실패합니다.
- 고치는 방법(1줄): 그 목록에 `".mp4"`를 더합니다. **지시가 문서만이라 이 PR에서는 손대지 않았습니다** — 별도 PR이 필요합니다(4단계 앱 빌드 전에 고쳐야 합니다).

## 5. 출시 전에 채워야 할 빈칸

자세한 표는 `store_listing.md` 6절에 있습니다. 요약:

1. 패키지명(applicationId) — 저장소에 없음(4단계 앱 껍데기에서 확정)
2. 개발자 표시 이름 — `MonoMint` 또는 개인 명의(지성웅) 중 선택(개인 계정은 실명 표시 의무 확인)
3. 지원 이메일(스토어 공개) — 기존 웹 `privacy.html`의 `monomint.lab@gmail.com`을 쓸지 확인
4. 개인정보처리방침 URL — 공개로 열리는 주소(이 초안을 어디에 올릴지 결정)
5. 앱 아이콘 512×512 — 지금은 공용 `assets/icon-512.png`(MonoMint M 로고)뿐, 게임 전용 아이콘 필요
6. 휴대폰 스크린샷 최소 2장 · 기능 그래픽 1024×500
7. 앱 이름 최종 확인(삼국 대행진 / Three Kingdoms March)
8. 방침 시행일 · 콘텐츠 등급 설문 · 확률형 아이템 공개 문구 여부 · 앱 안 '기록 지우기' 버튼 · 데이터 보안 양식 입력

## 6. 이 PR에서 하지 않은 것

- `apps/*`·`tools/*`·루트 HTML(`privacy.html` 등)·`sitemap.xml`·`CHANGELOG.md`·워크플로 수정 0줄.
- 스토어 업로드, 앱 껍데기(Capacitor 등), 서명, 발행, 머지 없음.
- 새 이미지 파일 없음.
