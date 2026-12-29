# 세계 신화 카드 · 고돗 출시판 (Mythic Cards)

앱스토어·스팀 출시를 목표로 하는 가로 화면판입니다. 웹판(`apps/16-card-album`)은 그대로 두고 따로 만듭니다.
카드팩을 뜯어 바인더를 채우고, 모은 카드로 대결과 원정을 합니다. 한국어와 영어, 마우스·키보드·게임패드·터치를 지원합니다.

- 엔진: Godot 4.7.2 (GL Compatibility). 플러그인·서버·계정·실제 결제 없음.
- 저장: 이 기기에만 (`user://album.json`, 직전 저장본은 `.bak`).

## 폴더
| 곳 | 내용 |
|---|---|
| `rules/` | 화면과 무관한 규칙: 팩 확률, 소환 보스전(`boss.gd`), 덱 코드 대결, 족보, 원정 |
| `core/` | 저장·설정, 화면 전환과 선택 이동, 소리 |
| `screens/`, `ui/`, `shaders/` | 화면, 카드·카드팩 그리기 |
| `data/` | 웹판에서 뽑은 카드·규칙 표(`game.json`)와 SVG 그림(`art.gz`). 직접 고치지 않습니다 |
| `tools/` | `export_data.js`(데이터 다시 뽑기), `make_audio.py`(소리 합성), `build.sh`(내보내기), `tune.gd`(보스 난이도 계산, `-- check`로 확인) |
| `tests/` | 아래 확인 명령 |

## 규칙의 기준은 웹판
카드 수치·확률·가격은 `apps/16-card-album`이 원본입니다. 소환 보스전은 이 판에만 있는 규칙입니다. 원본이 바뀌면 `node tools/export_data.js`를 돌리고 비교 테스트를 다시 통과시킵니다.
미니게임 3종은 옮기지 않았고, 그래서 "미니게임 10번 하기" 목표도 이 판에서는 뺐습니다(목표 29개).

## 확인
```bash
godot --headless --path . --import                 # 처음 한 번
godot --headless --path . -s tests/compile.gd      # 스크립트 전체 불러오기
godot --headless --path . -s tests/run.gd          # 웹판 계산과 비교 (861개)
godot --headless --path . --fixed-fps 60 -- pad    # 게임패드·방향키로 모든 버튼에 닿는지
godot --path . --fixed-fps 60 -- shots <폴더> [en]  # 끝까지 플레이하며 화면 찍기
tools/build.sh <godot> <폴더>                       # 웹·윈도우·맥 내보내기
```

## 글꼴과 소리
- Pretendard, 나눔명조 ExtraBold를 필요한 글자만 남기고 이름을 바꿔 넣었습니다(SIL OFL, `fonts/OFL-*.txt`). 고돗은 기기 글꼴로 한국어를 똑같이 보여 줄 수 없어 글꼴 파일이 필요합니다.
- 소리와 음악은 모두 `tools/make_audio.py`로 합성했습니다.

## 출시 전에 남은 일
- 실기기 확인: 아이폰·안드로이드·스팀덱, 실제 게임패드, 소리 듣기
- 맥 서명·공증, 윈도우 서명, iOS·안드로이드 내보내기 (모두 개발자 계정 필요)
- 게임 안에 고돗(MIT)·글꼴(OFL) 라이선스 화면
- 스토어용 아이콘·스크린샷·소개 글, 가격과 개인정보 안내
