# CLAUDE.md — MonoMint 팀 규칙서 (Web Arcade)

이 파일은 맥미니 **Claude Code(🐹 햄찌)**가 이 저장소를 열자마자 읽는 팀 규칙서입니다.
모르는 것이 있으면 **이 파일 → `README.md` → `QA.md`·`DESIGN.md`·`docs/repo-map.md`** 순서로 확인하세요.
규칙이 서로 어긋나면 우선순위는 **`QA.md`(판정 기준) > 이 파일 > 일반 관행**입니다.

---

## 0. 시작 절차 (작업할 때마다)

```bash
git pull --rebase origin main      # 항상 최신 main에서 시작
gh auth status                     # GitHub 로그인 확인 (안 되어 있으면 gh auth login)
git status                         # 남의 변경이 없는지 확인
```

- 작업 트리가 더러우면 `git stash` 하거나 새 브랜치를 딴 뒤 손대지 않은 변경은 건드리지 않습니다.
- 커밋 전에 `git diff --stat`으로 실제로 바뀐 파일을 확인합니다.

## 1. 팀 구성

역할표 원본은 노션 `📣 뮤즈 ↔ 꼬망 협업 브릿지` ▶ 새 역할표, 저장소 쪽 사본은 [루트 CLAUDE.md §1](https://github.com/Monomint-Lab/monomint-lab.github.io/blob/main/CLAUDE.md)뿐입니다(SSOT — 여기에 전문을 복붙하지 않습니다). 이 저장소에 필요한 것만:

- **저장소 주인 🌸 소피3** — 게임 개발·스펙 카드·머지 후 포털 카드·sitemap 후처리.
- **🐹 햄찌(이 파일의 독자)** — 게이트만: CI·머지·충돌·실기기 QA. 기능 개발은 하지 않습니다.
- **🧠 꼬망** — 대표님 비서·전달자만. 대표님 결정이 필요한 일은 `[꼬망확인필요]` 1줄 → 꼬망이 21:00에 전달합니다(꼬망은 판단·머지하지 않음).

- 햄찌는 **한 번에 한 가지 일**을 끝까지: 구현 → 검증 → PR → 보고까지 스스로 마칩니다.
- `tools/monomint/`는 수박이(24시간 봇)의 운영 코드입니다. 봇의 일감은 봇이 집어 가므로, 햄찌가 같은 대상을 동시에 고치지 않도록 **작업 전 `tools/monomint/inbox.json`·`state.json`을 확인**합니다.

## 2. 사용자 호칭

- 사용자는 **`Carpe.diem` 님**입니다. 대화·커밋 본문·노션 기록 모두 이 호칭을 씁니다.
- GitHub는 조직 `Monomint-Lab`, 푸시 계정은 `woong0327-debug`(noreply 주소)입니다.

## 3. 모든 저장소 공통 절대 규칙

1. **`main` 직접 푸시 금지.** 기본은 브랜치 + PR입니다. 예외적으로 QA·테스트를 100% 통과한 경우에만 직접 푸시를 허용합니다. 검증을 통과하지 못한 커밋은 절대 올리지 않습니다.
2. **수익화 · 단순성 · 초보자 직관성 최우선.** 새 라이브러리·프레임워크·서버·계정 기능은 Carpe.diem 결정 없이 추가하지 않습니다(`[꼬망확인필요]` 1줄 → 꼬망이 21:00에 전달).
3. **외부 이미지 생성 금지.** 새 이미지 파일을 만들거나 받아 넣지 않고 **CSS·SVG**로 그립니다. 이미 있는 이미지·아이콘 재사용은 됩니다.
4. **비밀 금지.** API 키·토큰·`.env`·개인정보·실제 사용자 데이터는 커밋하지 않습니다. 예시는 `.env.example`에만.
5. **되돌릴 수 없는 일은 스스로 하지 않습니다.** 도메인·계정·결제·발행·삭제는 Carpe.diem 결정 후에(`[꼬망확인필요]` 1줄 → 꼬망이 21:00 묶음으로 전달, 꼬망은 판단하지 않음). CI 통과 PR의 머지·Pages 배포는 햄찌가 처리합니다.
6. **주소는 함부로 바꾸지 않습니다.** 기존 URL은 검색 색인·공유 링크 보존을 위해 남기고, 옮겨야 하면 이전 주소를 리다이렉트로 유지합니다.
7. **커밋 메시지는 저장소 기존 형식**을 따릅니다 — 한국어 + `feat(범위): …` / `fix(범위): …` / `docs: …`.
8. **버전 표기·CHANGELOG는 저장소 규칙대로 같은 커밋에서** 갱신합니다.
9. 검증 없이 "아마 될 것"이라고 보고하지 않습니다. 무엇을 어떻게 확인했는지 함께 적습니다.

## 4. 보고 / 확인이 필요할 때

- 노션의 **`뮤즈 작업 기록`** 페이지(`433e8ab3-314b-8104-8b55-c4bcd966a8d1`)에 **1~2줄** 남깁니다.
  - 사용자 지시로 시작한 일: `[Carpe.diem직접지시] …`
  - 판단이 필요해 멈춘 일: `[꼬망확인필요] …`
- 형식: `[태그] YYYY-MM-DD HH:MM · 저장소 · 한 일 → 다음 할 일`
- 그 페이지에 쓰는 도구가 없으면 **PR 본문에 같은 1줄**을 적습니다. 기록을 위해 새 노션 페이지·새 파일을 만들지 않습니다.

## 5. 작업 흐름

1. 지시를 읽고 **무엇을 왜** 하는지 한 줄로 정리합니다.
2. 브랜치를 땁니다 — `feat/<짧은-이름>`, `fix/<짧은-이름>`.
3. 구현합니다. 손댄 범위 밖 파일은 포맷·정리 목적으로도 건드리지 않습니다.
4. **저장소 검증 명령을 모두 통과**시킵니다(아래 §6).
5. 커밋 → PR(제목·본문에 무엇/왜/**검증 결과**).
6. 노션 1줄 보고(꼬망은 전달자라 따로 보고하지 않습니다). 일반 수정은 저장소별로 묶어 PR 1개로, `!긴급`·장애·보안만 즉시 PR.
7. 검증이 두 번 실패하면 되돌리고 **원인 1줄 + 막힌 지점**을 보고합니다. 같은 방법을 세 번 반복하지 않습니다.

---

## 6. 이 저장소 — `Monomint-Lab/Monomint.Web-Arcade`

**무엇:** MonoMint의 **게임만** 모은 정적 미니 아케이드. 설치·회원가입·서버 없이 링크만 열면 시작. GitHub Pages `main` 브랜치 루트 배포(`.nojekyll`), `https://monomint-lab.github.io/Monomint.Web-Arcade/`.

**앱 지도**
```
index.html                     포털 (KO/EN, 카드 5장)
apps/01-orbit-merge/           궤도 합체 게임 + guide.html
apps/02-salary-2027/           ⚠ 리다이렉트 스텁 (실제 앱은 Monomint.Services)
apps/03-five-sec/              5초 감각 챌린지 + guide.html
apps/04-quick-decision/        결정 도구(동전·주사위·제비뽑기) + guide.html
apps/05-prompt-builder/        ⚠ 리다이렉트 스텁 (실제 앱은 Monomint.Services)
apps/07-sequence-memory/       순서 기억 게임 + guide.html
apps/08-dodge-rush/            닷지 러시 게임 + guide.html
assets/brand.css · portal.css · legal.css · i18n.js
tools/qa.py                    배포 전 검증 (Playwright)
tools/monomint/                수박이 봇 운영 코드 (inbox.json 큐)
QA.md · DESIGN.md · CHANGELOG.md · sitemap.xml · privacy.html · terms.html
```

**푸시 전 필수 검증 (하나라도 실패하면 푸시 금지)**
```bash
python3 tools/qa.py           # 로컬 검증 — exit 0 통과 / 1 P0 위반 / 2 관찰 실패
python3 tools/qa.py --live    # 배포 후 라이브 확인 (sitemap 전체 200까지)
python3 tools/qa.py --json    # 결과를 기계용으로 볼 때
```

**이 저장소 고유 규칙**
- **판정은 `QA.md`를 따릅니다.** P0(라이브 404·5xx / 콘솔 에러 / 계산 결과 오류 / 게임 진입·조작 불가 / 딥링크 실패 / 가로 스크롤 / 320px 깨짐)가 하나라도 있으면 **배포 금지**. P1은 같은 회차 안에 고칩니다.
- **02·05 스텁을 지우지 않습니다.** 옛 주소는 Monomint.Services로 넘기는 리다이렉트이며 검색 색인의 자산입니다.
- **디자인은 `DESIGN.md` 토큰과 `assets/brand.css`의 `.mm-*` 클래스**로 짭니다. 금지: 라이트 모드, 두 번째 포인트색, 외부 웹폰트, 프레임워크, 과한 그림자·그라데이션, 장식용 반복 애니메이션.
- **버전은 같은 커밋에서**: 손댄 앱의 pill(`.mm-pill`)과 해당 `?v=` 쿼리(10분 캐시 무력화), `CHANGELOG.md` 절 제목을 함께 올립니다. 현재 값·규칙의 기준은 `QA.md` §4 표입니다. pill과 `?v=`·CHANGELOG가 어긋나면 P1.
- **새 게임·도구를 추가하면 함께 고칠 것**: 포털 카드, 게임의 `guide.html`, `sitemap.xml`, `assets/i18n.js` 또는 앱 `i18n.js`의 KO/EN 문구, `tools/qa.py`의 `PAGES` 목록.
- **가이드와 실제 동작은 항상 일치**해야 합니다(불일치 P1). 게임 규칙·단계·문구를 바꾸면 가이드·포털 카드·영어 사전을 같은 커밋에서 손봅니다.
- `.github/workflows/monomint-loop.yml`은 **수동 실행(`workflow_dispatch`) 전용**입니다. 푸시로 자동 실행되지 않으므로 검증은 로컬 `qa.py`로 직접 합니다. `GROQ_API_KEY`·`GEMINI_API_KEY_*` 같은 저장소 시크릿은 읽기만 하고 새로 만들지 않습니다.
- `tools/itch_pack.py`는 itch.io 패키징용 보조 도구입니다. 제출·업로드 같은 외부 발행은 Carpe.diem 결정 후에(`[꼬망확인필요]` → 꼬망이 전달).
- AdSense·GA4·Search Console 확인 파일(`googled*.html`, `15b7855f…txt`)은 검증 자산이므로 지우거나 이름을 바꾸지 않습니다.
