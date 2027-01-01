# MonoMint QA 기준표 (v1.0)

> **PR 게이트** — `main`으로 가는 모든 PR은 `.github/workflows/pr-qa.yml`이 `tools/qa.py`를 돌린다. 검증만 하고 머지하지 않는다. FAIL인 PR은 머지하지 않는다.

`DESIGN.md`가 "어떻게 보여야 하는가"를 정하면, 이 문서는 **"무엇을 통과해야 올리는가"**를 정한다. 판정은 추측이 아니라 라이브에서 잰 값으로 한다. 대상은 **아홉 페이지** — 포털 `/` · 01 게임 · 01 가이드 · 03 게임 · 03 가이드 · 04 도구 · 04 가이드 · 개인정보처리방침 · 이용약관 — 이고, 재는 곳은 `https://monomint-lab.github.io/Monomint.Web-Arcade/`(로컬 파일 아님)다.

> **2026-12-11 저장소 분리** — 계산기(`02-salary-2027`)와 프롬프트 조립기(`05-prompt-builder`)는 `Monomint.Services`(도구함)로 옮겼다. 이 사이트에는 게임과 결정 도구만 남는다. 옛 주소 `apps/02-salary-2027/`·`apps/05-prompt-builder/`(+각 가이드)는 **리다이렉트 스텁**으로 남겨 404가 되지 않게 했고, 그 4주소의 검사는 §6.8이다. 계산기 회귀값(§2)·조립 동작(§6.6)은 이제 도구함의 `tools/qa.py`가 잰다.

- "느낌상 괜찮다"는 통과가 아니다. 아래 표에 걸리는 것이 하나도 없어야 통과다.
- 이 문서는 운영 자동화의 기준표(`action.md`)와 항상 같은 내용이어야 한다. 한쪽을 고치면 같은 날짜로 다른 쪽도 고친다.

## 1. 등급표

| 등급 | 기준 | 처리 |
| --- | --- | --- |
| **P0 차단** | 라이브 404·5xx / 콘솔·페이지 에러 / 계산 결과 오류 / 게임 진입·조작 불가 / 딥링크(`?mode=daily`) 실패 / 가로 스크롤 / 320px 레이아웃 깨짐 / 개인정보·결제 사고 | **배포 금지.** 그 자리에서 고치고 재검증, 두 번 실패하면 되돌린다 |
| **P1 당일** | 탭 44px 미만 / 버전 pill·`?v=` 불일치 / 가이드와 실제 동작 불일치 / 법적 문서의 광고·쿠키 고지와 실제 코드 불일치 / 본문 대비 4.5:1 미만 / canonical·og 누락 / 광고·제휴로 인한 레이아웃 밀림(CLS) | 같은 회차 안에 고친다 |
| **P2 백로그** | 여백·문구 다듬기, 미세 애니메이션, 추가 편의 기능 | `notes.md` 백로그로 |

- 한 항목이 두 등급에 걸리면 **높은 등급**으로 판정한다. 재현되지 않는 결함은 P2로 내리고 재현 조건을 적는다(못 적으면 판정하지 않는다).
- P0·P1은 "고칠 수 있는가"가 아니라 **"올려도 되는가"**의 문제다. 못 고치면 되돌린다.

### 항목별 통과/실패

| 항목 | 통과 | 실패 |
| --- | --- | --- |
| 페이지 응답 | 열여섯 페이지(04 프리셋 랜딩 3장 포함) 모두 200 (+ 옛 02·05 4주소 200) | 404·5xx·빈 화면 |
| 콘솔 | `error` 0건, `pageerror` 0건 | TypeError 등 1건 이상 |
| 게임 | 시작 → 낙하 → 합체 → 보류 → 게임오버 → 다시 하기 | 시작 버튼 무반응, 판이 안 끝남 |
| 딥링크 | `?mode=daily`로 오늘의 챌린지가 바로 시작 | 시작 화면이 뜸 |
| 레이아웃 | `scrollWidth === clientWidth` (320px에서 표는 줄바꿈으로 풀림) | 1px이라도 넘침, 카드 안 가로 스크롤 |
| 계산·버전 | §2 회귀값 일치, §4 표와 일치 | 값이 다름, pill·`?v=`·앱 CHANGELOG 제목 어긋남 |
| 광고 고지 | `privacy.html`·`terms.html`·각 페이지 설명이 실제 광고 코드와 같음(코드가 있으면 "광고 없음"·"넣지 않았습니다" 0건) | 코드는 13페이지에 있는데 문서는 "광고 코드 없음"이라고 적음 |

## 2. 회귀값 — 02 계산기 (이제 `Monomint.Services`)

계산기는 2026-12-11에 도구함(`Monomint.Services`)으로 옮겼습니다. 아래 값은 그곳에서 지켜야 하는 기준이고, 지금은 도구함의 `tools/qa.py`(`CALC` 줄)가 잰니다.

| 조건 | 2026 | 2027 | 차액 |
| --- | --- | --- | --- |
| 월급 300만 · 비과세 0 · 부양가족 1(본인) · 자녀 0 · 고용보험 0.9% | **2,611,530원** | **2,604,590원** | 월 −6,940원 · 연 −83,280원 |
| 기본 화면: 연봉 4,500만 · 비과세 20만 · 부양가족 1 | 3,239,780원 | 3,231,550원 | 월 −8,230원 · 연 −98,760원 |

- 입력 순서: `월급` 탭 → 300 → 비과세 식대 슬라이더 맨 왼쪽(0) → 부양가족 1명 그대로. 2026-12-09 라이브 실측값이다.
- **이 값이 바뀌면 P0.** 요율·공제 로직을 건드리지 않은 회차에서 값이 변했다면 그것은 버그다. 의도한 변경(요율 개정 등)이면 근거를 `CHANGELOG.md`에 적고 이 표를 **같은 커밋에서** 갱신한다.

## 3. 해상도 매트릭스

| 페이지 | 390×844 | 320×640 | 1280×900 |
| --- | --- | --- | --- |
| 포털 `/` | 필수 | 필수 | 배포 전 1회 |
| 01 게임 | 필수 | 필수 | 배포 전 1회 |
| 01 가이드 | 필수 | 필수 | 배포 전 1회 |
| 03 게임 | 필수 | 필수 | 배포 전 1회 |
| 03 가이드 | 필수 | 필수 | 배포 전 1회 |
| 04 도구 | 필수 | 필수 | 배포 전 1회 |
| 04 가이드 | 필수 | 필수 | 배포 전 1회 |

- **손댄 페이지는 세 칸 모두** 잰다. 손대지 않은 페이지는 390×844 한 칸만(깨졌는지) 본다. 320×640은 "제일 작은 폰"이라 여기서 통과하면 그 위는 통과이고 반대는 성립하지 않는다. 1280×900은 중앙 정렬과 최대 폭(문서 880 · 게임 560 · 계산기 720)만 본다.

## 4. 버전 규칙

| 위치 | 지금 값 | 무엇을 따르나 |
| --- | --- | --- |
| 포털 pill `.mm-pill` | `v1.9.24` | 사이트 버전(1.9.24: 12 너만 다름·14 딱 맞는 순간 카드가 빠짐 · 1.9.23: 23 모찌 배달 카드가 더해짐 · 1.9.22: 16 카드에 카드 대결 · 1.9.21: 16 카드가 세계 신화 카드로 · 1.9.20: 22 도장 쾅! 카드가 더해짐 · 1.9.19: 19·20 카드 그림이 종이·분홍으로 · 1.9.18: 20 카드가 썸 밀당으로 · 1.9.17: 19 킹받는 퀸 카드 문구 · 1.9.16: 20 밀당 카드가 더해짐 · 1.9.15: 19 킹받는 퀸 카드가 더해짐 · 1.9.14: 04 1초 결정기 카드가 빠짐 · 1.9.13: 18 시그널 경매전 카드가 더해짐) |
| `assets/portal.css?v=` (포털) | `1.9.23` | 사이트 버전(1.9.23에서 23 모찌 배달 카드 아트가 더해짐 · 1.9.21에서 16 카드 아트를 어두운 금테 카드로 다시 그림 · 1.9.20에서 22 카드 아트가 더해짐 · 1.9.19에서 19·20 카드 아트를 새로 그림 · 1.9.16에서 20 카드 아트가 더해짐 · 1.9.15에서 19 카드 아트가 더해짐 · 1.9.4에서 09, 1.9.5에서 10, 1.9.6에서 11, 1.9.7에서 12, 1.9.8에서 13, 1.9.9에서 14, 1.9.10에서 15, 1.9.11에서 16, 1.9.13에서 18 카드 아트가 더해짐) |
| `assets/brand.css?v=` (모든 페이지 공통) | `1.9.2` | 사이트 버전(이 파일이 마지막으로 바뀐 값) |
| `assets/legal.css?v=` (법적 문서 두 장) | `1.9.2` | 사이트 버전(이 파일이 마지막으로 바뀐 값) |
| `assets/i18n.js?v=` (01·03·07·08·09·10·11·12·13·14·15·16·18 + 그 가이드) | `1.9.2` | 사이트 버전(이 파일이 마지막으로 바뀐 값) |
| `assets/mm-cross.js?v=` (01·03·07·08·09·10·11·12·13·14·15·16·18 결과 화면, B1 교차 유입 배너) | `1.0.0` | 이 파일의 머리 주석·`VERSION`(바꾸면 둘을 함께, 부르는 네 페이지의 `?v=`도) |
| `assets/mm-kit.js?v=` (봇이 새로 만드는 앱의 셸 · 19 킹받는 퀸 · 20 밀당) | `1.2.0` | 이 파일의 머리 주석·`VERSION`(= `agent.KIT_VER`, 바꾸면 셋을 함께) |
| `assets/mm-adgate.js?v=` (01 보상형 광고 훅, 킹받는 퀸·밀당에서 재사용 예정) | `1.0.1` | 이 파일의 머리 주석·`VERSION`(바꾸면 둘을 함께) |
| 01 게임·01 가이드 pill | `v1.20.2` | 01 앱 버전 |
| 01 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `rules.js?v=` | `1.20.2` | 01 앱 버전 |
| 03 앱·03 가이드 pill | `v1.4.1` | 03 앱 버전 |
| 03 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `opening.css?v=` · `opening.js?v=` | `1.4.1` | 03 앱 버전 |
| 04 도구·04 가이드·04 프리셋 랜딩 3장 pill | `v1.5.4` | 04 앱 버전 |
| 04 `style.css?v=` · `presets.js?v=` · `app.js?v=` (랜딩 3장 포함) | `1.5.4` | 04 앱 버전 |
| 07 앱·07 가이드 pill | `v1.5.0` | 07 앱 버전 |
| 07 `style.css?v=` · `opening.css?v=` · `game.js?v=` · `audio.js?v=` · `opening.js?v=` · `i18n.js?v=` | `1.5.0` | 07 앱 버전 |
| 08 앱·08 가이드 pill | `v1.5.0` | 08 앱 버전 |
| 08 `style.css?v=` · `opening.css?v=` · `game.js?v=` · `audio.js?v=` · `opening.js?v=` · `i18n.js?v=` | `1.5.0` | 08 앱 버전 |
| 09 앱·09 가이드 pill | `v1.2.0` | 09 앱 버전 |
| 09 `style.css?v=` · `opening.css?v=` · `game.js?v=` · `audio.js?v=` · `opening.js?v=` · `i18n.js?v=` | `1.2.0` | 09 앱 버전 |
| 10 앱·10 가이드 pill | `v1.2.1` | 10 앱 버전 |
| 10 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` | `1.2.1` | 10 앱 버전 |
| 11 앱·11 가이드 pill | `v1.2.0` | 11 앱 버전 |
| 11 `style.css?v=` · `opening.css?v=` · `game.js?v=` · `audio.js?v=` · `opening.js?v=` · `i18n.js?v=` · `words.js?v=` | `1.2.0` | 11 앱 버전 |
| 12 앱·12 가이드 pill | `v2.3.1` | 12 앱 버전 |
| 12 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` | `2.3.1` | 12 앱 버전 |
| 13 앱·13 가이드 pill | `v1.4.0` | 13 앱 버전 |
| 13 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `opening.js?v=` · `opening.css?v=` | `1.4.0` | 13 앱 버전 |
| 14 앱·14 가이드 pill | `v1.3.1` | 14 앱 버전 |
| 14 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `opening.js?v=` · `opening.css?v=` | `1.3.1` | 14 앱 버전 |
| 15 앱·15 가이드 pill | `v1.38.0` | 15 앱 버전 |
| 15 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `units.js?v=` · `engine.js?v=` · `toon.js?v=` · `monomint-opening.js?v=` | `1.38.0` | 15 앱 버전(`units.js`·`engine.js`의 `VERSION`과 같게) |
| 16 앱·16 가이드 pill | `v2.16.0` | 16 앱 버전 |
| 16 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `art.js?v=` · `cards-data.js?v=` · `cards.js?v=` · `battle.js?v=` | `2.2.0` | 16 앱 버전(`cards.js`·`game.js`의 `VERSION`과 같게) |
| 17 앱·17 가이드 pill | `v2.1.0` | 17 앱 버전 |
| 17 `style.css?v=` · `i18n.js?v=` · `art.js?v=` · `audio.js?v=` · `game.js?v=` · `opening.js?v=` · `opening.css?v=` | `2.1.0` | 17 앱 버전 |
| 19 앱·19 가이드 pill | `v2.2.0` | 19 앱 버전 |
| 19 `style.css?v=` · `game.js?v=` · `i18n.js?v=` · `ui.js?v=` · `fx`·`habit`·`collection`·`jigsaw`·`journey`·`share`·`comfort`·`growth`(`.js`·`.css`)`?v=` | `2.2.0` | 19 앱 버전 |
| 19 `engine.js?v=` | `1.1.0` | 이 파일의 `VERSION` |
| 19·20 `assets/mm-grid.js?v=` | `1.0.1` | 이 파일의 `VERSION` |
| 01·19·20 `assets/feel.js?v=` | `1.0.0` | 공용 손맛 파일 |
| 20 앱·20 가이드 pill | `v1.17.0` | 20 앱 버전 |
| 20 `style.css?v=` · `game.js?v=` · `i18n.js?v=` · `engine.js?v=` · `chars.js?v=` · `extra.css?v=` · `fx.js?v=` · `album.js?v=` · `share.js?v=` · 가이드 `guide-i18n.js?v=` | `1.17.0` | 20 앱 버전(`game.js`의 `VER`와 같게, `mm-grid.js?v=`는 19와 같은 값) |
| 21 앱·21 가이드 pill | `v1.3.0` | 21 앱 버전 |
| 21 `style.css?v=` · `i18n.js?v=` · `engine.js?v=` · `chars.js?v=` · `game.js?v=` | `1.3.0` | 21 앱 버전 |
| 18 앱·18 가이드 pill | `v1.1.0` | 18 앱 버전 |
| 18 `style.css?v=` · `game.js?v=` · `audio.js?v=` · `i18n.js?v=` · `engine.js?v=` · `opening.js?v=` · `opening.css?v=` | `1.1.0` | 18 앱 버전(`engine.js`의 `VERSION`과 같게) |
| 22 앱·22 가이드 pill, 22 `style.css?v=` · `engine.js?v=` · `art.js?v=` · `game.js?v=` | `v2.0.0` · `2.0.0` | 22 앱 버전 |
| 23 모찌 배달 앱·가이드 pill | `v0.4.1` | 23 앱 버전 |
| 23 모찌 배달 `style.css?v=` · `i18n.js?v=` · `audio.js?v=` · `opening.js?v=` · `physics.js?v=` · `levels.js?v=` · `game.js?v=` | `0.4.1` | 23 앱 버전 |

- **포털 pill = 사이트 버전, 앱·가이드 pill = 그 앱의 버전, 공용 `assets/*.css`·`assets/i18n.js`의 `?v=` = 그 파일을 마지막으로 바꾼 버전.**
- 앱을 고치면 그 앱 버전과 `apps/<폴더>/CHANGELOG.md` 절 제목을 함께 올리고, 사이트 공통(포털·`brand.css`)을 고치면 사이트 버전을 올린다. 루트 `CHANGELOG.md`는 사이트 공통 변경만 쓴다.
- **같은 페이지의 pill과 그 페이지가 부르는 앱 파일 `?v=`는 같은 값이어야 한다** — 앱 파일이 바뀐 회차에 `?v=`만 남겨 두면 폰이 예전 스크립트를 계속 본다(P1). 2026-12-13에 07(`1.1.0`→`1.1.1`)·08(`1.1.0`→`1.2.0`)·포털 `portal.css`(`1.9.2`→`1.9.3`)·01(`1.9.1`→`1.9.2`)을 맞췄다.
- `?v=`는 GitHub Pages의 10분 캐시를 뚫는 장치다. 올리지 않으면 폰이 예전 화면을 본다 — 이것도 P1. 화면 pill과 앱 폴더 `CHANGELOG.md` 절 제목이 다르면 P1.

## 5. 기준 개정 절차

기준을 통과했는데 사용자에게 결함이 보였다면, 그 기준이 틀렸다는 뜻이다. 다음 회차의 **첫 일**로 아래를 한다.

1. **원인 한 줄** — 어떤 결함이 어떤 기준을 빠져나갔는지.
2. **기준 한 줄 추가·수정** — 판정할 수 있는 문장으로. 숫자나 확인 방법이 들어가야 하고, "더 신경 쓴다"는 기준이 아니다.
3. **같은 날짜로 양쪽 반영** — 이 문서와 운영 기준표(`action.md`). 한쪽만 고치면 다음 회차가 다른 기준으로 검증한다.
4. **기록** — 아래 `## 변경 이력`에 `날짜 · 바뀐 기준 · 이유`.

- 기준을 **낮추는** 변경은 금지. 통과선을 완화해야 한다면 그것은 기준 문제가 아니라 제품 결정이므로 `CHANGELOG.md`에 근거를 남긴다. 새 결함 유형이 나오면 등급표에 줄을 추가하고, 기존 줄은 지우지 않는다.

## 6. 검사 명령

`python3` + `playwright`(chromium). 실행 환경에서 chromium이 `libnspr4.so`를 못 찾으면 `LD_LIBRARY_PATH`에 로컬 lib 디렉터리를 걸고 다시 실행한다.

### 6.1 열세 페이지가 200인가

```bash
for p in "" apps/01-orbit-merge/ apps/01-orbit-merge/guide.html \
         apps/03-five-sec/ apps/03-five-sec/guide.html \
         apps/04-quick-decision/ apps/04-quick-decision/guide.html \
         apps/07-sequence-memory/ apps/07-sequence-memory/guide.html \
         apps/08-dodge-rush/ apps/08-dodge-rush/guide.html \
         apps/09-mint-runner/ apps/09-mint-runner/guide.html \
         apps/10-perfect-circle/ apps/10-perfect-circle/guide.html \
         apps/11-chosung-speed/ apps/11-chosung-speed/guide.html \
         apps/12-odd-color/ apps/12-odd-color/guide.html \
         apps/13-perfect-tower/ apps/13-perfect-tower/guide.html \
         apps/14-perfect-moment/ apps/14-perfect-moment/guide.html \
         apps/15-samguk-march/ apps/15-samguk-march/guide.html \
         apps/16-card-album/ apps/16-card-album/guide.html \
         apps/18-signal-auction/ apps/18-signal-auction/guide.html \
         apps/19-queenraged/ apps/19-queenraged/guide.html \
         apps/20-pushover/ apps/20-pushover/guide.html \
         apps/21-cat-box/ apps/21-cat-box/guide.html \
         apps/23-mochi-drop/ apps/23-mochi-drop/guide.html \
         privacy.html terms.html; do
  printf "%-34s " "/$p"
  curl -s -o /dev/null -w "%{http_code}\n" "https://monomint-lab.github.io/Monomint.Web-Arcade/$p"
done
```

### 6.2 콘솔 에러·가로 스크롤 (해상도 매트릭스)

```python
from playwright.sync_api import sync_playwright

BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"
PAGES = ["", "apps/01-orbit-merge/", "apps/01-orbit-merge/guide.html",
         "apps/03-five-sec/", "apps/04-quick-decision/"]

with sync_playwright() as p:
    browser = p.chromium.launch()
    for w, h in [(390, 844), (320, 640)]:
        ctx = browser.new_context(viewport={"width": w, "height": h})
        for path in PAGES:
            page = ctx.new_page()
            errs = []
            page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errs.append(str(e)))
            page.goto(BASE + path, wait_until="load")
            page.wait_for_timeout(1200)
            sw, cw = page.evaluate(
                "[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            print(f"{w}x{h} /{path:<32} scroll {sw}/{cw}  errs={len(errs)} {errs[:2]}")
    browser.close()
```

`scroll`의 두 숫자가 다르면 가로 스크롤 → P0. `errs`가 1 이상이면 콘솔 에러 → P0.

### 6.3 탭 영역 44px 미만 목록

```python
from playwright.sync_api import sync_playwright

BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"
PAGES = ["", "apps/01-orbit-merge/", "apps/01-orbit-merge/guide.html",
         "apps/03-five-sec/", "apps/04-quick-decision/"]
JS = """() => [...document.querySelectorAll('a,button,input,select,[role=button],[role=switch]')]
  .map(el => [el, el.getBoundingClientRect()])
  .filter(([el, r]) => r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44))
  .map(([el, r]) => [(el.id || el.className || el.tagName), +r.width.toFixed(1),
                     +r.height.toFixed(1), getComputedStyle(el, '::after').width])"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    for w, h in [(390, 844), (320, 640)]:
        ctx = browser.new_context(viewport={"width": w, "height": h})
        for path in PAGES:
            page = ctx.new_page()
            page.goto(BASE + path, wait_until="load")
            page.wait_for_timeout(800)
            for row in page.evaluate(JS):
                print(f"{w}px /{path or ''}  {row}")
    browser.close()
```

이 목록은 **후보다. 목록에 떴다고 전부 P1이 아니다.** 판정은 이렇게 한다.

| 후보 | 판정 |
| --- | --- |
| 버튼·링크·HUD의 히트 영역 높이 < 44px (아이콘 버튼은 폭도) | **P1** |
| `::after`가 44px 이상을 덮음 (예: 게임 HUD `#sound` 34px·`#statsBtn` 32px → `::after` 44px) | 통과 |
| 본문 문장 속 인라인 링크 (예: 가이드 문단 안 30×11) | 제외 |
| 글자 길이가 폭을 정하는 텍스트 링크·칩 (높이 ≥ 44) | 통과 |
| 소수점 차이(43.9 ≈ 44) | 반올림하지 말고 실제 rect로 판정 |

### 6.4 회귀값 (§2)

```python
from playwright.sync_api import sync_playwright

BASE = "https://monomint-lab.github.io/Monomint.Web-Arcade/"

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script("try { localStorage.removeItem('monomint.salary2027.v1'); } catch (e) {}")
    page = ctx.new_page()
    page.goto("https://monomint-lab.github.io/Monomint.Services/apps/02-salary-2027/", wait_until="load")
    page.get_by_role("button", name="월급", exact=True).click()
    amount = page.locator("#amount")
    amount.fill("300"); amount.press("Enter")          # 전체 선택 후 입력 → 300
    page.locator("#nontax").evaluate(                 # 비과세 0 (range는 타이핑 불가)
        "el => { el.value = '0'; el.dispatchEvent(new Event('input', {bubbles: true})); }")
    page.wait_for_timeout(300)
    print(page.locator("#amount").input_value(), page.locator("#nontax").input_value(),
          page.locator("#net2026").inner_text(), page.locator("#net2027").inner_text(),
          page.locator("#netDiffMonth").inner_text(), page.locator("#netDiffYear").inner_text())
    browser.close()
```

기대: `300 0 2,611,530 2,604,590 -6,940원 / 월 -83,280원 / 년`

`#amount`는 `fill()`로 바꿉니다. `press("Control+a")`는 **macOS Chromium에서 전체 선택이 아니라 줄 맨 앞으로 커서를 옮겨** 기본값 `4,500` 앞에 `300`이 붙어(`3004,500`) 월급 상한 2,500만 원으로 잘리고, `16,196,630 / 16,183,050`이 나옵니다(2026-12-11 맥미니 실행).

### 6.4b 언어 — 한국어 기본과 `?lang=en`

사이트는 **접속자의 언어**로 답한다: `?lang=ko|en` > `localStorage('monomint.lang')` > `navigator.language`(`ko*`면 한국어, 그 밖은 영어). 그래서 검사는 두 갈래 모두 한다.

| 갈래 | 조건 | 통과 |
| --- | --- | --- |
| 한국어(기본) | Playwright 컨텍스트 `locale="ko-KR"`, 언어 파라미터 없음 | §2 회귀값·§6.5·§6.6의 한국어 문구가 **글자 단위로 그대로**, `<html lang="ko">` |
| 영어 | `?lang=en` | `<html lang="en">`, 390·320·1280에서 콘솔 0·가로 스크롤 0, 탭<44 0, 01 `#startBtn`="Start"·03 `#startBtn`="Start" |

- **로케일을 고정하지 않은 Chromium은 `en-US`**다. `locale`을 안 걸면 한국어 회귀 검사가 영어 화면을 읽어 실패한다 — 이건 사이트 결함이 아니라 검사 절차의 문제이므로 모든 한국어 컨텍스트에 `locale="ko-KR"`을 건다.
- 영어 화면에 한글이 남아 있으면 **WARN**으로 위치·문구를 찍는다(사전에서 빠진 키 = 그 자리는 한국어 마크업 그대로). 새 문자열을 넣을 때 사전 등록을 잊는 구멍을 이 줄이 막는다.
- 언어를 바꿔도 **저장값·진행 중인 판·입력한 글은 그대로**여야 한다(P0). 바꾸는 것은 화면 문구뿐이다.

### 6.5 04 도구가 실제로 도는가

```python
# …/apps/04-quick-decision/ 을 열고 #tab-coin → #actionBtn 클릭, 1.6초 뒤
# window.quickDecisionSnapshot().last 와 #resultText 가 앞면/뒷면인지 본다.
```

`python3 tools/qa.py`의 `QUICKDECISION coin` 줄이 이 검사다. 정적 껍데기만 있고 스크립트가 없는 앱(2026-12-10 `v1.0.0`이 그랬다)은 이 검사에서 FAIL한다.

### 6.6 05 프롬프트 조립기가 실제로 조립하는가 — 도구함으로 이전

```python
# …/apps/05-prompt-builder/ 을 열고 [data-preset="meeting"] → #copyBtn 클릭
# #preview 가 '## 역할'로 시작하고 '## 할 일'·'## 지킬 것'을 담는지,
# #qualityCount 가 '5칸 중 5칸', #qualityWarn 이 '[ ] 자리가 1개'인지,
# 복사 뒤 #toast 가 '복사했어요'인지 본다.
```

`python3 tools/qa.py`의 `PROMPTBUILDER preset` 줄이 이 검사다. 2026-12-11에 앱이 도구함으로 옮겨지면서 검사도 `Monomint.Services/tools/qa.py`로 따라갔다(같은 이름의 줄). 이 사이트의 `qa.py`에는 이 검사가 없다.

### 6.7 01 결과 패널의 카드가 화면 안에 있는가

```python
# …/apps/01-orbit-merge/?mode=daily 를 390·320에서 열고, #oscrOver 를 잠깐
# 보이게 한 뒤(저장값 없음) .over-tools·#copyScoreBtn·.over-merge 를 잰다.
```

`python3 tools/qa.py`의 `RESULTCARD 01` 줄이 이 검사다. 확인하는 것: 카드와 패널이 **`.stage` 사각형 안**에 있고(한 번 `.stage` 끝에 붙어 `overflow:hidden`에 잘린 적이 있다 — DOM에는 있는데 화면에는 없던 상태), 결과 패널이 **안쪽 스크롤 없이** 다 들어가며, 복사 버튼이 44px 이상이고, 합성 표 칸이 **6개**이며 어느 칸도 **글자가 잘리지 않을 것**(`scrollWidth > clientWidth` 0). 320px에서 표가 3×2로 접히는 것도 이 검사가 잡는다. 2027-01-02(01 v1.20.2)부터는 **패널 자신의 스크롤**(`#oscrOver .panel` 의 `scrollHeight − clientHeight`)을 잰다 — 그전에는 바깥 `#oscrOver` 만 재서, 패널이 127px(320×640)·147px(375×667) 안쪽으로 스크롤하던 것을 놓쳤다.

### 6.8 옛 02·05 주소가 404가 아닌가 (2026-12-11 신설)

```bash
for p in apps/02-salary-2027/ apps/02-salary-2027/guide.html \
         apps/05-prompt-builder/ apps/05-prompt-builder/guide.html; do
  printf "%-38s " "$p"
  curl -s -o /tmp/b -w "%{http_code} " "https://monomint-lab.github.io/Monomint.Web-Arcade/$p"
  grep -c 'Monomint.Services' /tmp/b
done
```

통과: **네 주소 모두 200**이고, 본문에 새 주소(`https://monomint-lab.github.io/Monomint.Services/apps/...`)가 들어 있으며 `rel="canonical"`이 그 새 주소를 가리킨다. `python3 tools/qa.py`의 `LEGACY 02/05 moved` 줄이 이 검사다. 스텁은 `noindex,follow`라 자기 자신은 색인되지 않고, `meta refresh` + `location.replace`로 새 주소로 넘긴다.

### 6.9 포털 카드가 같은 폭이고, 카드 안에서 잘리지 않는가 (2026-12-11 신설)

```python
# 포털 / 을 320·390·600·720·900·1024·1280 에서 열고 카드마다 잰다.
# ① 같은 줄(.card 의 top)에 있는 카드의 너비 차이 ≤ 1px
# ② .card-main·.card-aux·.card-guide·.card-daily·.cta·.tags·.state·.soon-badge 의
#    left ≥ 카드 left−1, right ≤ 카드 right+1
# ③ .card-guide / .card-daily 의 scrollWidth ≤ clientWidth+1 (알약 안 글자 잘림 0)
# ④ 한 카드의 .card-aux 안 두 알약 top 차이 ≤ 1px (한 줄 유지, 두 줄로 접힘 0)
```

`python3 tools/qa.py`의 `CARDS portal equal` 줄이 이 검사다. 배경: 데스크톱 3열이 `1.15fr 1.15fr .78fr`이어서 3번째 카드만 206px로 찌그러졌고, 하단 알약 두 개(`가이드·활용 예시` 134px + `바로 쓰기` 76px)가 카드 오른쪽에서 잘렸다. 지금은 600px부터 2열, 880px부터 3열 모두 `repeat(n, minmax(0, 1fr))`이라 같은 줄 카드 폭이 정확히 같고, 카드·알약에는 `min-width:0`이 걸려 있다. 카드 폭이 1px이라도 어긋나거나 알약 글자가 잘리면 FAIL한다.

### 6.10 순서 기억이 실제로 도는가 (2026-12-12 신설)

```python
# 07 페이지를 390×844 · ko-KR 로 열고 window.__seqmem 훅으로 상태를 읽는다.
# ① 시작하기 → phase 'show' → 3.5초 안에 'input', sequence 길이 3
# ② setSequence([0,4,8]) 로 순서를 주입하고 그대로 탭 → level 2, 다시 'show'
# ③ 2단계 input에서 틀린 칸 1회 → phase 'retry'(레벨 그대로),
#    같은 순서 재점등 뒤 또 틀리면 phase 'over' + #resultOverlay 표시
# ④ localStorage['monomint.seqmem.v1']에 best가 쓰이고, 새로고침 후 HUD 최고 유지
# ⑤ ?lang=en: H1 'Remember the order.' · #startBtn 'Start' · 결과 카드 'Reached level …'
# ⑥ prefers-reduced-motion: reduce 에서 점등 타일 transitionDuration이 모두 0s
# ⑦ 판 확장: difficultyAt(1·4·5·9·10·23·40) → 판 3·3·4·4·5·5·5,
#    순서 길이 3·6·7·11·12·25·25, 점등 460→300ms 바닥
# ⑧ setGrid(4)·setGrid(5) 뒤 390·320에서 타일 최소 44px·판/문서 가로 넘침 0
# ⑨ v1.5.0 오프닝: 첫 진입에 #opening 표시(타일 25·빛가루 22·스크롤 잠금) → #openSkip으로 닫으면
#    같은 세션 새로고침에 다시 뜨지 않음, ?lang=en · reduced-motion에서도 수납·모션 정지
# ⑩ v1.5.0 소리 가드: 손대기 전 AudioContext 0회, 저장된 음소거(muted=true)면 시작·탭을 해도 AudioContext 0회
```

`python3 tools/qa.py`의 `SEQMEM sequence` 줄이 이 검사다. 게임이 스크립트 없이도 화면만 떠 있는 상태로 통과하지 않도록, 레벨 진행·재시도·종료·저장·영어·모션·판 확장을 한 번에 잰다. 훅 `window.__seqmem`(phase·level·sequence·best·tap·setSequence·grid·tileCount·difficultyAt·setGrid)은 화면에 노출하지 않는다.

### 6.11 닷지 러시가 실제로 도는가 (2026-12-12 신설)

```python
# 08 페이지를 390×844 · ko-KR 로 열고 window.__dodgerush 훅으로 상태를 읽는다.
# ① 시작하기 → state 'countdown' → 3.5초 안에 'run', lane 1(가운데)
# ② 보드 왼쪽 1/6 탭 → lane 0, 오른쪽 5/6 탭 → lane 2
# ③ spawn(lane, 0)(실드 없음) → 2.5초 안에 'over' + #ovResult 표시
# ④ 다시 시작 후 tick(10000) → seconds ≈ 10, score > 90, HUD 속도 '2'
# ⑤ blur → 'paused'에서 0.4초를 기다려도 seconds 불변, 계속하기 → 'run'에서 점프 ≤ 0.5초
# ⑥ spawn() 100회: 매번 1~2차선·중복 없음·2차선은 인접·같은 조합 3연속 0
# ⑦ localStorage['monomint.dodgerush.v1']에 best가 쓰이고, 새로고침 후 HUD 최고 유지
# ⑧ 화면: 별 24개 이상·선체 SVG·원근 그리드 레이어가 있고, 콤보 칩은 시작 전 꺼져 있다
# ⑨ drop('orb') 두 번 → combo 1→2, #comboChip 표시·'×2', drop('shield') → 보유
# ⑩ v1.5.0 오프닝: 첫 진입에 #opening 표시(별빛 28·스크롤 잠금·Tab 가둠) → #openSkip으로 닫으면
#    같은 세션 새로고침에 다시 뜨지 않음, ?lang=en · reduced-motion에서도 수납·모션 정지
# ⑪ v1.5.0 소리 가드: 손대기 전 AudioContext 0회, 저장된 음소거(muted=true)면 시작·탭을 해도 AudioContext 0회
```

`python3 tools/qa.py`의 `DODGE rush` 줄이 이 검사다. 타이밍 게임이라 실제 10초를 기다리지 않고 `tick(ms)`으로 시간만 앞으로 돌린다(충돌 판정은 건너뛰므로 점수·속도·스폰만 잰다). 일시정지는 `dt` 상한 50ms와 함께 "경과 시간이 튀지 않는가"로 확인한다. 훅 `window.__dodgerush`에 `drop(kind, lane, dy)`·`combo`·`orbs`·`shield`를 더해 아이템 획득과 콤보 표시를 실제로 잰다.

### 6.12 민트 러너 오프닝·소리 가드 (2026-12-31 v1.2.0 신설)

```python
# 09 페이지를 390×844 · ko-KR 로 열고 window.RunnerOpening · window.__runner 훅으로 읽는다.
# ① 첫 진입: #opening 전체 화면(390×844) 표시 · 별 64·반딧불 22·구름 6·나무 9 · 루프 진행(t 증가)
#    · html.rn-open-lock 스크롤 잠금 · .app inert · 버튼 시작하기/건너뛰기 44px 이상
# ② 건너뛰기 → 오프닝 닫힘·잠금 해제·inert 해제 → 게임은 idle 유지(기존 RUNNER 스모크 진행)
# ③ 새 방문 + 다시 안 보기 + 시작하기 → 바로 첫 판(run) · BGM on · AudioContext 정확히 1회(클릭 안)
#    · localStorage monomint.runner.open = '0' · 새로고침 뒤 오프닝 숨김
# ④ 손대기 전 AudioContext 0회 · 저장된 음소거(muted:true)면 시작·점프·코인·충돌을 거쳐도 0회, bgm false
# ⑤ reduced-motion: 오프닝은 뜨되 루프(alive) 꺼짐 · ?lang=en: 제목 'Mint Runner'·Start·Skip, 한글 0
# ⑥ 실제 키보드: Tab/Shift+Tab이 오프닝 버튼 안에서만 돕니다. Esc는 건너뛰기. (도구 검증 스크립트에서 확인)
```

`python3 tools/qa.py`의 `RUNNER mint`(① ② + 기존 규칙 스모크)와 `RUNNER opening`(③④⑤) 줄이 이 검사다. 오프닝 전용 키 `monomint.runner.open`·`monomint.runner.opSess`는 게임 저장소 `monomint.runner.v1`(best·dist·plays·muted 4필드)와 따로 둔다.

### 6.13 초성 스피드가 실제로 도는가 · 오프닝·소리 가드 (2026-12-31 신설, 11 v1.2.0)

```python
# 11 페이지를 390×844 · ko-KR 로 열고 window.__chosung 훅으로 상태를 읽는다.
# ① 첫 진입에 #opening 표시(자모 카드 8·빛가루 20·스크롤 잠금·.app inert·버튼 44px)
#    → #openSkip으로 닫으면 잠금 해제, 같은 세션 새로고침에는 다시 뜨지 않음
# ② 시작하기 → 3·2·1 카운트 → 60초 판, 정답·오답·패스(−3초)·저장·한 판 더는 v1.1.0과 같다
# ③ 소리: 손대기 전 AudioContext 0회, 저장된 음소거(muted=true)면 시작·정답을 해도 AudioContext 0회
# ④ ?lang=en 오프닝은 영어(Chosung Speed 60 / Start / Skip), reduced-motion에서는 오프닝 모션 정지
```

`python3 tools/qa.py`의 `CHOSUNG speed` 줄이 이 검사다. 오프닝 뒤에 판이 실제로 시작되는지(건너뛰기·시작하기 두 길), 소리 가드(제스처 전·음소거 시 `AudioContext` 0회)를 함께 잰다. 훅 `window.__chosung`(state·left·score·combo·bgm·muted·setSeed·start·type·answer·pass·tick·reset)은 화면에 노출하지 않는다.

## 7. 배포 전 체크리스트

- [ ] 열세 페이지 200 (§6.1) + 옛 02·05 네 주소 200·새 주소 canonical (§6.8)
- [ ] 손댄 페이지 390·320에서 콘솔 0·가로 스크롤 0 (§6.2)
- [ ] 탭 44px 위반 0 (§6.3)
- [ ] 버전 pill·`?v=`·앱 `CHANGELOG.md` 절 제목 일치 (§4)
- [ ] 법적 문서·메타 설명의 광고 고지 = 실제 코드 상태 — `grep -rn "광고 없\|광고도 없\|코드를 넣지 않" privacy.html terms.html apps/ index.html` 0건
- [ ] 01 결과 패널 카드가 스테이지 안·스크롤 0·칸 잘림 0 (§6.7)
- [ ] 포털 카드 폭 균등(같은 줄 Δ≤1px)·카드 밖으로 나간 요소 0·알약 글자 잘림 0 (§6.9)
- [ ] 회귀값 일치 — 이제 도구함 `Monomint.Services/tools/qa.py`의 `CALC` 줄 (§2·§6.4)
- [ ] `canonical`·`og:url`·`og:image` 있음, 절대 주소가 `monomint-lab.github.io` 형태
- [ ] 한국어 기본 문구 그대로 + `?lang=en` 영어 모드 3해상도 통과 (§6.4b)
- [ ] 가이드 문구 = 실제 동작, `?mode=daily` 딥링크로 오늘의 챌린지 진입
- [ ] 푸시 후 라이브에서 한 번 더 (손댄 페이지만)

## 변경 이력

| 날짜 | 바뀐 기준 | 이유 |
| --- | --- | --- |
| 2026-12-09 | 최초 작성(v1.0) | 사이트 통일(v1.9.0) 이후 기준을 문서로 고정 |
| 2026-12-11 | 대상 11페이지 · 04 도구 동작 검사(§6.5) | `04-quick-decision`이 스크립트 없이도 QA를 통과했던 구멍을 막음 |
| 2026-12-11 | 대상 13페이지 · 05 조립 동작 검사(§6.6) | `05-prompt-builder` 합류. 프리셋·복사가 실제로 도는지 확인하는 검사를 추가 |
| 2026-12-11 | KO/EN 규격 추가 — §4 버전표, §6.4b 언어 검사 | 01·03·05가 `?lang=en`으로 영어를 답한다. 검사 컨텍스트에 `locale="ko-KR"`을 고정하지 않으면 기본 `en-US`가 영어 화면을 읽어 한국어 회귀가 무너지므로, 두 갈래 검사를 기준에 넣었다 |
| 2026-12-11 | §6.7 결과 패널 카드 검사(01 v1.9.1) | 자동 루프가 `.stage` 끝에 붙여 `overflow:hidden`에 가려진 블록을 결과 패널로 옮겼다. 같은 일이 다시 생기지 않도록 "스테이지 안·스크롤 0·글자 잘림 0"을 기준으로 넣었다 |
| 2026-12-11 | 대상 9페이지로 축소 · §6.8 옛 주소 검사 신설 | 게임과 도구를 분리해 02·05가 `Monomint.Services`로 옮겼다. 사이트맵·포털·검사에서 빼되, 이미 색인되고 공유된 옛 주소가 404가 되면 안 되므로 "200 + 새 주소 링크 + canonical"을 기준으로 넣었다 |
| 2026-12-12 | 대상 13페이지 · §6.10 순서 기억·§6.11 닷지 러시 검사 신설 | 게임 07·08이 붙어 화면만 뜨고 조작이 죽어도 통과하는 구멍을 막았다. 레벨 진행·재시도·종료·저장, 차선 이동·충돌·10초 건너뛰기·일시정지 시간 정지·스폰 규칙을 각각 잰다 |
| 2026-12-12 | §6.10 판 확장(3×3→4×4→5×5)·§6.11 콤보/비주얼 검사 추가 | 07 v1.1.0이 판을 넓히므로 390·320에서 칸 44px·가로 넘침 0을 재고, 08 v1.1.0이 CSS/SVG 무대로 바뀌었으므로 별·선체·원근 그리드와 `drop()`으로 콤보·실드 획득을 실제로 잰다 |
| 2026-12-13 | §4 버전표 현행화 · G2 죽은 id 검사(새 id 차단) · 광고 고지 일치 항목(P1) | pill과 `?v=`가 어긋난 채 배포된 페이지가 있었다(07·08은 앱 파일이 v1.1.0에 멈춰 있었고, 포털 `portal.css`는 1.9.2). 또 봇이 JS와 연결되지 않은 버튼·출력 요소를 계속 추가해 01에 죽은 UI가 쌓였다. 새 HTML에만 생긴 버튼·입력·출력 `id`가 JS·CSS·문서 어디서도 안 불리면 G2에서 커밋을 막고, 원래 있던 것은 경고로만 남긴다. 같은 날 라이브 합동 점검에서 `privacy.html`이 "광고 코드가 없다"고 적은 반면 13페이지 모두 AdSense 코드로 광고를 요청하는 것을 발견해, 법적 문서·메타 고지 검사도 P1 항목으로 넣었다 |
| 2026-12-11 | §6.9 포털 카드 균등 배분·잘림 검사(사이트 v1.9.2) | 3열이 `.78fr`로 3번째 카드를 찌그러뜨려 하단 알약이 잘렸는데도 기존 검사(콘솔·스크롤·탭 44px)는 통과했다. 카드 폭 차이와 카드 경계 밖으로 나간 요소·알약 글자 잘림을 기준으로 넣었다 |
| 2026-12-16 | §6.7에 01 점수 카드 버튼(`#cardBtn`) 검사 · PORTAL 01 검사 추가(01 v1.10.0) | 결과 패널에 「점수 카드 저장」이 복사 버튼 옆에 붙어 같은 기준(스테이지 안·44px·글자 잘림 0)으로 잰다. 공용 `assets/portal.js`가 `?portal=itch`에서 MonoMint 허브 링크·다른 게임 배너를 숨기고, 우리 사이트(인자 없음)에서는 그대로 두는지 390px에서 본다 |
| 2026-12-18 | 14 딱 맞는 순간 합류 · `MOMENT perfect` 검사 신설 | 새 게임 14가 화면만 뜨고 판정이 죽어도 통과하지 않도록, 실제 클릭 한 번 판정·칸 가장자리(안쪽 포함) 판정·콤보 배수 점수·일시정지 중 시간 정지·MISS 3번 종료와 저장·60초 종료·다시 하기를 390px에서 잰다 |
| 2026-12-18 | 15 삼국 대행진 합류 · `SAMGUK march` 검사 신설 | 새 게임 15가 화면만 뜨고 전투가 죽어도 통과하지 않도록, 도트 장수 23종이 그려지는지·편성 5칸·실제 출전 버튼 클릭으로 군량이 줄고 부대가 나가는지·일시정지 중 시간 정지·승리 시 별 저장·폭 390/320에서 버튼 44px·가로 넘침 0을 본다 |
| 2026-12-24 | `SAMGUK march`에 필살기 버튼 검사 추가(15 v1.4.0) | 대표 장수 필살기가 생겨, 게이지를 채운 뒤 「필살기」 버튼을 실제로 눌렀을 때 한 번 쓰이고 게이지가 비는지 본다 |
| 2026-12-31 | §6.13 초성 스피드 검사 신설(오프닝·소리 가드) · §4 11을 v1.2.0으로 | 11 v1.2.0이 첫 진입 오프닝과 Web Audio BGM을 더해, 건너뛰기·시작하기 두 길과 제스처 전·음소거 `AudioContext` 0회를 판정 기준으로 넣었다 |
| 2026-12-31 | 18 시그널 경매전 합류 · `AUCTION signal` 검사 신설(18 v1.1.0) | 첫 진입 전체 화면 오프닝(레이더·시그널 파동·글래스 카드·티커·스크롤 잠금·Tab 가둠·건너뛰기·다시 안 보기·reduced-motion 정지)과 오디오 가드(제스처 전·음소거 시 `AudioContext` 0개, 경매 시작과 함께 스윙 라운지 BGM 스케줄러 진행), 실제 버튼으로 입찰 확정→4장 공개→다음 라운드→결과 화면까지 390px에서 잰다 |
| 2027-01-02 | §6.7 결과 패널 검사를 **패널 자체의 스크롤**로 확장(01 v1.20.2) · 03 v1.4.1·23 v0.4.1 | 01 결과 패널이 320×640 에서 127px·375×667 에서 147px 안쪽 스크롤하며 「다음 판」·배너가 잘렸는데도 바깥 오버레이만 재서 통과했다. 03 오프닝 「건너뛰기」 38px(높이 ≤620)와 23 오프닝 「모은 별」 가림·결과 「기록 복사」 42px 도 함께 수리 |

---

이 문서는 `DESIGN.md`·`CHANGELOG.md`와 함께 갱신한다.
