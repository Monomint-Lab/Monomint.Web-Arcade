# 🧭 MonoMint 참고 소스 색인 — 목적 → 저장소 → 1줄 적용법

**읽는 사람**: 꼬망(피클) · 쪼꼬(메타 뮤즈) · 수박이(텔레그램 봇) 공용.
**쓰는 법**: 일이 생기면 아래 **목적 표**에서 한 줄 고르고, 저장소를 열어 그 줄의 "적용법"만 따른다. 목록을 통째로 읽지 않는다.
**확인일**: 2026-12-11 (GitHub API로 실존·★·라이선스 확인). ★는 인기 지표일 뿐, 고르는 기준은 "적용법"이다.
**값이 갈릴 때**: `Monomint.Web-Arcade/assets/brand.css`(코드) > `Monomint.Web-Arcade/DESIGN.md` > 이 문서.

- 원본(공개, 쪼꼬가 읽는 주소): https://monomint-lab.github.io/sources-index.md
- 이 파일은 그 **사본**이다 (수박이는 이 로컬 파일을 읽는다: `~/Monomint/Monomint.Web-Arcade/docs/sources-index.md`). 값이 갈리면 원본이 이긴다.
- 사람이 보는 해설·설치 상세: 노션 `📚 GitHub 참고 소스 · AI 스킬 아카이브`

---

## 1. 목적별 색인 (여기서 하나만 고른다)

### 🎨 디자인 / UI
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 새 화면의 색·타이포·버튼을 정할 때 | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 남의 DESIGN.md를 베끼지 말고 **우리 `DESIGN.md` 구조 점검용**으로만 읽는다 (134개 브랜드, 9섹션) |
| 화면 초안을 여러 안으로 뽑고 싶을 때 | [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills) | `stitch::generate-design` / `enhance-prompt`만 참고. **Stitch API 키+MCP 필요**해서 키 없으면 프롬프트 문법만 차용 |
| 코드에서 디자인 토큰을 뽑아 문서화할 때 | [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills) | `stitch::extract-design-md`의 추출 항목(색·타이포·간격·컴포넌트)을 우리 `DESIGN.md` 목차로 |
| 가이드·설명 페이지에 구조도/흐름도를 넣을 때 | [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) | 54종 중 하나를 골라 **자기완결 HTML+SVG 1파일**로. 그림자 금지·Mermaid 금지라 우리 룰과 같다. 외부 요청 0 유지 |

### ✅ QA / 검증
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 콘솔 에러·네트워크·LCP·접근성을 실브라우저로 볼 때 | [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) | `npm i chrome-devtools-mcp@latest -g` → `chrome-devtools navigate_page 1 --url <주소>` · `take_screenshot 1 --filePath x.png`. 스킬 `a11y-debugging`·`debug-optimize-lcp`를 G4 판정에 대응 |
| 배포 전 "실제 브라우저로 클릭" 검증 규격이 필요할 때 | [garrytan/gstack](https://github.com/garrytan/gstack) | `/qa` 절차(클릭·스크롤·에러 0)를 `tools/qa.py`가 이미 대신한다. 새 검증 항목만 참고 |
| 실패를 모아 한 번에 고치는 사이클을 정할 때 | [affaan-m/ECC](https://github.com/affaan-m/ECC) | plan → verify → remember 3단계만 차용. 결과는 `inbox.json`과 노션에 남긴다 |

### 🎮 게임 제작 / 검수
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 게임을 점검·조작 수리·피드백·튜토리얼 손볼 때 | [ndragun92/gamedev-craft](https://github.com/ndragun92/gamedev-craft) | 20종 중 `audit`·`controls`·`feedback`·`onboarding` 4종만 경량판으로 게임 저장소 `.claude/skills/gamedev-*`에 둔다(MIT). 화면 규격은 `frontend-design`, 버그 절차는 `debug-test-discipline`이 맡는다 |

### 🔎 트렌드 / 리서치
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 최근 30일 사람들 반응으로 주제·수요를 뽑을 때 | [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) | `/last30days <주제>`. Reddit·HN·Polymarket·GitHub는 키 없이 즉시, X·YouTube·TikTok·arXiv는 키 등록 후. 결과는 인용 1~2줄만 남긴다 |
| 경쟁 서비스의 동작을 근거와 함께 볼 때 | [morluto/rea](https://github.com/morluto/rea) | 공개 화면·요청만 관찰 → `docs/benchmark-<서비스>.md`에 관찰/추론/불명. **남의 코드·문구 복사 금지** |
| 저장소가 늘어 파일 재탐색이 토큰을 먹을 때 | [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) | 지도는 `Monomint.Web-Arcade/docs/repo-map.md` 표로 대신한다(EXTRACTED/INFERRED/AMBIGUOUS 표기만 차용) |

### 🧱 코딩 규율 / 패치
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 패치가 요청 밖 줄을 건드리지 않게 할 때 | [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) | Surgical Changes 1원칙: **요청 범위 밖 코드·CSS·주석 변경 0건** |
| 코드를 가장 짧게 쓰고 싶을 때 | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | 사다리 6단(존재해야 하나 → 이미 있나 → 표준 API → 설치된 의존성 → 한 줄 → 최소 구현). 검증·에러·보안·접근성은 안 깎는다 |
| 작업을 스펙·티켓으로 쪼갤 때 | [mattpocock/skills](https://github.com/mattpocock/skills) | `to-spec`(대화→스펙) · `to-tickets`(분해) · `code-review`(표준/스펙 2축)만 쓴다 |

### 🤖 자동화 / 에이전트
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 밤샘 자율 루프를 설계할 때 | [karpathy/autoresearch](https://github.com/karpathy/autoresearch) | 지시문 파일 1개 + 회차별 결과 표 = 우리 `inbox.json` + `autoloop.py`. GPU 학습 부분은 안 가져온다 |
| 지시 1줄 → 작업 분해 → 검증 → 푸시 | [ultraworkers/claw-code](https://github.com/ultraworkers/claw-code) | 우리 `inbox.json` 한 줄 명령이 이 파이프라인의 실물. 코드는 참고만(README가 "생산용 아님"이라 밝힘) |
| 저장소 6개를 병렬로 고칠 때 충돌 방지 | [stablyai/orca](https://github.com/stablyai/orca) | `git worktree add ../wt-<repo>`로 분리, 수박이는 한 번에 한 저장소만 active |
| 모델·도구를 플러그인처럼 갈아끼울 때 | [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) | `scripts/ai_ask.py` 폴백 순서·프로필 교체 사고방식만 차용 (developer preview) |
| 데스크톱에서 승인 게이트가 있는 AI 동료가 필요할 때 | [andrewyng/openworker](https://github.com/andrewyng/openworker) | 승인 게이트·세션 로그 UI를 참고. 설치하면 내 PC에서 도는 앱(오픈베타, Windows 미서명) |
| 팀 단위 상시 에이전트를 셀프호스팅할 때 | [yc-software/qm](https://github.com/yc-software/qm) | Node 24+Docker+Postgres 필요. 지금 단계에서는 **보류**(3인 체제에 과함) |

### 🎬 미디어
| 무엇을 할 때 | 저장소 | 1줄 적용법 |
| --- | --- | --- |
| 앱 소개 영상·릴스를 HTML로 결정적 렌더 | [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 실제 스크린샷 + `brand.css` 색 그대로. Apache-2.0 |
| 롱폼(인터뷰·강의)을 숏폼으로 자를 때 | [zhouxiaoka/autoclip](https://github.com/zhouxiaoka/autoclip) | 데스크톱 앱(Apple Silicon/Win) 또는 `claude mcp add autoclip -- uvx autoclip-mcp`(Python 3.10+·FFmpeg) |
| 더빙·TTS가 필요할 때 | [debpalash/VoiceStudio](https://github.com/debpalash/VoiceStudio) | **AGPL-3.0** — 데스크톱 도구로만. 우리 코드에 섞지 않는다 |

### 🗄 참고 / 보류 (지금은 쓰지 않는다)
| 무엇 | 저장소 | 왜 보류인가 |
| --- | --- | --- |
| Notion+Miro 대체 지식베이스 | [toeverything/AFFiNE](https://github.com/toeverything/AFFiNE) | 데스크톱 앱 중심, 라이선스가 NOASSERTION(backend 별도). 우리는 노션을 쓴다 |
| 생성형 UI 런타임 | [thesysdev/openui](https://github.com/thesysdev/openui) | React/Vue 런타임 전제. 우리는 정적 HTML이라 지금은 구조 참고만 |
| Lean 4 수학 형식화 | [anthropics/formal-math](https://github.com/anthropics/formal-math) | 수학 증명 검증용. 웹 제작과 무관 |
| 모델 검열·아부 성향 조정 | [p-e-w/heretic](https://github.com/p-e-w/heretic) | **저장소 아카이브됨(2026-11-28)** + VRAM 있는 로컬 GPU 필요. 쓰지 않는다 |

---

## 2. 고르는 규칙 3줄

1. **설치 없이 읽기 먼저**: 대부분은 저장소의 `SKILL.md`/`README.md` 한 장만 읽어도 규칙을 가져올 수 있다. 설치가 필요한 건 `chrome-devtools-mcp`(CLI), `autoclip`(영상), `stitch-skills`(API 키) 뿐이다.
2. **새 의존성 0 유지**: 우리 페이지는 외부 요청 0이 규칙이다. 도구는 **내 작업 환경에서만** 돌리고, 결과물(HTML/SVG/문구/표)만 저장소에 넣는다.
3. **라이선스 확인 3종**: AGPL(`VoiceStudio`, `heretic`)은 앱 코드에 섞지 않는다 · NOASSERTION(`AFFiNE`)은 일부만 MIT · 아카이브(`heretic`)는 쓰지 않는다. 나머지는 MIT/Apache-2.0.

## 3. 갱신 규칙

- 새 소스를 받으면 **이 파일의 목적 표에 한 줄** 추가하고, 같은 날 노션 `📚 GitHub 참고 소스 · AI 스킬 아카이브`에도 같은 줄을 넣는다. 두 곳이 갈리면 이 파일이 이긴다.
- 확인 날짜와 ★는 분기 1회, 또는 저장소가 아카이브/이전됐을 때만 갱신한다.
- 사본(`docs/sources-index.md`)은 이 파일을 그대로 복사한다. 손으로 고치지 않는다.
