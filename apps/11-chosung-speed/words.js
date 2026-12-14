/* MonoMint · NO.11 초성 스피드 60초 — word bank (v1.0.0)
   One list per topic. A question is one word shown as its initial consonants
   (초성) with the topic as the hint; ANY word of the same topic with the same
   초성 counts as right, so "과일 ㅅㄱ" takes 사과. Only everyday words of two
   syllables or more, Hangul syllables only, no spaces. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChosungWords = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = {
    fruit: '사과 포도 수박 참외 딸기 바나나 복숭아 자두 레몬 키위 망고 체리 오렌지 파인애플 블루베리 멜론 석류 무화과 앵두 대추 살구 유자 코코넛 자몽 라임 홍시 곶감 한라봉',
    veg: '당근 감자 고구마 양파 오이 호박 배추 시금치 상추 브로콜리 토마토 가지 마늘 생강 고추 버섯 옥수수 양배추 콩나물 깻잎 대파 피망 파프리카 연근 우엉 숙주 미나리 쪽파',
    food: '김치 비빔밥 떡볶이 라면 김밥 불고기 짜장면 짬뽕 냉면 순대 만두 피자 치킨 햄버거 삼겹살 갈비 된장찌개 김치찌개 잡채 떡국 부대찌개 칼국수 스파게티 돈가스 샌드위치 초밥 우동 카레 볶음밥 미역국 호떡 붕어빵 팥빙수 핫도그 샐러드 순두부 감자탕 족발 보쌈 어묵',
    animal: '호랑이 사자 코끼리 기린 원숭이 토끼 강아지 고양이 다람쥐 판다 펭귄 거북이 고래 상어 돌고래 여우 늑대 하마 얼룩말 캥거루 코알라 낙타 악어 독수리 부엉이 앵무새 오리 돼지 염소 고슴도치 너구리 사슴 수달 문어 오징어 개구리 나비 개미 거미 햄스터 다람쥐 참새 비둘기 까치 고릴라 치타 표범 하이에나 물개',
    country: '한국 일본 중국 미국 영국 프랑스 독일 이탈리아 스페인 캐나다 호주 브라질 인도 러시아 베트남 태국 멕시코 이집트 그리스 스위스 네덜란드 필리핀 몽골 칠레 아르헨티나 스웨덴 노르웨이 핀란드 덴마크 싱가포르 뉴질랜드 포르투갈 케냐 페루 쿠바 튀르키예 벨기에 오스트리아 폴란드 인도네시아',
    job: '의사 간호사 선생님 경찰관 소방관 요리사 가수 배우 기자 변호사 판사 화가 작가 군인 농부 어부 미용사 약사 수의사 조종사 승무원 제빵사 디자이너 과학자 운동선수 마술사 우체부 건축가 사진작가 아나운서 유튜버 정원사 목수 은행원 택배기사 감독 통역사 바리스타',
    ride: '자동차 버스 택시 기차 지하철 비행기 헬리콥터 자전거 오토바이 트럭 구급차 소방차 경찰차 유모차 잠수함 요트 열기구 로켓 킥보드 케이블카 트랙터 스쿠터 마차 썰매 유람선 여객선 전동차 기관차 굴착기',
    sport: '축구 야구 농구 배구 탁구 테니스 수영 골프 태권도 유도 권투 씨름 스키 볼링 마라톤 양궁 펜싱 배드민턴 피구 줄넘기 요가 등산 체조 사격 핸드볼 하키 서핑 레슬링 스케이트 승마 역도 검도 당구',
    body: '머리 어깨 무릎 발가락 손가락 눈썹 입술 이마 팔꿈치 허리 배꼽 엉덩이 발목 손목 심장 갈비뼈 속눈썹 손톱 발바닥 콧구멍 손바닥 발톱 목구멍 허벅지 종아리 겨드랑이 머리카락 보조개 눈동자 귓불',
    school: '연필 지우개 공책 필통 가위 크레파스 물감 색연필 칠판 분필 책상 의자 가방 교과서 사전 스케치북 테이프 볼펜 형광펜 스테이플러 컴퍼스 각도기 실내화 사물함 출석부 알림장 줄자 클립 압정 사인펜 도화지',
    home: '냉장고 세탁기 텔레비전 소파 침대 베개 이불 거울 시계 전화기 선풍기 에어컨 청소기 전자레인지 밥솥 냄비 프라이팬 숟가락 젓가락 접시 수건 칫솔 치약 비누 휴지 우산 창문 커튼 화분 액자 달력 열쇠 빗자루 다리미 옷걸이 쓰레기통 주전자 식탁 서랍',
    nature: '바다 하늘 구름 무지개 태풍 번개 천둥 소나기 눈사람 고드름 안개 바람 햇빛 노을 폭포 화산 사막 호수 계곡 동굴 지진 황사 장마 우박 파도 모래 단풍 은하수 별똥별 보름달',
    music: '피아노 기타 바이올린 드럼 플루트 트럼펫 하모니카 리코더 첼로 가야금 장구 꽹과리 색소폰 실로폰 탬버린 오카리나 우쿨렐레 캐스터네츠 하프 거문고 해금 대금 아코디언 트라이앵글 마라카스'
  };
  var TOPICS = ['fruit', 'veg', 'food', 'animal', 'country', 'job', 'ride', 'sport', 'body', 'school', 'home', 'nature', 'music'];
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

  function chosung(word) {
    var out = '';
    for (var i = 0; i < word.length; i++) {
      var c = word.charCodeAt(i) - 0xAC00;
      if (c < 0 || c > 11171) return null;          // not a Hangul syllable
      out += CHO.charAt(Math.floor(c / 588));
    }
    return out;
  }

  /* words[topic] = unique list; also drop anything that is not 2+ syllables */
  var words = {};
  for (var k = 0; k < TOPICS.length; k++) {
    var list = W[TOPICS[k]].split(/\s+/);
    var seen = {};
    var keep = [];
    for (var j = 0; j < list.length; j++) {
      var w = list[j];
      if (!w || seen[w] || w.length < 2 || !chosung(w)) continue;
      seen[w] = true;
      keep.push(w);
    }
    words[TOPICS[k]] = keep;
  }

  return {
    TOPICS: TOPICS,
    words: words,
    chosung: chosung,
    /* every word of the topic whose 초성 is exactly `cho` */
    answers: function (topic, cho) {
      var list = words[topic] || [];
      var out = [];
      for (var i = 0; i < list.length; i++) if (chosung(list[i]) === cho) out.push(list[i]);
      return out;
    }
  };
});
