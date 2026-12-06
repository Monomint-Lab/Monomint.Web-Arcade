# 웹 아케이드 · Web Arcade

설치도 회원가입도 없이 링크만 열면 바로 시작하는 **오리지널 HTML5 미니 아케이드**입니다.
매주 게임 한 개씩, 같은 규칙(무의존성·무수집·무광고)으로 추가됩니다.

- 라이브(포털): https://woong0327-debug.github.io/web-arcade/
- 1호 게임: **Orbit Merge** — https://woong0327-debug.github.io/web-arcade/apps/01-orbit-merge/

---

## 1. 게임: Orbit Merge (v1.0.2)

5칸 × 8줄 그리드에 코어를 떨어뜨려, **같은 숫자가 맞닿으면 한 단계 위 코어로 합성**되는 아케이드 퍼즐입니다.

### 조작
| 입력 | 동작 |
| --- | --- |
| 손가락으로 끌기 → 떼기 (모바일) | 칸을 고르고 코어 낙하 |
| 마우스로 끌기 → 클릭 해제 (데스크톱) | 같음 |
| `←` `→` / `A` `D` | 조준 칸 이동 |
| `Space` `Enter` `↓` | 코어 낙하 |
| `M` | 소리 켜기/끄기 |
| `R` | 즉시 재시작 |

### 조준 미리보기 (v1.0.2)
- 조준한 칸에 지금 코어가 **어느 줄에 떨어질지** 반투명 고스트 코어 + 점선 착지 링으로 미리 보여줍니다.
- 바로 아래(또는 같은 줄 옆 칸)에 같은 등급 코어가 있어 **떨어뜨리면 바로 합체**되는 자리에서는
  착지 칸과 합체 대상이 금빛으로 은은하게 빛나고, 지원 기기(iOS 제외 대부분의 Android)에서는 짧은 진동이 한 번 옵니다.
- 조준이 바뀔 때만 진동하므로 계속 울리지 않습니다.

### 일일 챌린지 (v1.0.2)
- 시작 화면의 **오늘의 챌린지** 버튼으로 하루 한 판, 모두 같은 시드의 코어 순서로 겨룹니다.
- 목표 점수(2,600~3,600점)는 날짜에서만 계산되어 서버 없이 오늘의 목표가 정해집니다.
- 결과는 `localStorage`에 날짜별로 저장하고, 목표를 달성하면 **연속 달성일**이 이어집니다.
- 플레이 중에는 HUD 왼쪽이 `SCORE / 목표`로 바뀌고, 목표를 넘는 순간 `목표 달성!` 연출과 효과음이 나옵니다.

### NEW BEST 연출 (v1.0.2)
- 기존 최고 점수(`best > 0`)를 플레이 중 처음 넘어서는 순간 `NEW BEST!` 배너 + 금빛 스파크 + 전용 효과음이 한 번 나옵니다.
- HUD의 BEST 값이 금색으로 바뀌며 살짝 튀는 애니메이션이 붙습니다(한 판당 1회).

### 규칙
- 조준한 칸의 맨 위에서 코어가 떨어지고, 바닥부터 쌓입니다.
- 같은 숫자가 **상하 또는 좌우로 맞닿으면** 즉시 1단계 위 코어로 합쳐집니다.
- 한 번의 낙하에서 연쇄가 이어지면 **CHAIN 콤보 배수**(최대 ×5)가 붙습니다.
- 합성으로 게이지가 차면 **FEVER 7초** — 점수 2배, 코어 광량 증가.
- **6 + 6** 이 만나면 두 코어가 폭발하며 큰 보너스(+600 × 배수)를 줍니다.
- 조준한 칸이 가득 차면 그 칸에는 떨어뜨릴 수 없습니다. **모든 칸이 가득 차면 게임 오버**.
- 최고 점수는 `localStorage`에만 저장됩니다(기기 밖으로 나가지 않음).

### 난이도 곡선 (v1.0.1)
- 낙하 코어는 1~4 등급. 점수 구간(0 / 800 / 2,000 / 4,000 / 7,000 / 11,000점)마다 3·4 등급 비중이 올라가고,
  구간 사이는 선형으로 섞여 급격한 점프 없이 부드럽게 어려워집니다.
- 가장 높은 칸이 천장 한 칸 앞까지 차면 1·2 등급 위주로 확률이 완화되어, 막판에도 되살릴 여지를 줍니다.
- 새 구간에 들어설 때 보드에 `PHASE N`이 뜨고 전용 효과음이 울립니다.
- 표시 점수: `10 × 1.55^(레벨-1) × 콤보배수` (FEVER 중 2배).

### 합체 연출 (v1.0.1)
- 합체 지점에서 등급 색상의 고리(충격파)가 퍼지고, 합체 코어가 탄성 있게 튀어오릅니다.
- 3연쇄 이상이면 합체 지점에 `×N COMBO`가 뜨고, HUD의 CHAIN 표시가 한 번 크게 튑니다.

---

## 2. 저장소 구조

```
web-arcade/
├─ index.html                     포털(런처) — 게임 카드 목록
├─ assets/portal.css              포털 스타일
├─ apps/01-orbit-merge/
│   ├─ index.html                 게임 마크업 · HUD · 오버레이
│   ├─ style.css                  화면 스타일(세이프 에어리어·반응형)
│   ├─ game.js                    게임 로직 · 렌더링 (Canvas 2D)
│   └─ audio.js                   Web Audio API 합성 효과음
├─ LEGAL.md                       저작권·개인정보·라이선스 고지
├─ CHANGELOG.md                   버전별 변경 내역
├─ LICENSE                        MIT
└─ .nojekyll                      GitHub Pages 정적 서빙
```

**파일을 나눈 이유**: 앞으로 매일 한 가지씩 개선할 때, 고칠 파일 하나만 열면 되도록
`마크업 / 스타일 / 로직 / 사운드`를 분리했습니다. 게임을 추가할 때는
`apps/02-…/` 폴더를 만들고 포털 `index.html`의 카드 한 장만 추가하면 됩니다.

---

## 3. 새 앱(Games) 추가 방법 (다음 날 작업용)

1. `apps/02-my-game/` 폴더 생성 → `index.html`, `style.css`, `game.js`, `audio.js` 복사 후 수정.
2. 포털 `index.html`의 `.grid` 안에 카드 한 장 복사·수정 (`href` 변경, NO.02 표기).
3. `CHANGELOG.md`에 버전과 변경 내역 추가 → `git commit` → `push`.

---

## 4. 배포

### GitHub Pages (현재 활성화)
`main` 브랜치 루트를 그대로 서빙합니다. `.nojekyll`이 있어 Jekyll 처리 없이 정적 파일만 올라갑니다.
설정 경로: `Settings → Pages → Build and deployment → Deploy from a branch → main / (root)`.

### Vercel로 연결 (권장: 프리뷰·커스텀 도메인)
1. https://vercel.com/new → GitHub 계정 연동 → `woong0327-debug/web-arcade` 선택.
2. Framework Preset: **Other**, Build Command: **비움**, Output Directory: **비움(루트)**.
3. Deploy → 이후 `main`에 push할 때마다 자동 배포.

### Cloudflare Pages로 연결
1. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
2. 저장소 선택 → Framework preset: **None**, Build command: **비움**, Build output directory: **`/`**.
3. Save and Deploy.

두 경우 모두 서버 코드가 없어 빌드 단계가 필요 없고, 정적 파일만으로 동작합니다.

---

## 5. 개발 메모

- **의존성 0**: npm 패키지, CDN, 외부 폰트/이미지/사운디드 파일을 쓰지 않습니다.
- **오프라인 동작**: 첫 로드 이후 네트워크 요청이 전혀 없습니다.
- **그래픽**: Canvas 2D 도형(다각형·원·그라디언트)으로만 그립니다.
- **사운드**: Web Audio API 오실레이터/노이즈 합성. 첫 터치에서 컨텍스트를 열고, 음소거 상태는 저장됩니다.
- **렌더링**: `requestAnimationFrame` + DPR 스케일링, `ResizeObserver`로 화면 회전·리사이즈 대응.
- **접근성**: 키보드 조작, `aria-label`/`aria-pressed`, `prefers-reduced-motion` 대응.

### 로컬 실행
```bash
python3 -m http.server 8000
# http://localhost:8000/apps/01-orbit-merge/
```
(`file://`로 열어도 동작하지만, 브라우저 정책상 로컬 서버 사용을 권장합니다.)

---

## 6. 개인정보

회원가입, 로그인, 쿠키, 분석 도구, 외부 요청이 **없습니다**.
`localStorage`에는 `orbitmerge.best`(최고 점수), `orbitmerge.muted`(음소거 여부),
`orbitmerge.daily`(오늘의 챌린지 클리어 여부), `orbitmerge.streak`(연속 달성일)만 저장됩니다.
자세한 내용은 [LEGAL.md](LEGAL.md).

## 7. 라이선스

MIT — [LICENSE](LICENSE). 코드·그래픽·사운드는 모두 이 저장소에서 새로 작성한 오리지널 결과물입니다.
