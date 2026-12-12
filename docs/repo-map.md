# 🗺️ MonoMint 저장소 지도 (repo-map)

**읽는 사람**: 꼬망(피클) · 쪼꼬(메타 뮤즈) · 수박이(텔레그램 봇) 공용.
**쓰는 법**: 저장소를 열기 전에 아래 표에서 한 줄 고른다. 표를 통째로 읽지 않고, 필요한 행의 "핵심 파일"만 연다.
**확인일**: 2026-12-12(에이전트 분리 반영). 라이브 URL 6개 HTTP 200 확인, QA 명령은 각 저장소에 실제로 있는 파일 기준.
**값이 갈릴 때**: `Monomint.Web-Arcade/assets/brand.css`(코드) > `Monomint.Web-Arcade/DESIGN.md` > 이 문서.

## 1. 저장소 6개

| 저장소 | 역할 | 라이브 URL | QA 명령 | 핵심 파일 | 디자인 토큰 원본 |
| --- | --- | --- | --- | --- | --- |
| `Monomint-Lab/monomint-lab.github.io` | 루트 포털. 도구 카드 허브 + 뮤즈 브리지·피클 초대 페이지 | https://monomint-lab.github.io/ | `python3 tools/qa_root.py` (`--live`, `--json`) · `qa_muse_bridge.py` · `qa_pickle_invite.py` | `index.html`, `muse-bridge.html`(+`.tpl`, `tools/build_muse_bridge.py`로 생성), `pickle-invite.html`, `sources-index.md` | 없음(파일 인라인 `:root` — `--mint:#38f2c7`, `--bg:#060809`로 같은 값) |
| `Monomint-Lab/Monomint.Web-Arcade` | 미니게임 아케이드(이 체크아웃). 01 오빗 머지 · 03 5초 · 04 빠른 결정. 02·05는 Services로 이전해 리다이렉트 스텁 | https://monomint-lab.github.io/Monomint.Web-Arcade/ | `python3 tools/qa.py` (`--live`, `--json`) · `tools/itch_pack.py`(배포 묶음) | `index.html`, `apps/<번호>-<이름>/`, `DESIGN.md`, `QA.md`, `CHANGELOG.md`, `docs/` | **`assets/brand.css` (원본)** + `DESIGN.md` |
| `Monomint-Lab/Monomint.Services` | 도구함. 02 월급 실수령 비교기 · 05 AI 프롬프트 조립기 · 06 시험지 생성기(준비 중) | https://monomint-lab.github.io/Monomint.Services/ | `python3 tools/qa.py` (`--live`) | `index.html`, `apps/<번호>-<이름>/`, `i18n.js`, `assets/portal.css` | `assets/brand.css` (Web-Arcade와 같은 파일, md5 동일) |
| `Monomint-Lab/Monomint.Tools` | LeakFinder v2.0 — 고정비·구독 누수 진단 리포트 | https://monomint-lab.github.io/Monomint.Tools/ | `python3 tools/qa.py` (`--live`, 24개 검사) | `index.html`, `guide.html`, `app.js`, `style.css` | `assets/brand.css` (같은 파일) |
| `Monomint-Lab/Monomint.ReviewReply` | ClauseGuard v2.0 — 계약서 독소조항 안전 검토 | https://monomint-lab.github.io/Monomint.ReviewReply/ | `python3 tools/qa.py` (`--live`, 62개 검사) | `index.html`(단일 파일, 스타일 인라인), `README.md` | 없음(인라인 `:root` — `--mint:#38f2c7` 등 같은 값, 변수 이름만 짧음) |
| `Monomint-Lab/Monomint.ClipBrief` | "이 회의 얼마짜리?" — 회의 비용·실질 시급 계산기 | https://monomint-lab.github.io/Monomint.ClipBrief/ | `python3 tools/qa.py` (`--live`, `--json`, 21단계 스모크 · 타이머·초기화·프리셋·공유 링크·재방문 복원) | `index.html`(단일 파일, `--mm-*` 토큰 인라인) | 없음(`index.html` 인라인 `--mm-*`, 값은 brand.css와 같게 유지) |

## 2. 공통 규칙

- **호스팅**: 전부 GitHub Pages, `main` 브랜치 루트, `.nojekyll`. 서버·DB·로그인 없음. 정적 HTML/CSS/JS만.
- **검증 합격선**: 모든 페이지 HTTP 200 · 콘솔 에러 0 · 가로 스크롤 0(390·320·1280px) · 44px 미만 탭 0 · 버전 pill 일치. P0 위반은 배포 금지.
- **디자인 토큰**: 화면 색·버튼은 `brand.css`의 `--mm-*` 토큰과 `.mm-*` 클래스로만. 두 번째 포인트색·외부 웹폰트·프레임워크 금지(게임 안 금색·코어 등급색만 예외).
- **로컬 경로**: Web-Arcade는 이 체크아웃(`projects/web-arcade`), 나머지는 `~/.cache/monomint-repos/<저장소이름>`(봇이 clone·pull 해서 씀, `MONOMINT_REPO_CACHE`로 변경).
- **활성 저장소 전환**: `tools/monomint/repos.py`의 `KNOWN_REPOS` 별칭(`arcade`·`services`·`tools`·`review`·`clip`·`root`) 또는 `/repo owner/name`.

## 3. 어디를 고칠까

| 하려는 일 | 저장소 | 시작 파일 |
| --- | --- | --- |
| 게임 하나 추가·개선 | Web-Arcade | `apps/<번호>-<이름>/index.html` → `index.html` 카드 → `sitemap.xml` → `CHANGELOG.md` |
| 계산기·프롬프트 도구 추가 | Services | `apps/<번호>-<이름>/` → `index.html` 카드 |
| 색·버튼·카드 모양 바꾸기 | Web-Arcade(원본) → 나머지 복사 | `assets/brand.css` → `DESIGN.md` |
| 포털 도구 카드·문구 | root | `index.html`(KO/EN 사전 포함) |
| 봇이 쓸 참고 소스 찾기 | root / Web-Arcade `docs/` | `sources-index.md` |

## 4. 두 일꾼의 분리 — 수박이(클라우드 전담) · 올라마 보조 워커(로컬 전담)

같은 `tools/monomint/` 안에 있지만 **모델을 부르는 자리가 다르다**. 한 사람이 둘 다 돌려도 되고,
맥미니에서는 `launchd`로 따로 띄운다.

| 일꾼 | 하는 일 | 모델 | 시작 파일 |
| --- | --- | --- | --- |
| **수박이** (텔레그램 봇 + 자율 루프) | `/improve`·`/build`·QA·커밋, 큐 회전, 정기 보고 | **클라우드 무료 API만**(Groq·AI Studio×3·OpenRouter·Cloudflare·Z.ai). `autoloop.py`가 `cloud_only=True`로 부른다 | `tools/monomint/tg_bot.py`, `autoloop.py` |
| **올라마 보조 워커** | ① `check-links` 링크 상태 점검 ② `summarize` 3~5줄 요약 ③ `draft-quiz` StudyQuest 퀴즈 초안 ④ `audit-copy` 라이브 페이지 KO/EN 문구·SEO 메타 감수 ⑤ `draft-promo` 서비스 홍보 카피 초안 + **자율 순환(큐가 비면 스스로 다음 일)** | **로컬 Ollama만**. 서버·모델이 없으면 클라우드로 넘어가지 않고 그 작업을 `error`로 남긴다 | `tools/monomint/ollama_worker.py` |

- **자율 순환(auto_seed)** — `watch`는 `ollama_jobs.json`에 `pending`이 없으면 로테이션으로 다음 일을
  만든다: **① StudyQuest 단원별 `draft-quiz`(과목 5 × 학년대 4 = 20개) → ② 라이브 11페이지 `audit-copy`
  → ③ `draft-promo`(서비스 12종 × 해외/국내 교대) → ④ `check-links`(사이트맵)** → 다시 ①. 순서 커서는
  `ollama_seed.json`(큐 파일 옆, `.gitignore`)에 남아 재시작해도 이어진다. 끄기: `OLLAMA_WORKER_SEED=0`,
  `watch --no-seed`, 또는 `STOP` 파일. 한 번만 만들기: `python3 -m tools.monomint.ollama_worker seed`.
- **절대 멈추지 않게 하는 장치** — ① 일을 만들었으면 15초(`OLLAMA_WORKER_SEED_GAP`)만 쉬고 바로 다음
  회차로 간다. ② 연속 실패 3회부터 **backoff**(30분 → 60 → 120 … 최대 6시간)로 쉬어 올라마가 죽었을 때
  빈 작업을 쏟지 않는다(성공 한 번에 해제). ③ 대기 작업 상한 3건 — 큐가 무한히 자라지 않는다.
  ④ `ollama_out/` 파일 수 상한 400(`OLLAMA_WORKER_OUT_MAX`, 오래된 것부터 삭제).
- **코드 자동 반영** — `OLLAMA_WORKER_PULL`(기본 600초)마다 `git pull --ff-only origin main`을 하고,
  HEAD가 바뀌었으면 `os.execv`로 자기를 새 코드로 다시 띄운다(`--pull 0` 또는 `OLLAMA_WORKER_PULL=0`이면 끔).
  pull이 실패해도 워커는 계속 돈다(로컬 수정이 있는 맥미니 체크아웃에서 안전).

- **왜 나누나**: 16GB 맥미니의 소형 모델은 긴 JSON에서 깨지거나 같은 문장을 반복한다. 그런 실패가
  수박이의 배포 회차에 섞이면 QA·커밋까지 끌고 간다. 반대로 링크 점검·요약·퀴즈 초안은 로컬에서
  돌려도 충분하고, 클라우드 무료 한도를 아낀다.
- **결과는 검수용 파일로만** 남긴다: `tools/monomint/ollama_out/`(JSON + 마크다운, `.gitignore`).
  퀴즈 초안은 `{id, type, prompt, options, answerIndex, explain, rewatchAtSec}` — StudyQuest
  `QuizQuestion`과 같은 모양이고, **발행은 꼬망·쪼꼬가 검수한 뒤에 한다**. 감수 리포트는 규칙(모델 없이
  확정적으로 잡는 SEO·alt·오탈자)과 모델 지적을 `source`로 구분해 한 파일에 담고, 홍보 초안은
  채널·언어별로 나눠 붙여넣기 좋은 모양으로 남긴다.
- **큐**: `tools/monomint/ollama_jobs.json`(`pending`/`running`/`done`/`error`, `source`=manual/auto).
  꼬망·쪼꼬는 `enqueue`로 넣기만 하면 되고, 워커가 `run`/`watch`로 집어 간다. `STOP` 파일이 있으면 watch가 멈춘다.
  이 파일은 `.gitignore`라 **각 기계에 따로** 있다 — 맥미니가 도는 큐는 맥미니에서 `status`로 본다.
- **텔레그램 문구는 `tgfmt.py` 하나를 지난다** — `tg_bot._send`·`_tell`·`notify.send`가 보내기 전에
  🍉만 남기고 이모지를 지우며, 한 통(4096자)을 넘으면 **문단 → 줄 → 문장** 경계에서 나눠 보낸다.
  새 보고 문구를 만들 때 이모지를 넣어도 화면에는 나오지 않으니, 상태는 `[완료]`·`[실패]`·`[주의]`처럼
  텍스트로 쓰고 길이 제한은 신경 쓰지 않아도 된다(내용은 잘리지 않는다).

```bash
# 맥미니에서 올라마 워커만 따로 띄우기 — 저장소 루트에서 이 한 줄(로그 /tmp/ollama-worker.log)
cp tools/monomint/launchd/com.monomint.ollama-worker.plist ~/Library/LaunchAgents/ && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.monomint.ollama-worker.plist
```

- 끄기/재시작: `launchctl remove com.monomint.ollama-worker` / `launchctl kickstart -k gui/$(id -u)/com.monomint.ollama-worker`
- **지금 도는 워커를 새 코드로 바꾸는 순서**(자율 순환은 새 코드부터): `git pull --ff-only` →
  `launchctl kickstart -k gui/$(id -u)/com.monomint.ollama-worker` → `python3 -m tools.monomint.ollama_worker status`
  (자율 순환 켜짐·다음 quiz), `seed`로 첫 일을 바로 만들거나 그냥 두면 1분 안에 스스로 만든다.
  로그: `tail -n 40 /tmp/ollama-worker.log`.
- 수박이 쪽을 다시 로컬 폴백까지 허용하려면: `AUTOLOOP_ALLOW_LOCAL=1`(또는 `cli auto-loop --allow-local`).
  기본은 **클라우드 전담**이다(`router.ask(cloud_only=...)`, 전역 기본값은 `MONOMINT_CLOUD_ONLY`).
- 봇 전체(`/improve`·`/build`·`repo_agent`)까지 클라우드 전담으로 묶으려면 맥미니 `.env`에
  `MONOMINT_CLOUD_ONLY=1` 한 줄을 더한다(기본값은 꺼짐 — 코드·테스트의 예전 동작을 바꾸지 않기 위해).
