# 삼국 대행진 · Google Play 스토어 등록 문구 (초안)

> **상태: 초안 — 스토어에 올리지 않았습니다(3단계 문서 PR).** 구글 플레이 콘솔에 붙여 넣을 문구와 참고 사항만 담았고, 게임 파일(`apps/`)은 손대지 않았습니다.
> **기준:** `origin/main` `9bc6d90` (삼국 대행진 v1.37.0). 문구에 쓴 사실은 이 시점의 `apps/15-samguk-march/` 코드·`guide.html`·`CHANGELOG.md`에서 직접 확인한 것만 적었습니다(근거는 7절).
> **글자 수 규정(Play Console):** 앱 이름 30자 이하 · 간단한 설명 80자 이하 · 자세한 설명 4,000자 이하. 아래 글자 수는 공백·줄바꿈을 포함해 파이썬 `len()`(유니코드 문자 수)으로 세었습니다. 콘솔이 줄바꿈을 2자(CRLF)로 셀 수 있어 자세한 설명은 그 경우에도 4,000자 안에 들도록 여유를 두었습니다.
> **빈칸:** `[빈칸]`으로 표시했습니다. 출시 전에 채워야 할 항목은 6절에 모았습니다.

## 1. 기본 정보

| 항목 | 한국어(KO) | English(EN) | 확인 |
| --- | --- | --- | --- |
| 앱 이름 | 삼국 대행진 (6자) | Three Kingdoms March (20자) | 코드의 게임 제목과 일치(`i18n.js` `h1`·`doc.title`) |
| 간단한 설명 | 2절 · 52자 / 80 | 2절 · 74자 / 80 | 규정 충족 |
| 자세한 설명 | 3절 · 2,132자 / 4,000 | 3절 · 3,924자 / 4,000 | 규정 충족 |
| 카테고리 | 게임 > 전략 | Games > Strategy | 4절 참고(캐주얼 후보도 있음) |
| 가격 | 무료 | Free | 인앱 구매 없음(코드에 결제·광고 없음) |
| 광고 | 없음 | No ads | 앱판 빌드에서 AdSense 코드 제거 |
| 지원 언어 | 한국어, 영어 | Korean, English | 게임 화면은 KO/EN 전환, `guide.html`(가이드)은 한국어만 |
| 화면 | 세로 고정(portrait) | Portrait | `manifest.webmanifest` `orientation: portrait` |
| 패키지명 | `[빈칸]` | — | 저장소에 아직 없음(4단계 앱 껍데기에서 확정) |

## 2. 간단한 설명 (80자 이하)

### 한국어 — 52자 (여유 28자)

```text
촉·위·오 도트 장수 90명을 편성해 적의 성을 무너뜨리는 세로 전장 디펜스. 광고·결제 없음
```

### English — 74자 (여유 6자)

```text
Three Kingdoms dot-art defense: line up 90 heroes and break enemy castles.
```

## 3. 자세한 설명 (4,000자 이하)

### 한국어 — 2,132자 (여유 1,868자)

```text
삼국 대행진 — 도트 장수로 적의 성을 무너뜨리는 세로 전장 디펜스

촉·위·오 장수 90명과 병사 20종 가운데 최대 6명을 골라 편성하고, 전장에서 모은 군량으로 한 명씩 내보내 위쪽 적의 성을 무너뜨리는 세로 화면 디펜스 게임입니다. 아래쪽은 내 성입니다. 200년부터 280년까지 삼국시대의 싸움 180곳을 역사 지도 위에서 따라갑니다.

■ 이렇게 합니다
· 시작 화면의 역사 지도에서 싸울 곳을 고르고 [출진!]을 누릅니다.
· 군량은 스스로 차오릅니다. 군량이 있으면 장수·병사를 눌러 내보내고, 내보낸 부대는 사거리 안에 적이 들어오면 멈춰 싸우고 적의 성에 닿으면 성을 칩니다.
· [군량창고]로 군량을 더 모으고, [화포]로 멀리서 성과 적을 칩니다.
· 출전 장수 둘의 필살기를 골라 두면 게이지가 찰 때마다 씁니다. 날씨와 궁합이 맞는 장수는 위력이 두 배입니다.
· 엽전으로 산 계략을 하나 들고 나가 어려울 때 씁니다.
· 적의 성을 무너뜨리면 승리, 내 성이 무너지면 패배입니다. 3분이 지나면 성 체력이 더 많이 남은 쪽이 이깁니다.
· 이기면 내 성에 남은 체력으로 별을 받습니다(70% 이상 별 3개, 35% 이상 2개, 그 외 1개).

■ 180곳, 세 갈래 이야기
· 본편(촉) 5장 60곳: 중원에서 장강으로(200~215) · 한중에서 이릉으로(215~222) · 출사표와 북벌(228~234) · 강유의 북벌(240~263) · 삼국의 끝(264~280)
· 위 이야기 60곳: 서주 정벌(200)부터 성도 항복(263)까지
· 오 이야기 60곳: 시상 출진(208)부터 석두성(280)까지
· 1장의 마지막 곳 합비를 깨면 위·오 이야기 탭이 열립니다. 장마다 12곳이고, 장의 마지막 곳은 대장전입니다.
· 모든 판에 출진 전 장면 한 줄과 장수 말풍선 두 개가 나옵니다.

■ 장수와 병사
· 장수 90명(일반 48·희귀 18·영웅 15·전설 9)과 병사 20종. 장수마다 공격 방식·사거리·공격 간격·체력·공격력·군량·재출격 시간·이동 속도가 다릅니다.
· 같은 나라 장수를 3명 이상 편성하면 나라 보너스(촉 체력 +12%, 위 공격력 +10%, 오 재출격 대기 -20%)가 붙습니다.
· 보병은 기병에, 기병은 궁병에, 궁병은 보병에 1.5배 피해를 줍니다.
· 장수는 엽전으로 모집합니다. 1회 100엽전, 10회 900엽전. 확률은 1회마다 일반 60%·희귀 30%·영웅 9.4%·전설 0.6%이고, 10회 모집마다 영웅 이상 1명, 첫 10회 모집에는 전설 1명이 확정입니다. 30회마다 영웅 이상 뽑기권 1장을 받습니다.

■ 키웁니다
· 장수: 레벨 1~10, 레벨 10에서 진화(★1~★3)와 각성.
· 병사: 20종. 보병·궁병·기병 3종으로 시작해 나머지는 엽전으로 훈련하고, 계열을 진화시킵니다.
· 성채: 목책 Lv1부터 황성 Lv10까지 10단계. 단계마다 성 모양과 체력이 늘고, 망루부터는 성 위에서 가까운 적에게 활을 쏩니다.
· 군영: 시작 군량·군량 생산·화포 세 가지를 각각 10단계까지 올립니다.
· 보물 5종: 모은 별 12개·24개·36개에서 1·2·3단계로 깨어나고, 깨어난 보물은 엽전으로 Lv5까지 강화합니다.
· 계략 6종(군량보급·사기진작·거짓퇴각·연환계·이간계·공성계)과 인연 17종.

■ 전장과 날씨
· 전장 8종: 성문 앞 · 황토 협곡 · 횃불 야간전 · 눈길 · 해상전 · 넓은 들 · 숲길 · 늪지. 곳마다 기병·궁병·불 공격의 효과가 다르고, 협곡은 좁은 길이라 세 줄로만 진군합니다.
· 날씨 6종: 맑음 · 비 · 눈 · 바람 · 안개 · 번개. 판마다 날씨가 정해지고, 전투 80~100초 사이에 한 번 바뀝니다.

■ 편하게
· 배속 ×2와 자동 전투(한 번 이긴 곳에서만). 규칙과 보상은 직접 할 때와 같습니다.
· 일시정지, 휴대폰 뒤로 버튼으로 앞 화면 돌아가기.
· 한국어·영어 전환(게임 화면), 소리·진동·전체화면 설정, 움직임 줄이기.
· 오프닝 영상과 엔딩, 장수 도감, 오늘의 임무와 그날 첫 승리 보너스.

■ 알아두세요
· 광고가 없습니다. 인앱 구매와 결제도 없습니다. 엽전과 뽑기권은 전투와 임무로만 얻습니다.
· 회원가입과 로그인이 없고, 인터넷 연결 없이 플레이할 수 있습니다.
· 게임 기록은 이 기기 안에만 저장됩니다. 앱을 지우면 기록도 함께 지워집니다.
```

### English — 3,924자 (여유 76자)

```text
Three Kingdoms March — a vertical dot-art defense game.

Line up up to 6 of 90 heroes and 20 kinds of soldiers, gather food and send them out one by one to break the enemy castle at the top; your castle is at the bottom. Follow 180 battles (200–280 AD) on the historical map.

■ How to play
· Pick a place on the historical map and press "March!".
· Food fills up by itself. Tap a hero or soldier to send them out when you have enough food; a unit marches up, fights when an enemy is in range, and strikes the castle when it reaches it.
· Use the granary for more food and the cannon to hit castle and enemies from afar.
· Choose two heroes' specials before battle and use them when the gauge is full; a special matched to the weather hits twice as hard.
· Carry one stratagem, bought with coins, into battle for the hard moments.
· Break the enemy castle to win; if your castle falls, you lose. After 3 minutes the side with more castle health wins.
· Stars come from the health left on your castle (3 at 70% or more, 2 at 35% or more, else 1).

■ 180 places, three stories
· Main story (Shu), 5 chapters, 60 places: From the Central Plain to the Yangtze (200–215) · From Hanzhong to Yiling (215–222) · The Northern Campaigns (228–234) · Jiang Wei's Campaigns (240–263) · The End of the Three Kingdoms (264–280)
· Wei story, 60 places: the Xu Province campaign (200) to the surrender of Chengdu (263)
· Wu story, 60 places: Shishang (208) to Shitou Fort (280)
· Clear Hefei, the last place of Chapter 1, to open the Wei and Wu story tab. Each chapter has 12 places; its last place is a commander battle.
· Every battle opens with a one-line scene and two speech bubbles.

■ Heroes and soldiers
· 90 heroes (48 common, 18 rare, 15 hero, 9 legend) and 20 kinds of soldiers. Each hero has its own attack style, range, health, attack, food cost, redeploy time and speed.
· With 3 or more heroes of one nation in the line-up, its bonus applies (Shu health +12%, Wei attack +10%, Wu redeploy wait −20%).
· Infantry beats cavalry, cavalry beats archers, archers beat infantry (1.5× damage).
· Recruit with coins: 100 for one pull, 900 for ten. Rates: 60% common, 30% rare, 9.4% hero, 0.6% legend. Every ten-pull gives at least one hero or better, the first one a legend. Every 30 pulls earns a ticket for a hero or better.

■ Growing stronger
· Heroes: levels 1–10, with evolution (★1–★3) and awakening at level 10.
· Soldiers: 20 kinds. You start with infantry, archer and cavalry, train the other 17 with coins, and evolve each line.
· Castle: 10 levels, from a wooden palisade to the imperial capital; each raises its health, and from the watchtower level it shoots nearby enemies.
· Camp: starting food, food production and cannon, each up to level 10.
· 5 treasures: they wake to level 1, 2, 3 at 12, 24, 36 stars; an awakened one can be reinforced with coins to Lv5.
· 6 stratagems (Supply, Rally, Feint Retreat, Chain Stratagem, Discord, Empty Fort) and 17 bonds.

■ Fields and weather
· 8 fields: gate, canyon, night torch battle, snow road, sea battle, open plain, forest road and marsh. Each changes cavalry, archers and fire; in the canyon units march in three narrow files.
· 6 kinds of weather: clear, rain, snow, wind, fog and lightning. Weather is set per battle and shifts once between 80 and 100 seconds.

■ Comfort
· ×2 speed and auto battle (on places you have already won); rules and rewards are the same.
· Pause, and the phone's back button returns to the previous screen.
· Korean and English (game screens), sound, vibration and full screen settings, reduce-motion option.
· Opening video and ending, hero codex, daily missions, first-win bonus of the day.

■ Please note
· No ads. No in-app purchases. Coins and tickets come only from battles and missions.
· No sign-up, no login, and you can play without an internet connection.
· Records are saved on this device only. Uninstalling the app removes them.
```

## 4. 카테고리·콘텐츠 등급 참고

### 카테고리
- **게임 > 전략(Strategy)** 을 권장합니다. 근거: `index.html`의 구조화 데이터(JSON-LD)에 `applicationCategory: GameApplication`, `genre: Strategy`로 적혀 있고, 게임은 세로 전장에서 편성·성장·상성·날씨를 다루는 디펜스입니다. 게임 > 캐주얼도 후보이나, 실제 내용은 전략 요소가 중심입니다.
- Play Console '태그' 선택 참고: 전략, 디펜스, 캐주얼, 싱글 플레이, 오프라인 플레이 중에서 콘솔에 보이는 항목만 고릅니다.
- `manifest.webmanifest`의 `categories`는 `games`, `entertainment`입니다.

### 콘텐츠 등급 참고 (Play Console IARC 설문 응답용)
최종 등급은 콘솔의 설문 응답 결과로 정해지므로 아래는 참고입니다.
- **폭력:** 만화·도트 그림의 전투만 있고 유혈·신체 훼손 표현은 없습니다(쓰러진 부대는 옆으로 넘어지는 동작만 있음).
- **공포·성적 표현·욕설·약물·도박:** 없습니다.
- **사용자 간 상호작용:** 없습니다(채팅·친구·순위 서버·위치 공유 없음).
- **디지털 구매:** 없습니다(인앱 결제 없음).
- **무작위 요소:** 게임 안 엽전으로 하는 장수 모집이 확률형입니다. 확률은 게임 안 `guide.html`에 공개되어 있습니다(일반 60%·희귀 30%·영웅 9.4%·전설 0.6%, 10회 모집마다 영웅 이상 1명 확정, 첫 10회 모집에 전설 1명 확정, 30회마다 영웅 이상 뽑기권 1장).
- **예상:** 전체이용가 수준으로 보이나 등급을 단정하지 않습니다. 콘솔 설문에서 위 내용대로 답하면 됩니다.

### 확률형 아이템 공개 참고
국내 게임산업법의 확률형 아이템 정보 공개 의무와 관련해, 모집 확률은 게임 안 가이드 FAQ에 이미 적혀 있습니다. 스토어 등록 정보에도 확률을 적을지, 게임 내 공개만으로 충분한지는 출시 전에 확인해야 합니다(6절 11번).

## 5. Play Console '데이터 보안' 응답 참고

근거는 앱판 빌드 산출물 실측입니다(`README.md` 3절).

| 질문 | 응답(안) |
| --- | --- |
| 앱이 데이터를 수집하거나 공유하나요? | 아니요 |
| 위치·개인 정보·금융 정보·연락처·사진·파일·메시지·건강 정보 | 해당 없음 |
| 광고 ID 사용 | 아니요(광고 SDK 없음) |
| 데이터 암호화 전송 | 해당 없음(전송하는 데이터 없음) |
| 사용자가 데이터 삭제를 요청할 수 있나요? | 예 — 앱 삭제 또는 Android 설정에서 앱 데이터 삭제로 기기 안 기록이 지워집니다 |
| 제3자 SDK | 없음 |

## 6. 출시 전 채워야 할 빈칸

| # | 항목 | 지금 상태 | 필요한 것·결정 |
| --- | --- | --- | --- |
| 1 | 패키지명(applicationId) | 저장소에 없음 | 4단계 앱 껍데기에서 확정(아직 정해지지 않음) |
| 2 | 개발자 표시 이름 | `[빈칸]` | Play Console 계정 이름. `MonoMint` 또는 개인 명의(지성웅) 중 선택. 개인 개발자 계정은 실명 표시 의무가 있으므로 계정 유형 확인 필요 |
| 3 | 지원 이메일(스토어 공개) | `[빈칸]` | 스토어와 방침에 공개할 주소. 기존 웹 `privacy.html`의 문의 주소(`monomint.lab@gmail.com`)를 쓸지 확인 필요 |
| 4 | 개인정보처리방침 URL | `[빈칸]` | 공개로 열리는 주소가 있어야 함. 이 초안을 어디에 올릴지 결정해야 함(이 PR은 HTML 페이지를 만들지 않음) |
| 5 | 앱 아이콘 512×512 | 게임은 지금 공용 `assets/icon-512.png`(MonoMint M 로고)를 씀 | 게임 전용 아이콘 준비 필요(새 그림 생성 여부는 대표님 결정 — `CLAUDE.md` 규칙 3은 새 이미지 금지) |
| 6 | 휴대폰 스크린샷 | 없음 | 최소 2장(세로 390×844 화면 기준으로 뽑는 것을 권장) |
| 7 | 기능 그래픽 1024×500 | 없음 | Play Console 등록에 필요 |
| 8 | 앱 이름 최종 확인 | 삼국 대행진 / Three Kingdoms March | 스토어 표시 이름(30자 이내) 최종 확인 |
| 9 | 방침 시행일 | `[빈칸]` | 출시일로 정해 `privacy_policy.md`에 기입 |
| 10 | 콘텐츠 등급 설문 | 미응답 | Play Console IARC 설문(4절 참고) |
| 11 | 확률형 아이템 공개 | 게임 안 가이드에 있음 | 스토어 등록 정보에도 적을지 결정 |
| 12 | 앱 안 '기록 지우기' 버튼 | 없음 | 방침은 "앱 삭제·앱 데이터 삭제"로 안내. 출시 전에 버튼을 넣을지 결정 |
| 13 | 데이터 보안 양식 | 5절 응답(안) | Play Console에 실제 입력 |

## 7. 문구에 쓴 사실의 근거 (코드에서 확인)

| 문구 | 확인한 곳 |
| --- | --- |
| 장수 90명(일반 48·희귀 18·영웅 15·전설 9)·병사 20종 | `apps/15-samguk-march/units.js` `UNITS` tier 개수(common 48, rare 18, hero 15, legend 9, soldier 20) |
| 최대 6명 편성 | `engine.js` `TEAM_MAX = 6`, `game.js` `DEFAULT_TEAM`(6명) |
| 180곳 = 본편 60 + 위 60 + 오 60 | `game.js` `STAGES` 60개(n 1~60), `EV_STAGES` 120개(wei 501~560, wu 601~660) |
| 5장 장 이름·연도 | `i18n.js` `chapter.1~5`, `game.js` `CHAPTERS`(200~215·215~222·228~234·240~263·264~280) |
| 별 3개 기준(70%·35%) | `guide.html` FAQ "별은 어떻게 받나요" |
| 3분 제한 | `guide.html` "3분이 지나면 성 체력이 더 많이 남은 쪽이 이깁니다" |
| 모집 가격·확률·확정·뽑기권 | `engine.js` `RATES = { legend: 0.006, hero: 0.094, rare: 0.30 }`, `PULL_COST = 100`, `PULL10_COST = 900`, `TICKET_EVERY = 30`, `TICKET_LEGEND = 0.05` |
| 나라 보너스(3명·촉 체력 +12%·위 공격력 +10%·오 재출격 -20%) | `units.js` `NATION_BONUS` |
| 상성 1.5배(보병>기병>궁병>보병) | `units.js` `COUNTER = { inf: { cav: 1.5 }, cav: { bow: 1.5, strat: 1.3 }, bow: { inf: 1.5 }, ... }` |
| 성채 10단계(목책→황성) | `engine.js` `KEEP_MAX = 10`, `guide.html` "Lv1 목책부터 Lv10 황성" |
| 군영 3종 각 10단계 | `engine.js` `CAMP = { start: { per: 15, max: 10 }, rate: { per: 0.03, max: 10 }, cannon: { per: 0.04, max: 10 } }` |
| 보물 5종·12/24/36별·강화 Lv5 | `engine.js` `TREASURE` 5개, `TREASURE_AT = [12, 24, 36]`, `TRES_UP_MAX = 5` |
| 계략 6종 | `engine.js` `SCHEME_IDS` 6개 |
| 인연 17종 | `engine.js` `BONDS` 17개 |
| 전장 8종 | `engine.js` `FIELD_IDS` 8개(`gate`·`canyon`·`night`·`snowfield`·`sea`·`plain`·`forest`·`marsh`) |
| 날씨 6종·80~100초에 한 번 변경 | `engine.js` `WEATHER_ALL` 6개, 주석 `cfg.wxShift — one seeded change of weather somewhere between 80 and 100 s`, `game.js` `wxShift: true` |
| 필살기 2칸·날씨 궁합 2배 | `engine.js` `SKILL_SLOTS = 2`, `guide.html` FAQ "필살기는 어떻게 쓰나요" |
| 병사 3종 무료·17종 훈련 | `game.js` `FREE_SOLDIERS = ['spear', 'archer', 'cavalry']`, `guide.html` FAQ "광고나 결제가 있나요" |
| 장수 Lv1~10·진화 ★1~3·각성 | `engine.js` `LV_MAX = 10`, `STAR_MAX = 3`, `CHANGELOG.md` v1.33.0 "각성(Lv10)"·"진화 완성(Lv10 ★3)" |
| 위·오 이야기 해금(합비) | `game.js` `EV_OPEN_AT = 12`(1장 합비), `i18n.js` `ev.tabEv` |
| 오프닝 영상·엔딩 | `CHANGELOG.md` v1.37.0(24초 `opening.mp4`), v1.32.0(엔딩) |
| 한국어·영어 전환 | `i18n.js` `ko`·`en`, `assets/i18n.js` |
| 무광고·무결제 | `index.html` `gachaFine`·`schemeFine`("돈을 내는 뽑기와 광고는 없어요"), `guide.html` FAQ, 코드에 결제·광고 SDK 없음 |
| 인터넷 없이 플레이 | 앱판 빌드 산출물 전 파일이 로컬이고 외부 요청 0건(`README.md` 3절 실측) |

## 8. 이번 PR에서 하지 않은 것

- 게임 파일(`apps/`), 빌드 스크립트(`tools/app/`), 공개 HTML(`index.html`·`guide.html`·`privacy.html`), `sitemap.xml`, `CHANGELOG.md` 수정 없음.
- 스토어 업로드·앱 빌드·서명·발행·머지 없음.
