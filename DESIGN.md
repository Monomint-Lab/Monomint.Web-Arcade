---
name: "MonoMint"
description: "A calm, dark-minimal design system for MonoMint — a one-person Korean studio shipping a free browser mini-arcade every other day: deep charcoal, one mint accent, 1px hairlines, system fonts only."
---

# MonoMint 디자인 시스템

이 문서는 `assets/brand.css`(v1.9.1)를 사람이 읽고, **구글 Stitch 2.0에 그대로 넣을 수 있게** 옮긴 것입니다. 값이 문서와 코드에서 다르면 **코드가 이깁니다**. 새 화면은 이 문서의 토큰과 `.mm-*` 클래스로 짜고, Stitch가 뽑은 화면은 참고만 합니다.

## Overview

- **누구:** 1인 스튜디오. 이틀에 하나씩 새 앱(게임·계산기·가이드)을 올립니다.
- **약속:** 설치 없음, 회원가입 없음, 광고 없음, 서버 없음. 링크만 열면 바로 시작.
- **인상:** 다크 미니멀. 딥 차콜 바탕, 오프화이트 글자, 민트 하나. 사진·일러스트 없이 글자와 1px 선으로 만듭니다.
- **금지:** 라이트 모드, 두 번째 포인트색, 외부 웹폰트, 프레임워크, 과한 그림자·그라데이션, 장식용 반복 애니메이션.

## Colors

색은 **하나만** 씁니다. 민트 = 브랜드·주 액션·"해냈다". 코랄 = 줄었다·경고. 금색은 **게임 안에서만** 쓰는 기능 연출색입니다(코어 폭발·FEVER·NEW BEST·일일 완료). 게임의 코어 1~6등급 팔레트도 같은 이유로 예외입니다 — 등급이 한눈에 갈리는 것이 브랜드 통일보다 우선합니다.

표면은 밝기를 올리는 대신 **1px 헤어라인**(`rgba(255,255,255,.085)`)과 아주 옅은 흰 그라데이션 카드로 구분합니다. 그림자는 민트 버튼의 글로우 하나뿐입니다.

```yaml
colors:
  --mm-bg: "#060809"          # 바탕, 딥 차콜
  --mm-bg-2: "#0b0f10"        # 패널·시트 바탕
  --mm-ink: "#f0f4f2"         # 제목·본문 글자
  --mm-dim: "#7f8a87"         # 캡션·보조 글자
  --mm-soft: "#b6c1be"        # 한 단계 밝은 보조 글자
  --mm-mint: "#38f2c7"        # 유일한 포인트색 · 주 버튼 · 링크 강조
  --mm-mint-deep: "#2ee6b8"   # 민트 그라데이션 끝
  --mm-mint-dim: "#1fcfa6"    # 민트 그라데이션 중간
  --mm-mint-ink: "#04120e"    # 민트 바탕 위 글자
  --mm-coral: "#ff7a6b"       # 감소·위험
  --mm-coral-ink: "#ff9b8e"   # 감소 수치 글자
  --mm-line: "rgba(255,255,255,.085)"   # 기본 헤어라인
  --mm-line-2: "rgba(255,255,255,.15)"  # 버튼·링크 테두리
  --mm-card: "linear-gradient(172deg, rgba(255,255,255,.045), rgba(255,255,255,.008))"
  game-gold: "#ffd76a"        # 게임 기능색 전용, 문서·포털에서는 쓰지 않음
```

- 민트 위 글자는 항상 `--mm-mint-ink`. 흰 글자를 얹지 않습니다.
- 민트 채움은 화면당 **주 액션 하나**만. 보조 액션은 고스트(투명 + 헤어라인) 또는 민트 외곽선.
- 바탕 위 본문 글자는 4.5:1 이상을 지킵니다(가장 흐린 푸터 안내 5.6:1, 민트 버튼 글자 13.4:1).
- 포털·문서 상단에 아주 옅은 민트 글로우 한 겹은 허용(`rgba(56,242,199,.10)` 이하). 두 겹 이상, 다른 색 글로우는 금지.

## Typography

**외부 웹폰트를 쓰지 않습니다.** 모든 페이지가 같은 시스템 폰트 스택이고, 폰트 파일을 내려받지 않으므로 첫 글자가 즉시 뜹니다. 제목은 800, 라벨·버튼은 700~800, 본문은 400입니다. 코드·수치는 모노 스택을 씁니다.

```yaml
typography:
  fontFamily: 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif'
  fontFamilyMono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  h1:  { fontSize: "clamp(30px, 8vw, 48px)",    fontWeight: 800, lineHeight: 1.14, letterSpacing: "-0.03em" }
  h2:  { fontSize: "clamp(18px, 4.6vw, 23px)",  fontWeight: 800, lineHeight: 1.32, letterSpacing: "-0.015em" }
  h3:  { fontSize: "clamp(14.5px, 3.6vw, 16.5px)", fontWeight: 800, lineHeight: 1.45, letterSpacing: "-0.01em" }
  body: { fontSize: "clamp(14px, 3.7vw, 15.5px)", fontWeight: 400, lineHeight: 1.72, letterSpacing: "0" }
  caption: { fontSize: "11.5px", fontWeight: 400, lineHeight: 1.5, letterSpacing: "0.02em" }
  lineHeightTight: 1.25
```

- 5단이 전부입니다. 새 크기를 만들지 말고 이 다섯 중에서 고릅니다.
- `--mm-lh-tight: 1.25`는 예약값입니다. 현재 제목 클래스는 각자 줄 높이를 가집니다(`.mm-h1` 1.14 · `.mm-h2` 1.32 · `.mm-h3` 1.45).
- `brand.css`는 `font-family`를 강제하지 않습니다. 페이지 CSS가 위 스택을 겁니다 — 새 페이지도 같은 스택을 복사하세요.
- 제목은 한국어 기준으로 자간을 조금 조입니다. 본문은 `word-break: keep-all`, `overflow-wrap: break-word`로 한국어 줄바꿈을 지킵니다.
- 영문 대문자 라벨(부제·상태)은 9.5~10px, `letter-spacing: .1~.16em`, `text-transform: uppercase`. 단, 11.5px 아래 본문 텍스트로 쓰지 않습니다.
- 숫자는 `font-variant-numeric: tabular-nums` — 버전 pill, 점수, 금액.

## Layout & spacing

한 열, 가운데 정렬. 문서형 페이지는 **880px**, 게임은 **560px**이 최대 폭입니다. 계산기(02)는 셸은 880px이지만 읽기 폭을 720px로 좁힙니다.

```yaml
layout:
  shell-max: 880px
  app-max: 720px      # 02 계산기 본문
  game-max: 560px
  page-pad: 18px      # 좌우, safe-area 더해서 사용
  page-pad-small: 14px # 380px 이하
  top-bar-min: 56px
  tap-target: 44px
```

- 좌우 패딩은 `calc(18px + env(safe-area-inset-left/right))`, 380px 이하에서 14px.
- 상·하는 `env(safe-area-inset-top/bottom)`을 상단 바·하단 도크·본문에 일관 적용. `viewport-fit=cover` 필수.
- 상단 바 안쪽 높이 56px(테두리 포함 57px). `sticky; top: 0`에 `blur(12px)` 반투명 배경(`rgba(6,8,9,.82)`).
- 섹션 사이는 24~48px. 카드 안은 18~20px. 4/8px 격자를 기본으로 하되, 위 값들을 우선합니다.
- 320px에서도 **가로 스크롤 0**. 표는 400px 이하에서 칸이 줄바꿈되게 하고, 카드 안쪽 스크롤을 만들지 않습니다.

## Page map

| 페이지 | 파일 | 최대 폭 | 셸 | pill |
| --- | --- | --- | --- | --- |
| 포털 | `index.html` | 880px | 상단 바 + 푸터, 카드 5장 동일 높이(96px CSS 아트·3줄 설명·칩 3개·한 줄 메타) | `v1.9.3` (사이트) |
| 01 게임 | `apps/01-orbit-merge/index.html` | 560px | 전체 화면, 플레이 중 상단 바 없음, 축약 푸터 | `v1.8.0` |
| 01 가이드 | `apps/01-orbit-merge/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터 | `v1.8.0` |
| 02 계산기 | `apps/02-salary-2027/index.html` | — | **이전** — `Monomint.Services`의 같은 경로로 넘기는 리다이렉트 스텁(내용은 그쪽 저장소) |
| 02 가이드 | `apps/02-salary-2027/guide.html` | — | **이전** — 도구함 가이드로 넘기는 리다이렉트 스텁 |
| 03 게임 | `apps/03-five-sec/index.html` | 560px | 전체 화면, 3·2·1·START 카운트다운, 플레이 중 상단 바 없음, 축약 푸터 | `v1.2.0` |
| 03 가이드 | `apps/03-five-sec/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터 | `v1.2.0` |
| 04 도구 | `apps/04-quick-decision/index.html` | 720px | 상단 바 + 본문 + 도크 + 푸터, 동전 선택지 입력·3D 동전/주사위·제비뽑기 감속 연출 | `v1.2.0` |
| 04 가이드 | `apps/04-quick-decision/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터 | `v1.2.0` |
| 05 조립기 | `apps/05-prompt-builder/index.html` | — | **이전** — `Monomint.Services`로 넘기는 리다이렉트 스텁 |
| 05 가이드 | `apps/05-prompt-builder/guide.html` | — | **이전** — 도구함 가이드로 넘기는 리다이렉트 스텁 |
| 07 게임 | `apps/07-sequence-memory/index.html` | 560px | 플로우 레이아웃, 판 3×3→4×4→5×5 확장, 하단 고정 도크, 축약 푸터 | `v1.1.1` |
| 07 가이드 | `apps/07-sequence-memory/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터 | `v1.1.1` |
| 08 게임 | `apps/08-dodge-rush/index.html` | 560px | 플로우 레이아웃, 네온 원근 무대(CSS/SVG), 3→4→5차선 스테이지, 보드 위 오버레이(시작·카운트다운·일시정지·결과), 축약 푸터 | `v1.2.0` |
| 08 가이드 | `apps/08-dodge-rush/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터 | `v1.2.0` |
| 09 게임 | `apps/09-mint-runner/index.html` | 560px | 플로우 레이아웃, Canvas 밤거리 러너 무대(4:3), 보드 아래 슬라이드·점프 버튼, 보드 위 오버레이(시작·카운트다운·일시정지·결과), 축약 푸터 | `v1.0.0` |
| 09 가이드 | `apps/09-mint-runner/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터 | `v1.0.0` |
| 10 게임 | `apps/10-perfect-circle/index.html` | 560px | 플로우 레이아웃, 스케치북 톤(크림 모눈종이·잉크·형광 분홍, 게임 고유 색), 1:1 Canvas 그리기 판, 판 위 시작 오버레이, 판 아래 결과 카드·도전장 버튼, 축약 푸터 | `v1.0.0` |
| 10 가이드 | `apps/10-perfect-circle/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터(소개 페이지는 MonoMint 공통 톤) | `v1.0.0` |
| 11 게임 | `apps/11-chosung-speed/index.html` | 560px | 플로우 레이아웃, 레트로 TV 퀴즈쇼 톤(남색 스튜디오·금색 문제 타일·전구 테두리·시안 시계·빨간 패스 부저, 게임 고유 색), 주제+초성 타일, 바로 아래 입력칸, 판 위 시작 오버레이, 판 아래 결과 카드·놓친 단어·도전장 버튼, 축약 푸터 | `v1.0.0` |
| 11 가이드 | `apps/11-chosung-speed/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터(소개 페이지는 MonoMint 공통 톤) | `v1.0.0` |
| 12 게임 | `apps/12-odd-color/index.html` | 560px | 플로우 레이아웃, 멤피스 팝 톤(크림 바탕·물방울과 사선 무늬·굵은 검정 테두리·딱딱한 오프셋 그림자·핑크/노랑/파랑, 게임 고유 색), 정사각 n×n 색 판(2×2→8×8), 판 위 시작 오버레이, 판 아래 결과 카드·도전장 버튼, 축약 푸터 | `v1.0.0` |
| 12 가이드 | `apps/12-odd-color/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터(소개 페이지는 MonoMint 공통 톤) | `v1.0.0` |
| 13 게임 | `apps/13-perfect-tower/index.html` | 520px | 플로우 레이아웃, 노을 글로우 톤(짙은 자두색 밤 바탕·복숭아→분홍 노을빛·둥근 유리 카드·빛나는 알약 버튼, 게임 고유 색), 3:4 캔버스 무대(높이에 따라 노을→보랏빛 저녁→별밤 하늘), 무대 위 시작 오버레이, 무대 아래 결과 카드·도전장 버튼, 축약 푸터 | `v1.0.0` |
| 13 가이드 | `apps/13-perfect-tower/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터(소개 페이지는 MonoMint 공통 톤) | `v1.0.0` |
| 14 게임 | `apps/14-perfect-moment/index.html` | 430px | 화면 전환 레이아웃(시작·플레이·결과 세 화면, 계획서 1218-11의 390px 예상 이미지 값 그대로), 밤 남색 톤(#10131F 바탕·민트 목표 칸과 주 버튼·노란 점과 콤보·분홍 하트, 게임 고유 색), 인라인 SVG 원(지름 280px·선 22px), 플레이 중 화면 전체가 탭 영역, 일시정지 오버레이, 축약 푸터에 pill | `v1.0.0` |
| 14 가이드 | `apps/14-perfect-moment/guide.html` | 880px | 상단 바 + 본문 + 도크 + 푸터(소개 페이지는 MonoMint 공통 톤) | `v1.0.0` |
| 15 게임 | `apps/15-samguk-march/index.html` | 430px | 화면 전환 레이아웃(시작·편성/도감·전투·결과, 작업 1218-24의 390px 예상 이미지 값 그대로), 한지 톤(#F3E6C8 바탕·먹색 글자·붉은 주 버튼, 나라 색 촉 초록·위 파랑·오 빨강은 카드 테두리에만, 게임 고유 색), 장수는 v1.3.0부터 96×68 고해상도 도트(2.5등신·진한 외곽선·재질별 3~4단 명암·기병은 말)를 캔버스에 도트 1칸 = 1 CSS px로 스무딩 없이, 카드는 몸 둘레 68×56 창만 보여 줌. 전장·시작 화면 그림·성벽도 1칸 격자로 다시 칠함(풀·흙길·바퀴 자국·명암 있는 나무, 벽돌마다 밝은 윗변·어두운 아랫변), 편은 발밑 고리(초록 내 편·빨강 적). 제목 위 세 나라 깃발 문장(SVG), 주 버튼은 밝은 윗변·눌리는 아랫변, 카드는 밝은 윗변과 발밑 바닥, 큰 장수 그림 아래 바닥 반사 | `v1.3.0` |
| 15 가이드 | `apps/15-samguk-march/guide.html` | 880px | 상단 바 + 본문(장수 능력치 표 23행, 좁은 화면은 표만 가로 스크롤) + 도크 + 푸터(MonoMint 공통 톤) | `v1.3.0` |
| 16 게임 | `apps/16-card-album/index.html` | 440px | 화면 전환 레이아웃(홈 지역 고르기·팩 개봉·바인더 앨범·카드 대결 편성·대결·미니게임·결과 + 카드 크게 보기·대결 결과 시트), v2.0.0부터 「밤의 카드 가게」 어두운 톤(Monomint.Skills DESIGN.md Mode A 바탕 #08090a·글자 회색 단계, 카드 금색 #e2c27a, 주 버튼은 화면마다 민트 #38f2c7 하나, 등급 테두리 6색은 게임 고유 색), 카드는 실물 트레이딩 카드 비율 63:88·둥근 모서리·종이 결·두께 그림자·등급별 포일과 손가락을 따르는 반사광, 그림은 `art.js`가 그리는 인라인 SVG(금박 판화풍), 효과는 transform/opacity/filter만·한 번에 입자 60개 이하·반복 장식 애니메이션 없음·`prefers-reduced-motion`이면 기울임과 비행 끔 | `v2.1.2` |
| 16 가이드 | `apps/16-card-album/guide.html` | 880px | 상단 바 + 본문(확률·판매 값 표, 속성·기술, 카드 대결, 지역별 카드 400장 목록은 접어 둠) + 도크 + 푸터(MonoMint 공통 톤) | `v2.1.2` |
| 18 게임 | `apps/18-signal-auction/index.html` | 430px | 화면 전환 레이아웃(시작·입찰·가리고 넘기기·공개·결과 + 일시정지 시트, 작업 1218-34 계획서의 390px 예상 이미지 그대로), 밤하늘 톤(#0F1530 남색 바탕·#F2F4FF 글자·호박 #FFC24B 주 버튼, 카드 4색 민트·코랄·라벤더·호박은 게임 고유 색), 신호탑·봇 얼굴은 인라인 SVG, 효과는 transform/opacity만(입찰 뒤집기·낙찰 카드 내려오기) | `v1.0.0` |
| 18 가이드 | `apps/18-signal-auction/guide.html` | 880px | 상단 바 + 본문(경매 규칙·점수표·봇 성격 표) + 도크 + 푸터(MonoMint 공통 톤) | `v1.0.0` |
| 개인정보처리방침 | `privacy.html` | 880px | 상단 바 + 본문 + 푸터 | `v1.9.1` (사이트) |
| 이용약관 | `terms.html` | 880px | 상단 바 + 본문 + 푸터 | `v1.9.1` (사이트) |

## Shapes & elevation

- 카드 `20px`, 주 버튼 `13px`, 칩·pill·navlink `999px`, 작은 배지 `10~12px`.
- 표면 구분은 헤어라인 + 옅은 카드 그라데이션. 드롭섀도 없음.
- 유일한 그림자: 주 버튼 `0 14px 32px -18px rgba(56,242,199,.9)`.
- 아이콘은 15~24px 선 아이콘. 채우기보다 `stroke` 1.7~2px, 둥근 끝.

## Shell

문서형 페이지가 같은 뼈대를 씁니다. 로드 순서는 `페이지 CSS → assets/brand.css`이고, 같은 선택자면 brand.css가 이깁니다. 페이지 파일에는 그 페이지의 레이아웃만 남깁니다.

| 클래스 | 쓰임 | 규칙 |
| --- | --- | --- |
| `.mm-top` / `.mm-top-in` | 문서형 페이지 상단 바 | sticky, 56px, blur, 하단 헤어라인. 안쪽은 880px 중앙 정렬 |
| `.mm-brand` / `.mm-mark` / `.mm-brand-txt` | 마크 24px + `MonoMint` + 부제(`NO.0X · NAME`, 포털은 `by Carpe.diem`) | 전체가 포털 링크, 탭 영역 44px. `Mono`는 흰색, `Mint`는 민트. 부제(`.mm-brand-txt i`)는 `text-transform: none`으로 원문 대소문자를 그대로 둔다(`by Carpe.diem`, 히어로 눈썹줄은 별도 규칙) |
| `.mm-pill` | 버전 표시 | 높이 24px, 10px/700, 대문자 자간 `.1em`, tabular-nums, 알약 |
| `.mm-navlink` (+`--mint`) | 상단 바 보조 링크 | 최소 44×44, 12px/700, 알약. 주 행동만 `--mint` |
| `.mm-btn` (+`--ghost`, `--chip`) | 주 버튼 | 민트 채움 + `--mm-mint-ink`, 최소 44px, 13.5px/800. 페이지당 주 버튼 하나 |
| `.mm-card` | 카드 | 20px 라운드, 헤어라인, 카드 그라데이션 |
| `.mm-foot` (+`--compact`) | 푸터 | 문구·순서 고정: `MonoMint — 100% 오리지널 코드 · 서버 없음 · 개인정보 수집 없음` + `LEGAL · CHANGELOG · GitHub · 포털`. 링크 44px |
| `.mm-foot-badge` | 포털 푸터의 검은망고 제휴 배지 | 링크·문구 아래 한 줄, 위 12px, 가운데. 원본 200×52 SVG를 `display:block`으로 그대로 써 링크 히트 영역이 200×52(`/service/monomint?ref=monomint&src=badge`) |
| `.mm-dock` | 한 손 도크 | `sticky; bottom: 0`, 44px CTA 줄, `rgba(6,8,9,.96)` + blur. 페이지 끝에서는 흐름으로 돌아가 푸터를 가리지 않음 |

- **문서형 페이지**(포털·계산기·가이드): 상단 바 + 본문 + 푸터. 주요 CTA는 `.mm-dock`으로 엄지 위치에.
- **게임**: 플레이 중 상단 바 없음. 화면 전체가 게임이고 HUD만 둡니다. 시작 화면에만 마크 + `MonoMint` + `NO.01 · ORBIT MERGE` + 버전 pill을 두고, 푸터는 `.mm-foot--compact` 한 줄(`← MonoMint · 가이드·공략`).
- 새 앱은 `NO.0X` 번호와 이름을 부제에 넣고, 같은 셸 클래스를 그대로 씁니다.

## Motion

짧고 즉각적입니다. 색·테두리·투명도가 바뀌는 데 180ms면 충분하고, 면이 나타나는 전환만 250ms까지 씁니다. 장식용으로 반복되는 애니메이션은 없습니다.

```yaml
motion:
  state-change: { duration: 180ms, easing: ease }
  surface-enter: { duration: 250ms, easing: ease }
  press: "scale(.985)"   # 주 버튼 눌림
```

- 호버: 카드·버튼의 테두리가 밝아지고 배경이 한 단계 올라갑니다. 호버에만 있는 정보는 두지 않습니다.
- `prefers-reduced-motion: reduce`에서 전환을 끕니다. 게임은 자체 접근성 설정에서 같은 처리를 합니다.
- 게임 연출(코어 낙하·폭발·FEVER)은 콘텐츠입니다. 브랜드 모션과 섞지 말고 게임 캔버스 안에서만 움직입니다.

## One-hand rules

- 모든 링크·버튼 탭 영역 **최소 44×44px**. 그림을 키울 수 없는 HUD 아이콘은 `::after`로 탭 영역만 넓혀 레이아웃을 건드리지 않습니다.
- 주 CTA는 엄지 위치: 화면 아래 `.mm-dock`, 또는 패널 하단.
- 320px에서 가로 스크롤 0, 카드 안쪽 스크롤 0. 긴 표는 줄바꿈으로 풉니다.
- 폰에서 호버에만 있는 정보를 두지 않습니다. 호버는 보조일 뿐입니다.
- 포커스는 `outline: 2px solid rgba(56,242,199,.62); outline-offset: 2px`. `prefers-reduced-motion`과 게임의 접근성 설정에서 애니메이션·전환을 끕니다.

## Component recipes

카드 하나 + 주 버튼 하나 + 하단 도크. 마크업은 이 순서를 그대로 씁니다.

```html
<header class="mm-top">
  <div class="mm-top-in">
    <a class="mm-brand" href="../../">
      <svg class="mm-mark" viewBox="0 0 48 48" aria-hidden="true">…</svg>
      <span class="mm-brand-txt"><b>Mono<span>Mint</span></b><i>NO.03 · FIVE SEC</i></span>
    </a>
    <div class="mm-top-right">
      <span class="mm-pill">v1.0.0</span>
      <a class="mm-navlink" href="guide.html">가이드</a>
    </div>
  </div>
</header>

<main class="wrap">
  <section class="mm-card">
    <h2 class="mm-h2">제목</h2>
    <p class="mm-body">한 문장 설명.</p>
    <a class="mm-btn" href="#">계산해보기</a>
  </section>
</main>

<div class="mm-dock"><a class="mm-btn" href="#">지금 플레이</a></div>
<footer class="mm-foot">…</footer>
```

- **상태 칩:** 지난 기록은 무채색, 오늘 클리어·이번 주 7/7은 **민트 반전 칩**(민트 바탕 + `--mm-mint-ink`). 색이 하나뿐이라 "칠해졌다 = 오늘 했다"가 바로 읽힙니다.
- **숫자 강조:** 캡션 라벨(9~11.5px, `--mm-dim`) 위에 큰 값(제목 단 또는 h2), 단위는 작게. 값은 tabular-nums.
- **줄 높이:** 카드 안 문단은 1.72. 표 칸은 1.45~1.55로 좁혀 한 화면에 들어오게 합니다.
- **링크:** 본문 속 링크는 밝은 민트(`#9fe9d9`)와 밑줄. navlink·버튼과 섞지 않습니다.

## Accessibility

- 본문 대비 4.5:1 이상, 큰 제목 3:1 이상. 흐린 회색을 새로 만들지 말고 `--mm-dim`까지만 내려갑니다.
- 포커스 링은 민트 2px, offset 2px. `:focus-visible`에만 겁니다.
- 아이콘만 있는 버튼에는 `aria-label`. 장식 SVG는 `aria-hidden="true"`.
- `maximum-scale`을 막지 않습니다(핀치 줌 허용).
- 상태 변화(복사됨·오늘 완료)는 `aria-live="polite"`로 알립니다.

## Version rules

- **포털 pill = 사이트 버전** (지금 `v1.9.3`). `assets/portal.css?v=`와 `assets/brand.css?v=`도 사이트 버전.
- **앱·가이드 pill = 그 앱의 버전** (게임 `v1.8.0`, 02 앱 `v1.1.1`, 03 앱 `v1.0.2`, 04 도구 `v1.1.0`). 그 페이지의 `style.css`·`app.js`/`game.js` 쿼리도 같은 값.
- `brand.css`는 모든 페이지가 함께 쓰므로 항상 사이트 버전으로 부릅니다.
- 버전은 `vMAJOR.MINOR.PATCH`. 화면에 보이는 pill과 그 앱 폴더 `apps/<폴더>/CHANGELOG.md`의 절 제목이 같아야 합니다.

## Voice

- 짧은 한국어, 직설적. 과장·감탄·마케팅 형용사 없음.
- CTA는 동사로 시작: `지금 플레이`, `계산해보기`, `내 결과 복사`, `공유하기`, `자세히 보기`.
- 사실을 그대로: "설치도 회원가입도 없이 링크만 열면 바로 시작." / "한 손으로, 매일 쓰는 도구함."
- 숫자와 조건은 숨기지 않습니다. 계산 결과에는 기준(요율·가정)을 함께 적습니다.
- 영어는 라벨·상태·버전에만: `NO.01 · PLAYABLE`, `v1.9.1`, `LEGAL · CHANGELOG · GITHUB`.

## How to use with Stitch

1. Google Stitch 2.0에서 **Start with your design**을 엽니다.
2. 이 파일(`DESIGN.md`) 전체를 붙여넣습니다.
3. 플랫폼은 **Web**(가이드·계산기) 또는 **App**(게임·모바일 화면)을 고릅니다.
4. 모델 **3.1**로 생성합니다.
5. 나온 화면은 **참고용**입니다. 폰트·색·간격이 이 문서와 다르면 이 문서를 따르고, 구현은 이 저장소의 `.mm-*` 클래스로 다시 짭니다. Stitch가 제안하는 외부 폰트(Red Hat Display·Commissioner·Source Code Pro 등)와 임의의 표면색은 쓰지 않습니다.
6. 새 화면을 실제로 붙일 때: 페이지 CSS에는 레이아웃만, 색·타이포·셸은 `assets/brand.css`에서. 상단 바·푸터·도크는 기존 마크업을 복사합니다.

## Do / Don't

- **Do** 민트 하나, 헤어라인, 넉넉한 여백, 짧은 한국어.
- **Do** 카드 안에 텍스트를 먼저 넣고, 그림은 나중.
- **Don't** 두 번째 포인트색, 라이트 모드, 유리모피즘 카드, 큰 그림자.
- **Don't** 폰트 파일 추가, 아이콘 폰트, CSS 프레임워크.
- **Don't** 게임 기능색(금색·등급색)을 문서·포털로 가져오기.

---

이 문서는 `assets/brand.css`와 함께 갱신한다.
