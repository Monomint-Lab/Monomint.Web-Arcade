# 삼국 대행진 개인정보처리방침 (초안 · 한국어 / English)

> **초안 메타 — 게시 전에 채우고 이 안내 상자는 지웁니다.**
> - 상태: 초안(3단계 문서 PR, 2027-01-01 작성). 스토어에 올리지 않았습니다.
> - 시행일: `[빈칸 — 출시일]` · 버전: 0.1(초안)
> - 적용 대상: **삼국 대행진 Android 앱(구글 플레이 배포본)**. 웹판(브라우저)에는 이 방침이 아니라 저장소 루트의 `privacy.html`이 적용됩니다(6절).
> - 운영자(개발자) 표시 이름: `[빈칸 — Play Console 개발자 표시 이름 확정 필요: MonoMint 또는 지성웅 개인 명의]`
> - 문의처: `[빈칸 — 공개 연락처 이메일 확정 필요]` (기존 웹 `privacy.html`의 문의 주소는 `monomint.lab@gmail.com`이며, 이 주소를 쓸지는 확인이 필요합니다.)
> - 이 문서에는 개인 전화번호·집 주소 같은 민감 정보를 넣지 않았습니다.
> - 아래 실측 근거와 차이 정리는 같은 폴더 `README.md` 2~4절에 있습니다.
>
> ---
>
> **아래부터가 게시할 본문입니다.**

---

## 한국어

### 삼국 대행진 개인정보처리방침

- 시행일: `[빈칸 — 출시일]`
- 운영자: MonoMint `[개발자 표시 이름 — 위 초안 메타에서 확정]`
- 문의: `[빈칸 — 공개 연락처 이메일]`

삼국 대행진(이하 "앱")은 MonoMint(이하 "운영자")가 만든 무료 게임입니다. 이 방침은 구글 플레이에서 내려받는 Android 앱판에 적용됩니다. **앱은 이용자의 개인정보를 수집하지 않습니다.** 아래에 앱이 기기에 저장하는 것과 하지 않는 것을 모두 적었습니다.

#### 1. 수집하는 개인정보

- 앱은 이름, 전화번호, 이메일 주소, 계정, 연락처, 사진, 정확한 위치, 기기 식별자, 광고 ID를 수집하지 않습니다.
- 회원가입, 로그인, 결제, 채팅, 게시판 기능이 없습니다.
- 앱은 어떤 서버로도 접속하지 않습니다. 게임 기록을 서버에 저장하거나 전송하지 않습니다.

#### 2. 기기에 저장되는 기록

게임 기록은 이용자 기기 안의 앱 저장 공간(localStorage)에만 저장되며, 서버나 제3자에게 전송되지 않습니다. 저장하는 항목은 다음과 같습니다.

- **게임 기록** (`monomint.samguk.v1`): 출전 편성, 장소별 최고 별, 판 수와 승리 수, 엽전, 보유 장수·병사, 레벨, 조각, 진화 별, 성채·군영·보물 단계, 가진 계략과 장착한 계략, 인연·필살기 칸, 오늘의 임무 진행과 마지막 날짜, 소리·진동·움직임 줄이기 설정, 오프닝·엔딩을 본 표시, 고른 세력과 열어 둔 지도 탭, 첫 10회 모집 전설 확정 수령 여부 같은 게임 진행 정보
- **언어 설정** (`monomint.lang`): 게임 화면의 한국어·영어 선택
- **관리자(시험) 모드 기록** (`monomint.samguk.admin.v1`, `monomint.samguk.adminOn`): 게임 안 숨겨진 시험용 모드를 켰을 때만 만들어지는 별도 시험 기록

쿠키, IndexedDB, 서버 데이터베이스는 쓰지 않습니다.

#### 3. 쓰지 않는 것 — 광고·통계·제3자 SDK

- 앱판에는 광고(Google AdSense 등) 코드가 없습니다.
- 접속 통계(Google Analytics 4 등) 코드가 없습니다.
- 제3자 분석·광고·결제 SDK가 없고, 쿠키를 쓰지 않습니다.

#### 4. 이용자가 직접 누를 때만 일어나는 일

- 결과 화면의 '공유' 버튼을 누르면 게임이 그린 결과 카드 그림과 짧은 문구가 **기기의 공유 창(이용자가 고른 앱)** 또는 **클립보드**로 전달됩니다. 이용자가 고른 상대에게만 전달되며, 앱이 그 내용을 따로 저장하거나 서버로 보내지 않습니다.
- 공유 문구와 결과 카드에는 게임 웹 주소(`monomint-lab.github.io`)가 글자로 적혀 있지만, 앱 안에서 외부 웹사이트로 이동하는 링크는 없습니다.

#### 5. 기기 권한과 기능

- 앱은 카메라, 위치, 연락처, 사진, 마이크, 저장소 같은 개인정보 권한을 쓰지 않습니다.
- 쓰는 기기 기능은 화면 표시, 소리 재생, 짧은 진동뿐입니다(진동에 Android의 진동 권한이 필요할 수 있습니다).

#### 6. 웹판과의 차이

- 웹판(브라우저에서 `https://monomint-lab.github.io/Monomint.Web-Arcade/apps/15-samguk-march/`로 여는 게임)에는 접속 통계(GA4)와 광고(AdSense) 코드가 들어 있어, 웹판에는 저장소 루트의 `privacy.html`이 따로 적용됩니다.
- 앱판은 빌드 도구(`tools/app/build_samguk_www.py`)가 웹판 원본에서 GA4·AdSense 코드와 다른 게임·포털 링크를 빼서 만든 사본으로 배포합니다. 앱판에는 그 코드가 없습니다.
- 앱판과 웹판은 게임 기록을 서로 주고받지 않습니다(각자 그 앱 또는 브라우저 안에만 저장).

#### 7. 아동의 개인정보와 이용

- 앱은 회원가입도 개인정보 수집도 없으므로 아동(만 14세 미만)의 개인정보를 따로 수집하지 않습니다.
- 광고·결제·채팅·외부 링크가 없어 아동도 다른 이용자와 같게 이용할 수 있습니다.

#### 8. 보관과 삭제

- 게임 기록은 기기에 남아 있는 동안만 보관됩니다.
- 앱을 삭제하거나 **Android 설정 > 앱 > 삼국 대행진 > 저장공간 > 데이터 삭제**를 하면 기기의 기록이 바로 지워집니다. 서버에 사본이 없으므로 이것으로 전부 삭제됩니다.
- 현재 앱 안에 기록을 지우는 버튼은 따로 없습니다. `[출시 전 확인: 버튼을 넣으면 이 문장을 그 안내로 바꿉니다]`

#### 9. 방침의 변경

- 이 방침이 바뀌면 시행일과 버전을 올려 이 문서와 구글 플레이 등록 정보에 알립니다.
- 수집하는 정보가 새로 생기는 등 중요한 변경은 시행 전에 스토어 등록 정보에 알립니다.

#### 10. 문의

- 운영자: `[빈칸 — 개발자 표시 이름]`
- 이메일: `[빈칸 — 공개 연락처 이메일]`
- 문의로 받은 내용은 답변과 오류 확인에만 쓰고, 처리가 끝나면 지체 없이 삭제합니다.

시행일: `[빈칸 — 출시일]`

---

## English

### Three Kingdoms March Privacy Policy

- Effective date: `[blank — release date]`
- Operator: MonoMint `[developer display name — to be confirmed in the draft note above]`
- Contact: `[blank — public contact email]`

Three Kingdoms March (the "App") is a free game made by MonoMint (the "Operator"). This policy applies to the Android version of the App distributed on Google Play. **The App does not collect your personal information.** This page lists everything the App stores on your device and everything it does not do.

#### 1. Personal information we collect

- The App does not collect your name, phone number, email address, account, contacts, photos, precise location, device identifiers or advertising ID.
- There is no sign-up, login, payment, chat or bulletin board.
- The App does not connect to any server. Game records are not saved to or sent to a server.

#### 2. What is stored on your device

Game records are saved only in the App's storage on your device (localStorage) and are not sent to a server or to any third party. The App stores:

- **Game record** (`monomint.samguk.v1`): your line-up, best stars per place, battles played and won, coins, owned heroes and soldiers, levels, shards, evolution stars, castle, camp and treasure levels, stratagems owned and equipped, bond and special slots, today's mission progress and last date, sound, vibration and reduce-motion settings, whether you have seen the opening and ending, the chosen nation and open map tab, and whether the first ten-pull legend guarantee has been claimed
- **Language setting** (`monomint.lang`): Korean or English for the game screens
- **Admin (test) mode record** (`monomint.samguk.admin.v1`, `monomint.samguk.adminOn`): a separate test record created only if the hidden test mode in the game is turned on

The App does not use cookies, IndexedDB or any server database.

#### 3. What the App does not use — ads, analytics, third-party SDKs

- The Android build contains no advertising code (such as Google AdSense).
- It contains no analytics code (such as Google Analytics 4).
- It has no third-party analytics, advertising or payment SDKs and uses no cookies.

#### 4. Only when you choose to press the button

- When you press "Share" on the result screen, the result card image drawn by the game and a short line of text are handed to **your device's share sheet (the app you pick)** or to the **clipboard**. They go only to the recipient you chose, and the App does not keep them or send them to a server.
- The share text and result card show the game's web address (`monomint-lab.github.io`) as text, but the App contains no link that opens an external website.

#### 5. Device permissions and features

- The App uses no personal-data permissions such as camera, location, contacts, photos, microphone or storage.
- The App uses only the screen, sound playback and short vibration (Android's vibration permission may be needed for vibration).

#### 6. Differences from the web version

- The web version (opened in a browser at `https://monomint-lab.github.io/Monomint.Web-Arcade/apps/15-samguk-march/`) includes analytics (GA4) and advertising (AdSense) code, so the web version is covered separately by `privacy.html` in the repository root.
- The Android build is made by `tools/app/build_samguk_www.py`, which copies the web original without the GA4 and AdSense code and without links to other games or the portal. The Android build has none of that code.
- The Android build and the web version do not share game records; each is saved only inside its own app or browser.

#### 7. Children

- The App has no sign-up and collects no personal information, so it does not collect personal information from children (under 14).
- With no ads, payments, chat or external links, children can use the App the same way as any other player.

#### 8. Retention and deletion

- Game records stay only as long as they are on your device.
- If you uninstall the App or use **Android Settings > Apps > Three Kingdoms March > Storage > Clear data**, the records on the device are removed at once. There is no copy on a server, so this deletes everything.
- The App currently has no separate button to clear records. `[Check before release: if a button is added, replace this sentence with that instruction]`

#### 9. Changes to this policy

- If this policy changes, the effective date and version are updated and the change is announced in this document and on the Google Play listing.
- Important changes, such as newly collected information, are announced on the store listing before they take effect.

#### 10. Contact

- Operator: `[blank — developer display name]`
- Email: `[blank — public contact email]`
- Messages you send as inquiries are used only to answer you and check for errors, and are deleted promptly after that.

Effective date: `[blank — release date]`
