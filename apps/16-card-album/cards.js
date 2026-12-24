/* MonoMint · NO.16 숲속 카드 앨범 — cards, art and pack rules (v1.2.0)
   Pure data + pure functions: the page (game.js) and the node test
   (tools/monomint/tests/cards_sim.test.js) load this same file.

   - 36 original chibi characters for collection 1 「숲속 친구들」, every one
     drawn here as inline SVG from simple parts (no image files).
   - Pack odds, duplicate sale prices and the "new card guarantee" are the
     numbers printed on the page and in guide.html — change them together.
   - v1.2.0: 고급 팩(300코인, `prem` odds) and one 완성 기념 카드 per set,
     given only when that set is complete (never in a pack, never sold). */
(function (root) {
  'use strict';

  var VERSION = '2.2.0';

  /* ---------- rarity ---------- */
  /* rate: basic pack (100) · prem: 고급 팩 (300). Both add up to 100%.
     A 고급 팩 of five sold whole brings back about 237 coins on average,
     still less than its 300 price (cards_sim.test.js checks both packs). */
  var RARITIES = [
    { id: 'common',  ko: '일반',   en: 'Common',  sell: 10,   rate: 86,   prem: 50 },
    { id: 'shiny',   ko: '반짝',   en: 'Shiny',   sell: 30,   rate: 10,   prem: 30 },
    { id: 'rare',    ko: '희귀',   en: 'Rare',    sell: 80,   rate: 3,    prem: 14 },
    { id: 'hero',    ko: '영웅',   en: 'Hero',    sell: 200,  rate: 0.8,  prem: 4.5 },
    { id: 'legend',  ko: '전설',   en: 'Legend',  sell: 600,  rate: 0.17, prem: 1.2 },
    { id: 'rainbow', ko: '무지개', en: 'Rainbow', sell: 2000, rate: 0.03, prem: 0.3 }
  ];
  var R_INDEX = {};
  RARITIES.forEach(function (r, i) { R_INDEX[r.id] = i; });

  var PACK_PRICE = 100;
  var PREMIUM_PRICE = 300;
  var PACK_SIZE = 5;
  var START_COINS = 200;          // first visit gift: two packs right away
  var GUARANTEE_EVERY = 10;       // 10th pack in a row without a new card → 1 new card
  var COMPLETE_BONUS = 500;
  /* mini game reward by hits out of 5 (plan: 실패 5 · 보통 10 · 잘함 15 · 아주 잘함 20 · 완벽 25) */
  var MINI_REWARD = [5, 5, 10, 15, 20, 25];
  var MINI_GRADE = ['fail', 'fail', 'ok', 'good', 'great', 'perfect'];

  /* ---------- palette (sage · sand · pastel) ---------- */
  var INK = '#3a2f2a';
  var BLUSH = '#f4a7a0';

  /* ---------- set 1 · the 36 forest cards ----------
     sp: species shape · c: main colour · c2: belly/muzzle · c3: accent
     acc: accessory · bg: two background colours                           */
  var CARDS = [
    // 일반 14
    { no: 1,  r: 'common', sp: 'squirrel', c: '#c98a5a', c2: '#f6e3cc', c3: '#8a5a36', acc: 'acorn',   bg: ['#eef3df', '#d7e6c3'], ko: '도토리 다람쥐', en: 'Acorn Squirrel', dko: '볼 가득 도토리를 숨겨 둬요', den: 'Keeps acorns in both cheeks' },
    { no: 2,  r: 'common', sp: 'rabbit',   c: '#f3ead9', c2: '#fbf6ee', c3: '#f2b8b0', acc: 'leafhat', bg: ['#eef3df', '#d5e8c9'], ko: '새싹 토끼', en: 'Sprout Bunny', dko: '머리 위 새싹이 자라는 중', den: 'A sprout grows on its head' },
    { no: 3,  r: 'common', sp: 'bear',     c: '#a8754f', c2: '#e9cfae', c3: '#e07a5f', acc: 'scarf',   bg: ['#f3ecdc', '#e2d3b5'], ko: '꼬마 곰', en: 'Little Bear', dko: '목도리를 매면 용감해져요', den: 'Brave once the scarf is on' },
    { no: 4,  r: 'common', sp: 'hedgehog', c: '#efd9bd', c2: '#fbefdf', c3: '#8c6a4f', acc: 'berry',   bg: ['#f4eee0', '#e5dcc4'], ko: '동글 고슴도치', en: 'Round Hedgehog', dko: '가시는 사실 말랑해요', den: 'The spikes are secretly soft' },
    { no: 5,  r: 'common', sp: 'frog',     c: '#8fc46f', c2: '#e6f2c9', c3: '#5f9a4a', acc: 'none',    bg: ['#e6f1e0', '#c9e2c0'], ko: '이끼 개구리', en: 'Moss Frog', dko: '비 오는 날이 제일 좋아', den: 'Loves a rainy day' },
    { no: 6,  r: 'common', sp: 'snail',    c: '#f2e2c4', c2: '#fbf3e3', c3: '#d79a6a', acc: 'none',    bg: ['#eef3df', '#d9e7c6'], ko: '느림보 달팽이', en: 'Slowpoke Snail', dko: '천천히 가도 꼭 도착해요', den: 'Slow, but always arrives' },
    { no: 7,  r: 'common', sp: 'ladybug',  c: '#f3e6d3', c2: '#fbf4ea', c3: '#e2574c', acc: 'none',    bg: ['#f2efe0', '#dfe8c8'], ko: '점박이 무당벌레', en: 'Dotty Ladybug', dko: '점이 일곱 개, 행운도 일곱 개', den: 'Seven dots, seven lucks' },
    { no: 8,  r: 'common', sp: 'mouse',    c: '#c9c2bb', c2: '#f3ede6', c3: '#f2b8b0', acc: 'flower',  bg: ['#f1ede4', '#e0dbcd'], ko: '들꽃 생쥐', en: 'Wildflower Mouse', dko: '꽃 한 송이면 하루가 행복', den: 'One flower makes its day' },
    { no: 9,  r: 'common', sp: 'duck',     c: '#ffe08a', c2: '#fff3c4', c3: '#f2a33a', acc: 'none',    bg: ['#eef4e4', '#d3e7d9'], ko: '아기 오리', en: 'Duckling', dko: '웅덩이만 보면 첨벙', den: 'Splashes in every puddle' },
    { no: 10, r: 'common', sp: 'acorn',    c: '#d9a066', c2: '#f3d6ae', c3: '#8a5a36', acc: 'none',    bg: ['#f3ecdc', '#e3d6b8'], ko: '도토리 꼬마', en: 'Acorn Kid', dko: '모자는 절대 안 벗어요', den: 'Never takes off its cap' },
    { no: 11, r: 'common', sp: 'mushroom', c: '#fbefe0', c2: '#fff8ef', c3: '#e2675a', acc: 'none',    bg: ['#eef3df', '#d6e5c4'], ko: '버섯 꼬마', en: 'Mushroom Kid', dko: '비 온 다음 날 쏙 나와요', den: 'Pops up after the rain' },
    { no: 12, r: 'common', sp: 'bee',      c: '#ffd55c', c2: '#fff0b8', c3: '#4a3b33', acc: 'none',    bg: ['#f4f1dc', '#e6e8c2'], ko: '꿀벌 붕붕', en: 'Buzzy Bee', dko: '꽃마다 인사하느라 바빠요', den: 'Busy saying hi to every flower' },
    { no: 13, r: 'common', sp: 'mole',     c: '#7d6a63', c2: '#c9b8ad', c3: '#f2a0a8', acc: 'flower',  bg: ['#efe8da', '#ddd0b8'], ko: '꼬마 두더지', en: 'Little Mole', dko: '땅속에서 꽃을 키워요', den: 'Grows flowers underground' },
    { no: 14, r: 'common', sp: 'sparrow',  c: '#b98c66', c2: '#f3e3cf', c3: '#7a5a42', acc: 'none',    bg: ['#eef2e2', '#d8e4cc'], ko: '아기 참새', en: 'Baby Sparrow', dko: '아침마다 노래 연습', den: 'Practises a song every morning' },
    // 반짝 10
    { no: 15, r: 'shiny', sp: 'deer',      c: '#d6a274', c2: '#f6e6d2', c3: '#fff7ec', acc: 'none',    bg: ['#eaf3ea', '#cfe5d3'], ko: '꽃사슴', en: 'Spotted Fawn', dko: '등의 점은 별자리 모양', den: 'Its spots form a constellation' },
    { no: 16, r: 'shiny', sp: 'fox',       c: '#f0a066', c2: '#fff4e6', c3: '#5b4a42', acc: 'none',    bg: ['#f4eedf', '#ead8bd'], ko: '아기 여우', en: 'Fox Kit', dko: '꼬리가 몸보다 커요', den: 'Its tail is bigger than it is' },
    { no: 17, r: 'shiny', sp: 'raccoon',   c: '#a9a39c', c2: '#efe9e1', c3: '#5c534d', acc: 'none',    bg: ['#eceee3', '#d6dccb'], ko: '장난꾸러기 너구리', en: 'Cheeky Raccoon', dko: '눈가 무늬는 타고난 가면', den: 'Born with a little mask' },
    { no: 18, r: 'shiny', sp: 'otter',     c: '#9c7a5e', c2: '#eadbc8', c3: '#7fc3d8', acc: 'shell',   bg: ['#e4f1ef', '#c6e3e0'], ko: '개울 수달', en: 'Brook Otter', dko: '제일 예쁜 조개를 아껴요', den: 'Treasures its prettiest shell' },
    { no: 19, r: 'shiny', sp: 'butterfly', c: '#fbe9f0', c2: '#fff7fa', c3: '#b9a2e8', acc: 'none',    bg: ['#f1eef6', '#e0d9ee'], ko: '라일락 나비', en: 'Lilac Butterfly', dko: '날개에서 꽃향기가 나요', den: 'Its wings smell of flowers' },
    { no: 20, r: 'shiny', sp: 'firefly',   c: '#5d6b7a', c2: '#cfd8e1', c3: '#fff27a', acc: 'none',    bg: ['#2f3d48', '#4b5d5a'], ko: '반딧불이', en: 'Firefly', dko: '밤길을 살짝 밝혀 줘요', den: 'Lights the path at night' },
    { no: 21, r: 'shiny', sp: 'owl',       c: '#b08c6e', c2: '#f1e2cf', c3: '#f2b33a', acc: 'glasses', bg: ['#efeadb', '#dcd2b9'], ko: '책벌레 부엉이', en: 'Bookworm Owl', dko: '안경을 쓰면 박사님', den: 'A professor with glasses on' },
    { no: 22, r: 'shiny', sp: 'rabbit',    c: '#cfeedd', c2: '#f2fbf6', c3: '#f2b8b0', acc: 'clover',  bg: ['#e7f4e9', '#c8e6cf'], ko: '네잎 토끼', en: 'Clover Bunny', dko: '네잎클로버를 찾았어요', den: 'Found a four-leaf clover' },
    { no: 23, r: 'shiny', sp: 'bear',      c: '#f1b7b9', c2: '#fbe3e1', c3: '#d94f5c', acc: 'berry',   bg: ['#f7ece9', '#f0d6d3'], ko: '산딸기 곰', en: 'Berry Bear', dko: '산딸기잼을 제일 잘 만들어요', den: 'Makes the best berry jam' },
    { no: 24, r: 'shiny', sp: 'frog',      c: '#9ed4e6', c2: '#e3f4f8', c3: '#5ea9c4', acc: 'dew',     bg: ['#e3f1f3', '#c5e2e8'], ko: '이슬 개구리', en: 'Dewdrop Frog', dko: '이슬 한 방울을 보물처럼', den: 'Holds a dewdrop like treasure' },
    // 희귀 6
    { no: 25, r: 'rare', sp: 'owl',        c: '#5d6a9c', c2: '#dfe3f3', c3: '#ffe27a', acc: 'moon',    bg: ['#2e3657', '#55608f'], ko: '달빛 부엉이', en: 'Moonlight Owl', dko: '달님과 밤새 이야기해요', den: 'Chats with the moon all night' },
    { no: 26, r: 'rare', sp: 'fox',        c: '#e2704f', c2: '#fff1e4', c3: '#5b4a42', acc: 'maple',   bg: ['#f6e6d4', '#efcfae'], ko: '단풍 여우', en: 'Maple Fox', dko: '가을을 데려오는 여우', den: 'The fox who brings autumn' },
    { no: 27, r: 'rare', sp: 'deer',       c: '#e8c7a2', c2: '#fbf1e4', c3: '#fff7ec', acc: 'flowercrown', bg: ['#f3ecf2', '#e2d6e6'], ko: '꽃관 사슴', en: 'Flower-Crown Deer', dko: '봄꽃으로 왕관을 엮어요', den: 'Weaves crowns from spring flowers' },
    { no: 28, r: 'rare', sp: 'raccoon',    c: '#8f8a86', c2: '#ece6de', c3: '#4f4844', acc: 'lantern', bg: ['#33403d', '#56665c'], ko: '등불 너구리', en: 'Lantern Raccoon', dko: '길 잃은 친구를 찾아 줘요', den: 'Finds friends who got lost' },
    { no: 29, r: 'rare', sp: 'squirrel',   c: '#b8785a', c2: '#f4e0cc', c3: '#7c9a6a', acc: 'letter',  bg: ['#eef0e2', '#d8dfc4'], ko: '우체부 다람쥐', en: 'Postman Squirrel', dko: '숲속 편지는 내가 배달', den: 'Delivers every forest letter' },
    { no: 30, r: 'rare', sp: 'sheep',      c: '#ffffff', c2: '#f3e9de', c3: '#7d6a63', acc: 'bell',    bg: ['#e6eef6', '#cddcec'], ko: '구름 양', en: 'Cloud Sheep', dko: '털이 구름처럼 폭신해요', den: 'Wool as soft as a cloud' },
    // 영웅 3
    { no: 31, r: 'hero', sp: 'bear',       c: '#7d5a40', c2: '#e1c6a3', c3: '#5f8f4e', acc: 'cape',    bg: ['#dfe9d3', '#a9c79a'], ko: '숲지기 곰', en: 'Forest Keeper Bear', dko: '숲을 지키는 든든한 대장', den: 'The trusty keeper of the woods' },
    { no: 32, r: 'hero', sp: 'deer',       c: '#f4f1ff', c2: '#ffffff', c3: '#c9b8ff', acc: 'stars',   bg: ['#353a6b', '#6b6fb0'], ko: '별빛 사슴', en: 'Starlight Deer', dko: '뿔 끝에서 별이 반짝여요', den: 'Stars twinkle on its antlers' },
    { no: 33, r: 'hero', sp: 'fairy',      c: '#ffe7ef', c2: '#fff8fb', c3: '#9fd8c4', acc: 'wand',    bg: ['#f4e6f0', '#d9eee6'], ko: '꽃바람 요정', en: 'Petal Breeze Fairy', dko: '바람에 꽃잎을 실어 보내요', den: 'Sends petals on the breeze' },
    // 전설 2
    { no: 34, r: 'legend', sp: 'spirit',   c: '#9cc58a', c2: '#e8f3dc', c3: '#7a5a3c', acc: 'none',    bg: ['#24412f', '#5f8f5a'], ko: '고목 정령', en: 'Old Tree Spirit', dko: '천 년 동안 숲을 지켜 왔어요', den: 'Has watched the woods for a thousand years' },
    { no: 35, r: 'legend', sp: 'squirrel', c: '#f2c14e', c2: '#fff2c7', c3: '#c48a1c', acc: 'crown',   bg: ['#4a3a1c', '#a07a2a'], ko: '황금 도토리 다람쥐', en: 'Golden Acorn Squirrel', dko: '황금 도토리의 주인', den: 'Keeper of the golden acorn' },
    // 무지개 1
    { no: 36, r: 'rainbow', sp: 'fox',     c: '#fff6fb', c2: '#ffffff', c3: '#8a7bd8', acc: 'star',    bg: ['#2b2f5c', '#7b5aa8'], ko: '무지개 여우', en: 'Rainbow Fox', dko: '꼬리 끝에 무지개가 걸려요', den: 'A rainbow hangs from its tail' }
  ];
  CARDS.forEach(function (c) { c.set = 1; c.n = c.no; c.id = 'f' + (c.no < 10 ? '0' : '') + c.no; });

  /* ---------- set 2 · 바다 친구들 (opens when set 1 is complete) ----------
     Same rarity split as set 1. `no` keeps counting (37–72) so every card's
     backdrop seed differs; `n` is the number printed on the card (1–36). */
  var SEA = [
    // 일반 14
    { r: 'common', sp: 'fish',     c: '#ffb36b', c2: '#fff1de', c3: '#f2885a', acc: 'none',    bg: ['#e3f4f6', '#bfe3ea'], ko: '방울 물고기', en: 'Bubble Fish', dko: '말할 때마다 방울이 퐁퐁', den: 'Bubbles pop out when it talks' },
    { r: 'common', sp: 'crab',     c: '#f2766a', c2: '#ffe3da', c3: '#c9564c', acc: 'none',    bg: ['#f4efe2', '#e6dcc0'], ko: '꼬마 꽃게', en: 'Little Crab', dko: '옆으로 걷기 대장', den: 'Champion of walking sideways' },
    { r: 'common', sp: 'starfish', c: '#f6a6a0', c2: '#ffe6e2', c3: '#e07a72', acc: 'none',    bg: ['#e6f3f2', '#c6e4e3'], ko: '분홍 불가사리', en: 'Pink Starfish', dko: '밤마다 하늘 별에게 손 흔들기', den: 'Waves at the stars every night' },
    { r: 'common', sp: 'clam',     c: '#d9c8ef', c2: '#fbf6ff', c3: '#a994d6', acc: 'none',    bg: ['#e9eef7', '#cfdaee'], ko: '진주 조개', en: 'Pearl Clam', dko: '입 안에 작은 진주를 품었어요', den: 'Hides a tiny pearl inside' },
    { r: 'common', sp: 'jelly',    c: '#f9d4e6', c2: '#fff1f7', c3: '#e9a6c6', acc: 'none',    bg: ['#e2f1f7', '#c2e0ee'], ko: '둥실 해파리', en: 'Drifty Jelly', dko: '물결 따라 둥실둥실', den: 'Drifts wherever the waves go' },
    { r: 'common', sp: 'fish',     c: '#ffe07a', c2: '#fff6d2', c3: '#5ea9c4', acc: 'stripes', bg: ['#e3f4f6', '#c4e5e9'], ko: '줄무늬 물고기', en: 'Stripy Fish', dko: '줄무늬는 매일 다시 그려요', den: 'Redraws its stripes every day' },
    { r: 'common', sp: 'puffer',   c: '#f3e2a6', c2: '#fff8e0', c3: '#c9a85a', acc: 'none',    bg: ['#e4f2ef', '#c5e3dc'], ko: '동글 복어', en: 'Round Puffer', dko: '놀라면 두 배로 동그래져요', den: 'Gets twice as round when surprised' },
    { r: 'common', sp: 'seahorse', c: '#f7b97c', c2: '#fff0dc', c3: '#e0915a', acc: 'none',    bg: ['#e3f2f4', '#c3e2e6'], ko: '꼬마 해마', en: 'Little Seahorse', dko: '꼬리로 해초를 꼭 잡아요', den: 'Holds the seaweed with its tail' },
    { r: 'common', sp: 'penguin',  c: '#4c5a6b', c2: '#ffffff', c3: '#f2a33a', acc: 'none',    bg: ['#e8f2f8', '#cbe0ee'], ko: '아기 펭귄', en: 'Baby Penguin', dko: '뒤뚱뒤뚱 걸어도 수영은 1등', den: 'Waddles, but swims like a pro' },
    { r: 'common', sp: 'turtle',   c: '#9fd08a', c2: '#e3f2d6', c3: '#6f9a58', acc: 'none',    bg: ['#f3efe0', '#e3d9bb'], ko: '아기 거북', en: 'Baby Turtle', dko: '처음 바다로 가는 날', den: 'Heading to the sea for the first time' },
    { r: 'common', sp: 'octopus',  c: '#f29a8e', c2: '#ffe2dc', c3: '#d9776c', acc: 'none',    bg: ['#e4f1f4', '#c4e1e8'], ko: '꼬마 문어', en: 'Little Octopus', dko: '손이 여덟 개라 정리가 빨라요', den: 'Eight arms make tidying quick' },
    { r: 'common', sp: 'seal',     c: '#c9cfd6', c2: '#f3f5f7', c3: '#8a96a3', acc: 'none',    bg: ['#e7f1f6', '#cadfea'], ko: '아기 물범', en: 'Seal Pup', dko: '바위 위 낮잠이 최고', den: 'Loves a nap on a warm rock' },
    { r: 'common', sp: 'sparrow',  c: '#f6f4ef', c2: '#ffffff', c3: '#9aa6b2', acc: 'none',    bg: ['#e6f2f7', '#c8e1ec'], ko: '아기 갈매기', en: 'Baby Gull', dko: '파도 소리에 맞춰 노래해요', den: 'Sings along with the waves' },
    { r: 'common', sp: 'crab',     c: '#f0a86a', c2: '#ffeedd', c3: '#c97c45', acc: 'conch',   bg: ['#f4eee0', '#e5d9bc'], ko: '소라게', en: 'Hermit Crab', dko: '집이 작아지면 이사 가요', den: 'Moves when its shell gets small' },
    // 반짝 10
    { r: 'shiny', sp: 'dolphin',   c: '#8fc3e6', c2: '#e6f4fb', c3: '#5f9dc9', acc: 'none',    bg: ['#dff1f8', '#b9dff0'], ko: '아기 돌고래', en: 'Baby Dolphin', dko: '점프할 때 무지개가 떠요', den: 'Makes a rainbow when it jumps' },
    { r: 'shiny', sp: 'whale',     c: '#7fa8d8', c2: '#e3eefa', c3: '#5f86b8', acc: 'none',    bg: ['#dcecf7', '#b5d3ec'], ko: '아기 고래', en: 'Baby Whale', dko: '물 뿜기 연습 중', den: 'Practising its water spout' },
    { r: 'shiny', sp: 'otter',     c: '#a07c5e', c2: '#ecdcc8', c3: '#7fc3d8', acc: 'shell',   bg: ['#dff1f3', '#bde2e6'], ko: '해달', en: 'Sea Otter', dko: '배 위에 조개를 올려 둬요', den: 'Keeps a shell on its tummy' },
    { r: 'shiny', sp: 'penguin',   c: '#3f4d5e', c2: '#ffffff', c3: '#e2574c', acc: 'scarf',   bg: ['#e6f0f8', '#c6dcee'], ko: '목도리 펭귄', en: 'Scarf Penguin', dko: '차가운 바람도 끄떡없어요', den: 'Cold winds are no problem' },
    { r: 'shiny', sp: 'jelly',     c: '#c9b8ff', c2: '#f1ecff', c3: '#9fd8ff', acc: 'none',    bg: ['#2c3a5c', '#4a5f8a'], ko: '달빛 해파리', en: 'Moon Jelly', dko: '깊은 바다를 살짝 밝혀요', den: 'Softly lights the deep sea' },
    { r: 'shiny', sp: 'octopus',   c: '#f4b6d0', c2: '#ffe8f1', c3: '#e58fb6', acc: 'flower',  bg: ['#e9f1f6', '#cde0ea'], ko: '꽃 문어', en: 'Flower Octopus', dko: '바다 꽃을 머리에 꽂았어요', den: 'Wears a sea flower in its hair' },
    { r: 'shiny', sp: 'turtle',    c: '#8cc9b8', c2: '#dff2ec', c3: '#4f9a8a', acc: 'kelp',    bg: ['#dff1ec', '#bde2d8'], ko: '해초 거북', en: 'Kelp Turtle', dko: '해초 숲의 길을 다 알아요', den: 'Knows every path in the kelp' },
    { r: 'shiny', sp: 'puffer',    c: '#ffb0a0', c2: '#fff0ea', c3: '#e0806e', acc: 'none',    bg: ['#f4e9ec', '#ead3da'], ko: '산호 복어', en: 'Coral Puffer', dko: '산호 사이 숨바꼭질 대장', den: 'Hide-and-seek champ of the coral' },
    { r: 'shiny', sp: 'seahorse',  c: '#b9a2e8', c2: '#f1eaff', c3: '#8f78cf', acc: 'none',    bg: ['#ece9f7', '#d6d0ee'], ko: '보라 해마', en: 'Violet Seahorse', dko: '꼬리 끝이 동그랗게 말려요', den: 'Its tail curls into a circle' },
    { r: 'shiny', sp: 'fish',      c: '#7fe0d2', c2: '#e6fbf7', c3: '#ffe27a', acc: 'stripes', bg: ['#233a4f', '#3f6078'], ko: '네온 물고기', en: 'Neon Fish', dko: '어두울수록 더 빛나요', den: 'Glows brighter in the dark' },
    // 희귀 6
    { r: 'rare', sp: 'whale',      c: '#5d6a9c', c2: '#dfe3f3', c3: '#ffe27a', acc: 'moon',    bg: ['#262f52', '#4b578a'], ko: '밤바다 고래', en: 'Night Sea Whale', dko: '달을 보며 자장가를 불러요', den: 'Sings lullabies to the moon' },
    { r: 'rare', sp: 'seal',       c: '#b8c2cc', c2: '#eef2f5', c3: '#7d8a97', acc: 'lantern', bg: ['#2f3d4a', '#55697a'], ko: '등대 물범', en: 'Lighthouse Seal', dko: '배들에게 길을 비춰 줘요', den: 'Lights the way for the boats' },
    { r: 'rare', sp: 'crab',       c: '#e2574c', c2: '#ffe0da', c3: '#b8443b', acc: 'sailor',  bg: ['#e4eef7', '#c7d9ec'], ko: '선장 꽃게', en: 'Captain Crab', dko: '작은 배의 용감한 선장', den: 'Brave captain of a tiny boat' },
    { r: 'rare', sp: 'dolphin',    c: '#6fb5d8', c2: '#e0f2fa', c3: '#3f8fbf', acc: 'wave',    bg: ['#d9eef8', '#a9d6ee'], ko: '파도 돌고래', en: 'Wave Dolphin', dko: '파도를 타고 놀아요', den: 'Rides the waves for fun' },
    { r: 'rare', sp: 'octopus',    c: '#c99a7a', c2: '#f6e6da', c3: '#a07656', acc: 'letter',  bg: ['#eef0e6', '#d8dcc8'], ko: '우체부 문어', en: 'Postman Octopus', dko: '여덟 통을 한 번에 배달', den: 'Delivers eight letters at once' },
    { r: 'rare', sp: 'starfish',   c: '#ffd27a', c2: '#fff4d6', c3: '#e2a84a', acc: 'stars',   bg: ['#2f355f', '#5a5f99'], ko: '소원 불가사리', en: 'Wishing Starfish', dko: '하늘에서 떨어진 별이래요', den: 'They say it fell from the sky' },
    // 영웅 3
    { r: 'hero', sp: 'turtle',     c: '#7fb27a', c2: '#e1efd6', c3: '#4f7d55', acc: 'staff',   bg: ['#d6eadf', '#9fcbb2'], ko: '바다지기 거북', en: 'Sea Keeper Turtle', dko: '바다를 백 년 동안 지켰어요', den: 'Has guarded the sea for a century' },
    { r: 'hero', sp: 'whale',      c: '#eef0ff', c2: '#ffffff', c3: '#c9b8ff', acc: 'stars',   bg: ['#353a6b', '#6b6fb0'], ko: '별빛 고래', en: 'Starlight Whale', dko: '물을 뿜으면 별이 쏟아져요', den: 'Its spout showers stars' },
    { r: 'hero', sp: 'fairy',      c: '#dff4ff', c2: '#f6fcff', c3: '#8fd3f0', acc: 'wand',    bg: ['#e2eef8', '#cfe6f2'], ko: '물방울 요정', en: 'Droplet Fairy', dko: '물방울에 노래를 담아요', den: 'Puts songs inside water drops' },
    // 전설 2
    { r: 'legend', sp: 'spirit',   c: '#f6a6a0', c2: '#ffe6e2', c3: '#d9776c', acc: 'none', trunk: '#e07a72', bg: ['#1f3f4f', '#3f7f8f'], ko: '산호 정령', en: 'Coral Spirit', dko: '천 년 된 산호초의 마음', den: 'The heart of a thousand-year reef' },
    { r: 'legend', sp: 'clam',     c: '#f2c14e', c2: '#fff2c7', c3: '#c48a1c', acc: 'crown',   bg: ['#4a3a1c', '#a07a2a'], ko: '황금 진주 조개', en: 'Golden Pearl Clam', dko: '황금 진주의 주인', den: 'Keeper of the golden pearl' },
    // 무지개 1
    { r: 'rainbow', sp: 'whale',   c: '#fff6fb', c2: '#ffffff', c3: '#8a7bd8', acc: 'star',    bg: ['#2b2f5c', '#7b5aa8'], ko: '무지개 고래', en: 'Rainbow Whale', dko: '물을 뿜으면 무지개가 떠요', den: 'Its spout makes a rainbow' }
  ];
  SEA.forEach(function (c, i) { c.set = 2; c.n = i + 1; c.no = 36 + i + 1; c.id = 'o' + (c.n < 10 ? '0' : '') + c.n; });

  /* ---------- set 3 · 별빛 하늘 친구들 (opens when set 2 is complete) ----------
     36 cosmic / sky friends using proven chibi species shapes + starry aurora
     palettes so every single card renders crisp SVG with zero broken parts. */
  var SKY = [
    // 일반 14
    { r: 'common', sp: 'sheep',     c: '#f7f8ff', c2: '#e9edff', c3: '#a3b3f0', acc: 'none',        bg: ['#e8edff', '#c9d6ff'], ko: '솜사탕 구름 양', en: 'Cotton Cloud Sheep', dko: '낮잠 구름을 몰고 다녀요', den: 'Herds puffy nap clouds' },
    { r: 'common', sp: 'sparrow',   c: '#9fb6e8', c2: '#edf2ff', c3: '#6882bd', acc: 'none',        bg: ['#e6f0ff', '#c8dcfa'], ko: '하늘 참새', en: 'Sky Sparrow', dko: '구름 위에서 노래해요', den: 'Sings above the clouds' },
    { r: 'common', sp: 'duck',      c: '#d9ebff', c2: '#f5f9ff', c3: '#f2b84b', acc: 'none',        bg: ['#e3f0fb', '#c4ddf4'], ko: '종이비행기 오리', en: 'Glider Duckling', dko: '바람 타기가 특기예요', den: 'Loves riding the breeze' },
    { r: 'common', sp: 'rabbit',    c: '#f2ecff', c2: '#faf8ff', c3: '#c4a8f0', acc: 'stars',       bg: ['#eee8ff', '#d4c9f7'], ko: '달떡 토끼', en: 'Mooncake Bunny', dko: '별가루로 떡을 빚어요', den: 'Makes rice cakes with stardust' },
    { r: 'common', sp: 'squirrel',  c: '#c8b8e6', c2: '#f4efff', c3: '#8a74b8', acc: 'acorn',       bg: ['#ece7f8', '#d2c8ec'], ko: '별밤 다람쥐', en: 'Starry Squirrel', dko: '반짝이는 도토리를 모아요', den: 'Collects shiny star acorns' },
    { r: 'common', sp: 'firefly',   c: '#4e5d8c', c2: '#ced6f2', c3: '#fff27a', acc: 'none',        bg: ['#263158', '#415188'], ko: '꼬마 별똥벌레', en: 'Comet Firefly', dko: '작은 꼬리로 별길을 그려요', den: 'Draws tiny star trails' },
    { r: 'common', sp: 'butterfly', c: '#d8e9ff', c2: '#f4f9ff', c3: '#8fb4f2', acc: 'none',        bg: ['#e5efff', '#c6dcf8'], ko: '바람결 나비', en: 'Breeze Butterfly', dko: '날개마다 하늘빛이 담겨요', den: 'Carries sky blue on its wings' },
    { r: 'common', sp: 'starfish',  c: '#ffe494', c2: '#fff7d6', c3: '#e8a83c', acc: 'none',        bg: ['#2c345a', '#4f5d96'], ko: '노랑 하늘별', en: 'Sky Star', dko: '밤하늘에서 놀러 왔어요', den: 'Dropped by from the night sky' },
    { r: 'common', sp: 'jelly',     c: '#dce8ff', c2: '#f5f9ff', c3: '#b4a2f0', acc: 'none',        bg: ['#2a355c', '#50609a'], ko: '은하 해파리', en: 'Galaxy Jelly', dko: '별빛 바다를 유유히 떠다녀요', den: 'Drifts through a sea of stars' },
    { r: 'common', sp: 'bee',       c: '#ffe694', c2: '#fff7d8', c3: '#5a5f8c', acc: 'none',        bg: ['#e6ecff', '#cdd7f8'], ko: '별꿀 벌', en: 'Starhoney Bee', dko: '별꽃에서 꿀을 모아요', den: 'Gathers nectar from star blooms' },
    { r: 'common', sp: 'frog',      c: '#a8cbe8', c2: '#eaf4fc', c3: '#6f96c4', acc: 'dew',         bg: ['#e4f0f9', '#c4dcef'], ko: '구름 비 개구리', en: 'Raincloud Frog', dko: '첫 비 방울을 반겨요', den: 'Greets the first raindrop' },
    { r: 'common', sp: 'penguin',   c: '#3d4c7a', c2: '#f4f7ff', c3: '#f2c14e', acc: 'scarf',       bg: ['#2c3862', '#52649e'], ko: '별빛 펭귄', en: 'Starlight Penguin', dko: '별자리 지도를 외워요', den: 'Memorizes every constellation' },
    { r: 'common', sp: 'bear',      c: '#dfe6f5', c2: '#f7f9ff', c3: '#95aad6', acc: 'scarf',       bg: ['#e8eef9', '#cbd7ed'], ko: '눈꽃 아기곰', en: 'Snowflake Bear', dko: '겨울 바람에 콧노래', den: 'Hums in the winter breeze' },
    { r: 'common', sp: 'seal',      c: '#d6e2f5', c2: '#f5f8ff', c3: '#8fa6cc', acc: 'none',        bg: ['#e4edf8', '#c4d6ee'], ko: '안개 물범', en: 'Mist Seal', dko: '구름 침대 위가 제일 포근해', den: 'Loves sleeping on cloud beds' },
    // 반짝 10
    { r: 'shiny', sp: 'owl',        c: '#6e7cb8', c2: '#e4e8fa', c3: '#ffe27a', acc: 'glasses',     bg: ['#2c3560', '#4d5d9a'], ko: '별자리 부엉이', en: 'Astro Owl', dko: '망원경 대신 안경으로 봐요', den: 'Reads stars through its glasses' },
    { r: 'shiny', sp: 'fox',        c: '#9fb0f2', c2: '#f2f5ff', c3: '#5a62a8', acc: 'stars',       bg: ['#29325e', '#525fa0'], ko: '새벽 여우', en: 'Dawn Fox', dko: '동틀 녘에 살짝 나타나', den: 'Appears just before sunrise' },
    { r: 'shiny', sp: 'deer',       c: '#c8d6f5', c2: '#f4f7ff', c3: '#ffe494', acc: 'stars',       bg: ['#2b3564', '#5565a8'], ko: '유성 사슴', en: 'Meteor Fawn', dko: '뛰면 별가루가 흩날려요', den: 'Spreads stardust as it leaps' },
    { r: 'shiny', sp: 'rabbit',     c: '#ffe6f0', c2: '#fff7fa', c3: '#ffaecc', acc: 'moon',        bg: ['#3e345f', '#725d9a'], ko: '노을 토끼', en: 'Sunset Bunny', dko: '저녁 노을을 귀에 달았어요', den: 'Wears sunset on its ears' },
    { r: 'shiny', sp: 'sheep',      c: '#fff0f7', c2: '#ffffff', c3: '#f2a8c8', acc: 'bell',        bg: ['#f8e8f2', '#e6cfe6'], ko: '분홍 노을 양', en: 'Rosy Cloud Sheep', dko: '저녁 하늘을 닮았어요', den: 'Blushes like the evening sky' },
    { r: 'shiny', sp: 'raccoon',    c: '#8d96c4', c2: '#eaedf9', c3: '#4c5280', acc: 'lantern',     bg: ['#2a3154', '#4e598c'], ko: '별등 너구리', en: 'Starlantern Raccoon', dko: '은하수 길을 밝혀 줘요', den: 'Lights the Milky Way path' },
    { r: 'shiny', sp: 'butterfly',  c: '#f0e2ff', c2: '#fbf6ff', c3: '#a884f0', acc: 'stars',       bg: ['#352d5c', '#63529a'], ko: '자수정 나비', en: 'Amethyst Butterfly', dko: '밤꽃 향기를 따라 날아요', den: 'Follows the scent of night blooms' },
    { r: 'shiny', sp: 'duck',       c: '#fff0b8', c2: '#fffbe6', c3: '#ff9e70', acc: 'sailor',      bg: ['#e5efff', '#c8dcf8'], ko: '하늘선장 오리', en: 'Sky Captain Duck', dko: '구름 함대의 꼬마 대장', den: 'Tiny captain of the cloud fleet' },
    { r: 'shiny', sp: 'squirrel',   c: '#ffd9b0', c2: '#fff5e8', c3: '#d97a4a', acc: 'letter',      bg: ['#f4eaf2', '#d9d8f4'], ko: '구름 우체부', en: 'Cloud Postman', dko: '소원 편지를 배달해요', den: 'Delivers wish letters to stars' },
    { r: 'shiny', sp: 'otter',      c: '#889cc9', c2: '#edf1fa', c3: '#ffe28a', acc: 'shell',       bg: ['#27355c', '#4a5d96'], ko: '별강 수달', en: 'Starstream Otter', dko: '은하수에서 조약돌을 찾아요', den: 'Finds star pebbles in space' },
    // 희귀 6
    { r: 'rare', sp: 'whale',       c: '#8aa4eb', c2: '#eef3ff', c3: '#ffe494', acc: 'stars',       bg: ['#1f2a54', '#40569e'], ko: '구름 고래', en: 'Sky Whale', dko: '구름 사이를 헤엄쳐요', den: 'Swims gently among the clouds' },
    { r: 'rare', sp: 'owl',         c: '#48528a', c2: '#d9ddf2', c3: '#ffe680', acc: 'crown',       bg: ['#1f254a', '#424c85'], ko: '보름달 부엉이', en: 'Fullmoon Owl', dko: '보름달 밤의 현자예요', den: 'Sage of the full moon night' },
    { r: 'rare', sp: 'fox',         c: '#c8a6ff', c2: '#f7f2ff', c3: '#684ea8', acc: 'moon',        bg: ['#2c2254', '#5c469a'], ko: '초승달 여우', en: 'Crescent Fox', dko: '꼬리에 초승달을 걸어요', den: 'Hooks a crescent on its tail' },
    { r: 'rare', sp: 'deer',        c: '#9ce6e0', c2: '#edfcfa', c3: '#6ab8c4', acc: 'flowercrown', bg: ['#1f3e52', '#3f7690'], ko: '오로라 사슴', en: 'Aurora Deer', dko: '뿔에서 오로라가 흘러요', den: 'Auroras flow from its antlers' },
    { r: 'rare', sp: 'bear',        c: '#5a6298', c2: '#e2e5f5', c3: '#ffd56a', acc: 'cape',        bg: ['#222750', '#485192'], ko: '북극성 곰', en: 'Polaris Bear', dko: '길 잃은 밤의 이정표', den: 'A guiding star for lost nights' },
    { r: 'rare', sp: 'fairy',       c: '#e6f5ff', c2: '#ffffff', c3: '#95d6f5', acc: 'wand',        bg: ['#2a3f68', '#5c84ba'], ko: '별바람 요정', en: 'Starbreeze Fairy', dko: '소원을 바람에 띄워요', den: 'Floats wishes into the sky' },
    // 영웅 3
    { r: 'hero', sp: 'whale',       c: '#a8d6ff', c2: '#f2f9ff', c3: '#c89eff', acc: 'crown',       bg: ['#1d2858', '#5c489e'], ko: '은하수 고래', en: 'Milky Way Whale', dko: '별무리를 품고 떠다녀요', den: 'Carries galaxies on its back' },
    { r: 'hero', sp: 'fairy',       c: '#ffeef8', c2: '#ffffff', c3: '#ffd87a', acc: 'stars',       bg: ['#382860', '#7e5ab0'], ko: '새벽빛 요정', en: 'Firstlight Fairy', dko: '아침의 첫 빛을 켜요', den: 'Turns on the very first dawn' },
    { r: 'hero', sp: 'fox',         c: '#ffcf94', c2: '#fff7e8', c3: '#a870ff', acc: 'cape',        bg: ['#36244f', '#8a528a'], ko: '황혼 여우', en: 'Twilight Fox', dko: '낮과 밤의 경계를 지켜요', den: 'Guards the edge of day and night' },
    // 전설 2
    { r: 'legend', sp: 'spirit',    c: '#a6c4ff', c2: '#eef4ff', c3: '#ffe082', acc: 'crown',       bg: ['#1a224d', '#4c5da8'], ko: '별나무 정령', en: 'Star Tree Spirit', dko: '하늘 끝 별나무의 수호자', den: 'Guardian of the sky-end tree' },
    { r: 'legend', sp: 'deer',      c: '#ffe694', c2: '#fff9e0', c3: '#d49a2a', acc: 'crown',       bg: ['#3e2e14', '#9e7828'], ko: '황금 별빛 사슴', en: 'Golden Star Deer', dko: '천 개의 별을 품은 왕', den: 'Monarch wearing a thousand stars' },
    // 무지개 1
    { r: 'rainbow', sp: 'fairy',    c: '#fff7fc', c2: '#ffffff', c3: '#9580ff', acc: 'star',        bg: ['#242058', '#7d4ea8'], ko: '오로라 대요정', en: 'Aurora Archfairy', dko: '온 하늘을 무지개로 물들여요', den: 'Paints the whole sky in rainbows' }
  ];
  SKY.forEach(function (c, i) { c.set = 3; c.n = i + 1; c.no = 74 + i + 1; c.id = 's' + (c.n < 10 ? '0' : '') + c.n; });

  /* ---------- 완성 기념 카드 (one per set) ----------
     Given with the 500-coin bonus when a set is complete. Not part of the
     36 (progress, packs and "sell all" never see them) and cannot be sold. */
  var KEEPSAKES = [
    { set: 1, id: 'k1', no: 73, r: 'rainbow', keep: true, sp: 'rabbit', c: '#fff4e0', c2: '#fffaf2', c3: '#f2a0b8', acc: 'flowercrown', bg: ['#fff3d2', '#e8cf8e'], ko: '숲속 완성 토끼', en: 'Forest Finale Bunny', dko: '숲속 친구 36장을 다 모은 증표', den: 'Proof you found all 36 forest friends' },
    { set: 2, id: 'k2', no: 74, r: 'rainbow', keep: true, sp: 'otter',  c: '#d9b48a', c2: '#fff4e4', c3: '#8fc8ff', acc: 'crown',       bg: ['#dff3f6', '#e9d79a'], ko: '바다 완성 수달', en: 'Sea Finale Otter', dko: '바다 친구 36장을 다 모은 증표', den: 'Proof you found all 36 sea friends' },
    { set: 3, id: 'k3', no: 111, r: 'rainbow', keep: true, sp: 'deer',  c: '#f5f0ff', c2: '#ffffff', c3: '#ffd87a', acc: 'crown',       bg: ['#2b285c', '#8b72c8'], ko: '별빛 완성 사슴', en: 'Sky Finale Deer', dko: '하늘 친구 36장을 다 모은 증표', den: 'Proof you found all 36 sky friends' }
  ];
  function keepsakeOf(set) { return KEEPSAKES[(set === 3 ? 3 : (set === 2 ? 2 : 1)) - 1]; }

  var BY_ID = {};
  CARDS.concat(SEA, SKY, KEEPSAKES).forEach(function (c) { BY_ID[c.id] = c; });
  var ALL = CARDS.concat(SEA, SKY);

  var COMPLETE_BONUS_2 = 500;
  var COMPLETE_BONUS_3 = 800;
  var SETS = [
    { id: 1, ko: '숲속 친구들', en: 'Forest Friends', cards: CARDS, bonus: COMPLETE_BONUS },
    { id: 2, ko: '바다 친구들', en: 'Sea Friends', cards: SEA, bonus: COMPLETE_BONUS_2 },
    { id: 3, ko: '하늘 친구들', en: 'Sky Friends', cards: SKY, bonus: COMPLETE_BONUS_3 }
  ];
  var COLLECTION = { id: 1, ko: '숲속 친구들', en: 'Forest Friends', size: CARDS.length };

  /* ---------- random ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function rollRarity(rnd, premium) {
    var x = rnd() * 100, acc = 0, f = premium ? 'prem' : 'rate';
    for (var i = 0; i < RARITIES.length; i++) {
      acc += RARITIES[i][f];
      if (x < acc) return RARITIES[i].id;
    }
    return RARITIES[0].id;
  }

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }

  /* ---------- state ---------- */
  function newState() {
    return { v: 1, coins: START_COINS, owned: {}, packs: 0, sinceNew: 0, plays: 0,
             sold: 0, done: false, doneAt: null, seen: {},
             set: 1, done2: false, doneAt2: null, sinceNew2: 0,
             done3: false, doneAt3: null, sinceNew3: 0 };
  }

  /* per-set state fields: set 1 keeps the v1.0.0 names so old saves load as is */
  function key(name, n) { return n === 2 ? name + '2' : (n === 3 ? name + '3' : name); }
  function cardsOf(n) { return n === 3 ? SKY : (n === 2 ? SEA : CARDS); }
  function isDone(s, n) { return !!s[key('done', n || 1)]; }
  function doneAt(s, n) { return s[key('doneAt', n || 1)] || null; }
  function unlocked(s, n) { return n === 1 || (n === 2 && !!s.done) || (n === 3 && !!s.done2); }
  function activeSet(s) { return s.set === 3 && s.done2 ? 3 : (s.set === 2 && s.done ? 2 : 1); }
  function setActive(s, n) { if (!unlocked(s, n)) return false; s.set = (n === 3 ? 3 : (n === 2 ? 2 : 1)); return true; }

  function sanitize(raw) {
    var s = newState();
    if (!raw || typeof raw !== 'object') return s;
    var n = function (v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; };
    var day = function (v) { return typeof v === 'string' ? v.slice(0, 10) : null; };
    s.coins = raw.coins === undefined ? START_COINS : n(raw.coins);
    s.packs = n(raw.packs); s.sinceNew = Math.min(GUARANTEE_EVERY - 1, n(raw.sinceNew));
    s.sinceNew2 = Math.min(GUARANTEE_EVERY - 1, n(raw.sinceNew2));
    s.sinceNew3 = Math.min(GUARANTEE_EVERY - 1, n(raw.sinceNew3));
    s.plays = n(raw.plays); s.sold = n(raw.sold);
    s.done = !!raw.done; s.doneAt = day(raw.doneAt);
    s.done2 = s.done && !!raw.done2; s.doneAt2 = s.done2 ? day(raw.doneAt2) : null;
    s.done3 = s.done2 && !!raw.done3; s.doneAt3 = s.done3 ? day(raw.doneAt3) : null;
    s.set = s.done2 && raw.set === 3 ? 3 : (s.done && raw.set === 2 ? 2 : 1);
    if (raw.owned && typeof raw.owned === 'object') {
      for (var k in raw.owned) { if (BY_ID[k] && n(raw.owned[k]) > 0) s.owned[k] = Math.min(999, n(raw.owned[k])); }
    }
    if (raw.seen && typeof raw.seen === 'object') {
      for (var j in raw.seen) { if (BY_ID[j] && raw.seen[j]) s.seen[j] = 1; }
    }
    // keepsakes follow the done flags: a v1.0/v1.1 save that already finished
    // a set gets its card now, and nobody keeps one for an unfinished set
    KEEPSAKES.forEach(function (k) { if (isDone(s, k.set)) s.owned[k.id] = 1; else delete s.owned[k.id]; });
    return s;
  }

  function ownedCount(s, set) {
    var list = cardsOf(set || activeSet(s)), n = 0;
    list.forEach(function (c) { if (s.owned[c.id] > 0) n++; });
    return n;
  }
  function dupes(s, id) { return Math.max(0, (s.owned[id] || 0) - 1); }
  function packsToGuarantee(s, set) { return GUARANTEE_EVERY - s[key('sinceNew', set || activeSet(s))]; }

  function priceOf(kind) { return kind === 'premium' ? PREMIUM_PRICE : PACK_PRICE; }

  /* Open one pack of the active set (or of `set`). kind 'premium' is the
     300-coin 고급 팩 (better odds, same guarantee). Returns
     {set, kind, cards:[{id,isNew,guaranteed}], guaranteed, completed, bonus, keepsake}
     or null when there are not enough coins or the set is still locked. */
  function openPack(s, rnd, set, kind) {
    rnd = rnd || Math.random;
    set = set || activeSet(s);
    kind = kind === 'premium' ? 'premium' : 'basic';
    var price = priceOf(kind);
    if (!unlocked(s, set)) return null;
    if (s.coins < price) return null;
    var list = cardsOf(set), sk = key('sinceNew', set);
    s.coins -= price;
    var ids = [];
    for (var i = 0; i < PACK_SIZE; i++) {
      var r = rollRarity(rnd, kind === 'premium');
      var pool = list.filter(function (c) { return c.r === r; });
      ids.push(pick(pool, rnd).id);
    }
    var missing = list.filter(function (c) { return !s.owned[c.id]; });
    var anyNew = ids.some(function (id) { return !s.owned[id]; });
    var guaranteed = false;
    if (!anyNew && missing.length && s[sk] >= GUARANTEE_EVERY - 1) {
      ids[PACK_SIZE - 1] = pick(missing, rnd).id;
      guaranteed = true;
    }
    var out = [], gotNew = false;
    ids.forEach(function (id, idx) {
      var isNew = !s.owned[id];
      if (isNew) gotNew = true;
      s.owned[id] = Math.min(999, (s.owned[id] || 0) + 1);
      out.push({ id: id, isNew: isNew, guaranteed: guaranteed && idx === PACK_SIZE - 1 });
    });
    s.packs += 1;
    s[sk] = gotNew ? 0 : Math.min(GUARANTEE_EVERY - 1, s[sk] + 1);
    var completed = false, bonus = 0, keepsake = null, dk = key('done', set);
    if (!s[dk] && ownedCount(s, set) === list.length) {
      s[dk] = true; completed = true; bonus = SETS[set - 1].bonus; s.coins += bonus;
      keepsake = keepsakeOf(set).id; s.owned[keepsake] = 1;
      if (set === 1) s.set = 2;      // the next pack you buy is from 바다 친구들
    }
    return { set: set, kind: kind, cards: out, guaranteed: guaranteed, completed: completed, bonus: bonus, keepsake: keepsake };
  }

  function sellPrice(id) { return RARITIES[R_INDEX[BY_ID[id].r]].sell; }

  /* Sell one duplicate (never the last copy). Returns coins gained or 0. */
  function sellOne(s, id) {
    if (!BY_ID[id] || BY_ID[id].keep || dupes(s, id) < 1) return 0;
    s.owned[id] -= 1;
    var p = sellPrice(id);
    s.coins += p; s.sold += 1;
    return p;
  }

  /* Sell every duplicate up to and including 영웅. 전설·무지개 are sold one by
     one with a confirm, so a mis-tap can never lose them. */
  function bulkPreview(s, set) {
    var coins = 0, cards = 0;
    cardsOf(set || activeSet(s)).forEach(function (c) {
      if (R_INDEX[c.r] > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      coins += d * sellPrice(c.id); cards += d;
    });
    return { coins: coins, cards: cards };
  }
  function sellAllDupes(s, set) {
    set = set || activeSet(s);
    var got = bulkPreview(s, set);
    cardsOf(set).forEach(function (c) {
      if (R_INDEX[c.r] > R_INDEX.hero) return;
      var d = dupes(s, c.id);
      if (d > 0) { s.owned[c.id] -= d; s.sold += d; }
    });
    s.coins += got.coins;
    return got;
  }

  function miniReward(hits) {
    hits = Math.max(0, Math.min(5, Math.floor(hits) || 0));
    return { coins: MINI_REWARD[hits], grade: MINI_GRADE[hits] };
  }

  /* ======================= art ======================= */
  function h(n) { return Math.round(n * 10) / 10; }

  function eyes(x1, x2, y, big) {
    var rx = big ? 5.6 : 4.4, ry = big ? 6.4 : 5.4, s = '';
    [x1, x2].forEach(function (x) {
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + INK + '"/>' +
           '<circle cx="' + h(x - rx * 0.32) + '" cy="' + h(y - ry * 0.38) + '" r="' + h(rx * 0.42) + '" fill="#fff"/>' +
           '<circle cx="' + h(x + rx * 0.35) + '" cy="' + h(y + ry * 0.3) + '" r="' + h(rx * 0.2) + '" fill="#fff" opacity=".8"/>';
    });
    return s;
  }
  function cheeks(y, op) {
    return '<ellipse cx="40" cy="' + y + '" rx="6.5" ry="4" fill="' + BLUSH + '" opacity="' + (op || 0.6) + '"/>' +
           '<ellipse cx="80" cy="' + y + '" rx="6.5" ry="4" fill="' + BLUSH + '" opacity="' + (op || 0.6) + '"/>';
  }
  function mouth(y, kind) {
    if (kind === 'beak') return '<path d="M55 ' + y + ' Q60 ' + (y - 3) + ' 65 ' + y + ' Q60 ' + (y + 6) + ' 55 ' + y + 'Z" fill="#f2a33a" stroke="#d9872a" stroke-width="1"/>';
    if (kind === 'wide') return '<path d="M50 ' + y + ' Q60 ' + (y + 7) + ' 70 ' + y + '" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/>';
    return '<path d="M55.5 ' + y + ' Q57.8 ' + (y + 3.2) + ' 60 ' + y + ' Q62.2 ' + (y + 3.2) + ' 64.5 ' + y + '" fill="none" stroke="' + INK + '" stroke-width="1.9" stroke-linecap="round"/>';
  }
  function nose(y, col) { return '<ellipse cx="60" cy="' + y + '" rx="3.2" ry="2.3" fill="' + (col || INK) + '"/>'; }

  function bodyBase(c, opt) {
    opt = opt || {};
    var s = '';
    // feet + body + arms
    s += '<ellipse cx="49" cy="111" rx="8" ry="5" fill="' + (opt.feet || c.c) + '" stroke="rgba(58,47,42,.18)"/>';
    s += '<ellipse cx="71" cy="111" rx="8" ry="5" fill="' + (opt.feet || c.c) + '" stroke="rgba(58,47,42,.18)"/>';
    s += '<ellipse cx="60" cy="95" rx="23" ry="18" fill="' + (opt.body || c.c) + '"/>';
    if (!opt.noBelly) s += '<ellipse cx="60" cy="98" rx="13" ry="11" fill="' + c.c2 + '"/>';
    s += '<ellipse cx="38.5" cy="94" rx="6" ry="8" fill="' + (opt.body || c.c) + '" transform="rotate(20 38.5 94)"/>';
    s += '<ellipse cx="81.5" cy="94" rx="6" ry="8" fill="' + (opt.body || c.c) + '" transform="rotate(-20 81.5 94)"/>';
    return s;
  }
  function head(c, col) {
    return '<circle cx="60" cy="56" r="33" fill="' + (col || c.c) + '"/>' +
           '<ellipse cx="50" cy="38" rx="12" ry="6" fill="#fff" opacity=".22" transform="rotate(-20 50 38)"/>';
  }

  /* behind-the-body parts */
  function back(c) {
    switch (c.sp) {
      case 'squirrel':
        return '<path d="M84 104 C112 102 112 58 94 50 C106 66 98 82 86 84 Z" fill="' + c.c + '"/>' +
               '<path d="M88 96 C104 92 104 70 97 62 C101 76 96 86 88 88 Z" fill="' + c.c2 + '" opacity=".55"/>';
      case 'fox':
        return '<path d="M82 104 C114 104 116 70 100 60 C104 78 96 92 84 92 Z" fill="' + c.c + '"/>' +
               '<path d="M98 64 C104 70 106 80 103 88 C99 82 98 74 98 64 Z" fill="' + c.c2 + '"/>' +
               (c.r === 'rainbow' ? '<path d="M100 60 C108 66 112 76 110 88" fill="none" stroke="url(#rb' + c.id + ')" stroke-width="5" stroke-linecap="round"/>' : '');
      case 'raccoon':
        return '<path d="M82 106 C104 108 110 90 104 80 C100 92 94 98 84 98 Z" fill="' + c.c + '"/>' +
               '<path d="M96 101 L100 93 M101 96 L104 88" stroke="' + c.c3 + '" stroke-width="3" stroke-linecap="round"/>';
      case 'hedgehog':
        var sp = '';
        for (var i = 0; i < 9; i++) {
          var a = (-160 + i * 17.5) * Math.PI / 180, x = 60 + Math.cos(a) * 36, y = 58 + Math.sin(a) * 36,
              x2 = 60 + Math.cos(a) * 47, y2 = 58 + Math.sin(a) * 47;
          sp += '<path d="M' + h(x - 6 * Math.sin(a)) + ' ' + h(y + 6 * Math.cos(a)) + ' L' + h(x2) + ' ' + h(y2) + ' L' + h(x + 6 * Math.sin(a)) + ' ' + h(y - 6 * Math.cos(a)) + ' Z" fill="' + c.c3 + '"/>';
        }
        return sp;
      case 'butterfly': case 'fairy':
        return '<ellipse cx="34" cy="62" rx="22" ry="27" fill="' + c.c3 + '" opacity=".85" transform="rotate(-25 34 62)"/>' +
               '<ellipse cx="86" cy="62" rx="22" ry="27" fill="' + c.c3 + '" opacity=".85" transform="rotate(25 86 62)"/>' +
               '<ellipse cx="38" cy="92" rx="13" ry="15" fill="' + c.c3 + '" opacity=".7" transform="rotate(30 38 92)"/>' +
               '<ellipse cx="82" cy="92" rx="13" ry="15" fill="' + c.c3 + '" opacity=".7" transform="rotate(-30 82 92)"/>' +
               '<circle cx="30" cy="58" r="5" fill="#fff" opacity=".6"/><circle cx="90" cy="58" r="5" fill="#fff" opacity=".6"/>';
      case 'bee': case 'firefly':
        return '<ellipse cx="38" cy="78" rx="13" ry="9" fill="#fff" opacity=".75" transform="rotate(-35 38 78)"/>' +
               '<ellipse cx="82" cy="78" rx="13" ry="9" fill="#fff" opacity=".75" transform="rotate(35 82 78)"/>';
      case 'snail':
        return '<circle cx="84" cy="86" r="22" fill="' + c.c3 + '"/>' +
               '<path d="M84 86 m0 -14 a14 14 0 1 1 -13 9 a9 9 0 1 1 9 -5 a4 4 0 1 1 -1 4" fill="none" stroke="#fff4e6" stroke-width="3" stroke-linecap="round"/>';
      case 'ladybug':
        return '<ellipse cx="60" cy="92" rx="30" ry="22" fill="' + c.c3 + '"/>' +
               '<path d="M60 70 V114" stroke="' + INK + '" stroke-width="2"/>' +
               '<circle cx="46" cy="88" r="4.5" fill="' + INK + '"/><circle cx="74" cy="88" r="4.5" fill="' + INK + '"/>' +
               '<circle cx="44" cy="102" r="3.6" fill="' + INK + '"/><circle cx="76" cy="102" r="3.6" fill="' + INK + '"/>' +
               '<circle cx="53" cy="110" r="3" fill="' + INK + '"/><circle cx="67" cy="110" r="3" fill="' + INK + '"/>';
      case 'spirit':
        return '<path d="M20 70 C10 40 40 10 60 16 C80 10 110 40 100 70 C96 58 88 52 80 52 C70 40 50 40 40 52 C32 52 24 58 20 70 Z" fill="#5f8f4e"/>' +
               '<circle cx="28" cy="46" r="10" fill="#7fb06a"/><circle cx="92" cy="46" r="10" fill="#7fb06a"/><circle cx="60" cy="18" r="11" fill="#7fb06a"/>';
      case 'sparrow': case 'duck': case 'owl':
        return '<ellipse cx="36" cy="92" rx="9" ry="14" fill="' + c.c3 + '" transform="rotate(30 36 92)"/>' +
               '<ellipse cx="84" cy="92" rx="9" ry="14" fill="' + c.c3 + '" transform="rotate(-30 84 92)"/>';
      default: return '';
    }
  }

  /* ears / top of head, drawn before the head so they tuck in */
  function ears(c) {
    switch (c.sp) {
      case 'bear': case 'raccoon': case 'mole':
        if (c.sp === 'mole') return '';
        return '<circle cx="34" cy="30" r="11" fill="' + c.c + '"/><circle cx="34" cy="30" r="6" fill="' + c.c2 + '"/>' +
               '<circle cx="86" cy="30" r="11" fill="' + c.c + '"/><circle cx="86" cy="30" r="6" fill="' + c.c2 + '"/>';
      case 'mouse':
        return '<circle cx="31" cy="30" r="15" fill="' + c.c + '"/><circle cx="31" cy="30" r="9" fill="' + c.c3 + '"/>' +
               '<circle cx="89" cy="30" r="15" fill="' + c.c + '"/><circle cx="89" cy="30" r="9" fill="' + c.c3 + '"/>';
      case 'rabbit':
        return '<ellipse cx="46" cy="18" rx="8.5" ry="21" fill="' + c.c + '" transform="rotate(-10 46 18)"/><ellipse cx="46" cy="19" rx="4.5" ry="15" fill="' + c.c3 + '" transform="rotate(-10 46 19)"/>' +
               '<ellipse cx="74" cy="18" rx="8.5" ry="21" fill="' + c.c + '" transform="rotate(10 74 18)"/><ellipse cx="74" cy="19" rx="4.5" ry="15" fill="' + c.c3 + '" transform="rotate(10 74 19)"/>';
      case 'fox': case 'squirrel':
        var inner = c.sp === 'fox' ? c.c3 : c.c2;
        return '<path d="M30 40 L32 10 L52 28 Z" fill="' + c.c + '"/><path d="M34 34 L35 18 L46 28 Z" fill="' + inner + '"/>' +
               '<path d="M90 40 L88 10 L68 28 Z" fill="' + c.c + '"/><path d="M86 34 L85 18 L74 28 Z" fill="' + inner + '"/>';
      case 'deer':
        var ant = c.r === 'hero' ? '#e9e0ff' : '#b98a5e';
        return '<path d="M44 28 C40 16 36 10 30 6 M38 16 L30 18 M80 28 C84 16 88 10 94 6 M86 16 L94 18" stroke="' + ant + '" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
               '<ellipse cx="26" cy="44" rx="11" ry="6" fill="' + c.c + '" transform="rotate(25 26 44)"/>' +
               '<ellipse cx="94" cy="44" rx="11" ry="6" fill="' + c.c + '" transform="rotate(-25 94 44)"/>';
      case 'hedgehog': case 'otter':
        return '<circle cx="36" cy="32" r="7" fill="' + c.c + '"/><circle cx="84" cy="32" r="7" fill="' + c.c + '"/>';
      case 'owl':
        return '<path d="M30 34 L30 16 L46 28 Z" fill="' + c.c + '"/><path d="M90 34 L90 16 L74 28 Z" fill="' + c.c + '"/>';
      case 'sheep':
        return '<ellipse cx="24" cy="54" rx="10" ry="6" fill="#e9d9c8" transform="rotate(20 24 54)"/><ellipse cx="96" cy="54" rx="10" ry="6" fill="#e9d9c8" transform="rotate(-20 96 54)"/>';
      case 'bee': case 'firefly': case 'butterfly': case 'fairy': case 'ladybug':
        var tip = c.sp === 'firefly' ? c.c3 : (c.sp === 'bee' ? INK : c.c3);
        return '<path d="M50 28 Q44 12 38 10 M70 28 Q76 12 82 10" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
               '<circle cx="38" cy="10" r="4" fill="' + tip + '"/><circle cx="82" cy="10" r="4" fill="' + tip + '"/>';
      default: return '';
    }
  }

  /* face patterns + face */
  function face(c) {
    var s = '';
    switch (c.sp) {
      case 'frog':
        return '<circle cx="44" cy="30" r="12" fill="' + c.c + '"/><circle cx="76" cy="30" r="12" fill="' + c.c + '"/>' +
               '<circle cx="44" cy="30" r="8" fill="#fff"/><circle cx="76" cy="30" r="8" fill="#fff"/>' +
               eyes(44, 76, 31, false) + cheeks(62) + mouth(60, 'wide');
      case 'duck': case 'sparrow':
        return eyes(47, 73, 54, true) + cheeks(64) + mouth(62, 'beak') +
               (c.sp === 'duck' ? '<path d="M58 24 Q60 14 64 20 Q62 16 66 18" fill="none" stroke="' + c.c3 + '" stroke-width="2.5" stroke-linecap="round"/>' : '');
      case 'owl':
        s += '<circle cx="46" cy="54" r="11" fill="' + c.c2 + '"/><circle cx="74" cy="54" r="11" fill="' + c.c2 + '"/>';
        return s + eyes(46, 74, 54, true) + cheeks(68, 0.5) + mouth(64, 'beak');
      case 'raccoon':
        s += '<path d="M30 52 Q46 40 56 54 Q46 64 30 58 Z" fill="' + c.c3 + '"/><path d="M90 52 Q74 40 64 54 Q74 64 90 58 Z" fill="' + c.c3 + '"/>';
        s += '<ellipse cx="60" cy="68" rx="13" ry="9" fill="' + c.c2 + '"/>';
        return s + eyes(47, 73, 54, false) + nose(64) + mouth(68) + cheeks(66, 0.45);
      case 'fox':
        s += '<path d="M60 52 C50 58 36 62 30 60 C36 76 50 80 60 80 C70 80 84 76 90 60 C84 62 70 58 60 52 Z" fill="' + c.c2 + '"/>';
        return s + eyes(46, 74, 56, false) + nose(66) + mouth(69) + cheeks(66, 0.5);
      case 'bear': case 'hedgehog': case 'otter': case 'mouse': case 'mole': case 'sheep': case 'deer': case 'squirrel': case 'rabbit':
        if (c.sp === 'sheep') s += '<g fill="#fff">' + [[36, 30], [48, 22], [60, 20], [72, 22], [84, 30], [30, 44], [90, 44]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="11"/>'; }).join('') + '</g>';
        if (c.sp === 'deer') s += '<circle cx="42" cy="38" r="2.6" fill="' + c.c3 + '"/><circle cx="78" cy="36" r="2.2" fill="' + c.c3 + '"/><circle cx="70" cy="30" r="1.8" fill="' + c.c3 + '"/>';
        var muz = (c.sp === 'bear' || c.sp === 'otter' || c.sp === 'hedgehog' || c.sp === 'mole' || c.sp === 'deer');
        if (muz) s += '<ellipse cx="60" cy="68" rx="12" ry="8.5" fill="' + c.c2 + '"/>';
        s += eyes(47, 73, 55, c.sp === 'mouse' || c.sp === 'rabbit');
        s += nose(c.sp === 'mole' ? 65 : 64, c.sp === 'mole' ? '#f2a0a8' : (c.sp === 'rabbit' || c.sp === 'mouse' ? '#e98f8a' : INK));
        if (c.sp === 'otter' || c.sp === 'mouse') s += '<path d="M44 66 H34 M44 70 L35 73 M76 66 H86 M76 70 L85 73" stroke="' + INK + '" stroke-width="1.2" opacity=".5" stroke-linecap="round"/>';
        return s + mouth(67) + cheeks(65);
      case 'mushroom':
        return '<path d="M18 52 C18 18 102 18 102 52 C102 60 18 60 18 52 Z" fill="' + c.c3 + '"/>' +
               '<circle cx="38" cy="36" r="6" fill="#fff8ef"/><circle cx="62" cy="28" r="7" fill="#fff8ef"/><circle cx="84" cy="40" r="5" fill="#fff8ef"/>' +
               eyes(48, 72, 66, false) + cheeks(74) + mouth(76);
      case 'acorn':
        return '<path d="M22 50 C22 22 98 22 98 50 Z" fill="' + c.c3 + '"/>' +
               '<path d="M30 40 L90 40 M26 47 L94 47 M40 30 L80 30" stroke="#6f4826" stroke-width="2" opacity=".6"/>' +
               '<path d="M60 24 Q62 12 70 10" stroke="#6f4826" stroke-width="4" fill="none" stroke-linecap="round"/>' +
               eyes(48, 72, 64, false) + cheeks(72) + mouth(74);
      case 'spirit':
        s += '<path d="M44 52 Q48 62 44 74 M76 52 Q72 62 76 74 M54 80 Q60 86 66 80" stroke="' + c.c3 + '" stroke-width="2" fill="none" opacity=".45"/>';
        return s + eyes(48, 72, 58, false) + cheeks(66) + mouth(68);
      default:
        return eyes(47, 73, 55, false) + cheeks(65) + mouth(66);
    }
  }

  function bodyFor(c) {
    switch (c.sp) {
      case 'snail':
        return '<path d="M20 112 C22 96 40 92 60 98 L96 106 C100 112 96 114 88 114 L24 114 Z" fill="' + c.c + '"/>';
      case 'ladybug':
        return '<ellipse cx="49" cy="113" rx="7" ry="4" fill="' + INK + '"/><ellipse cx="71" cy="113" rx="7" ry="4" fill="' + INK + '"/>';
      case 'bee':
        return bodyBase(c, { noBelly: true }) + '<path d="M40 92 H80 M40 102 H80" stroke="' + c.c3 + '" stroke-width="5" opacity=".85"/>';
      case 'firefly':
        return bodyBase(c, { noBelly: true }) + '<ellipse cx="60" cy="104" rx="16" ry="10" fill="' + c.c3 + '"/><ellipse cx="60" cy="104" rx="24" ry="16" fill="' + c.c3 + '" opacity=".25"/>';
      case 'spirit':
        return '<path d="M38 118 C40 100 42 86 46 80 L74 80 C78 86 80 100 82 118 Z" fill="' + (c.trunk || '#8a6a48') + '"/>' +
               '<path d="M50 118 Q52 100 54 88 M66 118 Q66 104 70 90" stroke="#6f5236" stroke-width="2" fill="none"/>' +
               '<path d="M38 118 Q30 116 26 118 M82 118 Q90 116 94 118" stroke="' + (c.trunk || '#8a6a48') + '" stroke-width="5" stroke-linecap="round"/>';
      case 'mushroom':
        return bodyBase(c, { body: c.c2 });
      case 'sheep':
        return bodyBase(c, { feet: '#7d6a63' });
      default: return bodyBase(c);
    }
  }

  function headFor(c) {
    if (c.sp === 'snail' || c.sp === 'ladybug') return head(c);
    if (c.sp === 'spirit') return '<circle cx="60" cy="60" r="27" fill="' + c.c + '"/>';
    if (c.sp === 'sheep') return head(c, '#f3e9de');
    if (c.sp === 'mushroom' || c.sp === 'acorn') return '<ellipse cx="60" cy="62" rx="30" ry="27" fill="' + c.c + '"/>';
    return head(c);
  }

  /* accessories in front */
  function acc(c) {
    switch (c.acc) {
      case 'acorn':
        return '<ellipse cx="60" cy="94" rx="8" ry="9" fill="#c98a4a"/><path d="M51 90 C51 82 69 82 69 90 Z" fill="#7a5032"/>';
      case 'leafhat':
        return '<path d="M60 26 C48 8 30 14 34 24 C42 28 54 28 60 26 Z" fill="#7fbf6a"/><path d="M60 26 C70 6 88 10 86 20 C78 26 66 28 60 26 Z" fill="#9ad07f"/><path d="M60 26 V20" stroke="#5f9a4a" stroke-width="2.5"/>';
      case 'scarf':
        return '<path d="M36 82 Q60 92 84 82 L84 88 Q60 98 36 88 Z" fill="' + c.c3 + '"/><path d="M70 88 L76 106 L68 104 L64 90 Z" fill="' + c.c3 + '"/>';
      case 'berry':
        return '<circle cx="82" cy="90" r="7" fill="#d94f5c"/><circle cx="80" cy="87" r="1.8" fill="#fff" opacity=".7"/><path d="M80 83 L84 80 L86 84" fill="#5f9a4a"/>';
      case 'flower':
        return '<g transform="translate(83 30)">' + [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="0" cy="-5" rx="3.6" ry="5" fill="' + c.c3 + '" transform="rotate(' + a + ')"/>'; }).join('') + '<circle r="3" fill="#ffd55c"/></g>';
      case 'shell':
        return '<path d="M52 96 L60 84 L68 96 Z" fill="#f7c9b6"/><path d="M56 96 L60 86 M64 96 L60 86" stroke="#e7a58e" stroke-width="1.2"/>';
      case 'glasses':
        return '<circle cx="46" cy="54" r="9" fill="none" stroke="' + INK + '" stroke-width="2"/><circle cx="74" cy="54" r="9" fill="none" stroke="' + INK + '" stroke-width="2"/><path d="M55 54 H65" stroke="' + INK + '" stroke-width="2"/>';
      case 'clover':
        return '<g transform="translate(84 92)">' + [0, 90, 180, 270].map(function (a) { return '<circle cx="0" cy="-4.5" r="4.6" fill="#5fae6a" transform="rotate(' + (a + 45) + ')"/>'; }).join('') + '<path d="M0 0 L3 10" stroke="#4d8f57" stroke-width="2"/></g>';
      case 'dew':
        return '<path d="M60 84 C54 92 54 98 60 100 C66 98 66 92 60 84 Z" fill="#bfe8f5" stroke="#7fc3d8"/><circle cx="58" cy="94" r="1.6" fill="#fff"/>';
      case 'moon':
        return '<path d="M94 14 A12 12 0 1 0 104 30 A9 9 0 1 1 94 14 Z" fill="' + c.c3 + '"/>';
      case 'maple':
        return '<path d="M82 22 l3 6 6 -2 -3 6 6 3 -7 2 1 6 -6 -4 -6 4 1 -6 -7 -2 6 -3 -3 -6 6 2 Z" fill="#e2704f" stroke="#c4553a" stroke-width=".8"/>';
      case 'flowercrown':
        return [[38, 30, '#f2a0b8'], [50, 24, '#ffe08a'], [60, 22, '#b9a2e8'], [70, 24, '#f2a0b8'], [82, 30, '#ffe08a']].map(function (p) {
          return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="5.5" fill="' + p[2] + '"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="2" fill="#fff8ef"/>';
        }).join('');
      case 'lantern':
        return '<path d="M84 76 V84" stroke="' + INK + '" stroke-width="1.5"/><rect x="77" y="84" width="14" height="16" rx="5" fill="#ffd27a"/><rect x="77" y="84" width="14" height="16" rx="5" fill="#ffe9a8" opacity=".6"/><circle cx="84" cy="92" r="14" fill="#ffe27a" opacity=".25"/>';
      case 'letter':
        return '<rect x="48" y="88" width="24" height="16" rx="2" fill="#fffaf0" stroke="#d8c4a8"/><path d="M48 89 L60 98 L72 89" fill="none" stroke="#d8c4a8"/><circle cx="60" cy="98" r="2.6" fill="#e2574c"/>' +
               '<path d="M34 80 Q60 88 86 80" stroke="' + c.c3 + '" stroke-width="3" fill="none"/>';
      case 'bell':
        return '<path d="M40 82 Q60 90 80 82" stroke="#e07a5f" stroke-width="4" fill="none"/><circle cx="60" cy="90" r="5" fill="#ffd55c" stroke="#d9a53a"/>';
      case 'cape':
        return '<path d="M34 84 Q60 96 86 84 L90 110 Q60 104 30 110 Z" fill="' + c.c3 + '" opacity=".92"/>' +
               '<path d="M94 50 V114" stroke="#8a6a48" stroke-width="4" stroke-linecap="round"/><circle cx="94" cy="48" r="6" fill="#9ad07f"/>' +
               '<path d="M42 30 Q50 20 60 28 Q70 20 78 30" fill="#7fbf6a"/>';
      case 'stars':
        return '<path d="M30 6 l2 5 5 0 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 0 Z" fill="#fff6b0"/><path d="M90 6 l2 5 5 0 -4 3 2 5 -5 -3 -5 3 2 -5 -4 -3 5 0 Z" fill="#fff6b0"/><circle cx="60" cy="34" r="3" fill="#fff6b0"/>';
      case 'wand':
        return '<path d="M84 100 L98 72" stroke="#c9a46a" stroke-width="3" stroke-linecap="round"/><path d="M98 64 l2.6 5.4 5.8.8 -4.2 4 1 5.8 -5.2 -2.8 -5.2 2.8 1 -5.8 -4.2 -4 5.8 -.8 Z" fill="#ffe27a"/>' +
               [[46, 28, '#f2a0b8'], [60, 24, '#9fd8c4'], [74, 28, '#f2a0b8']].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4.5" fill="' + p[2] + '"/>'; }).join('');
      case 'crown':
        return '<path d="M42 28 L46 12 L54 22 L60 8 L66 22 L74 12 L78 28 Z" fill="#ffd84d" stroke="#c48a1c" stroke-width="1.5"/><circle cx="60" cy="20" r="2.6" fill="#e2574c"/>' +
               '<ellipse cx="60" cy="94" rx="9" ry="10" fill="#ffd84d" stroke="#c48a1c"/><path d="M50 90 C50 80 70 80 70 90 Z" fill="#c48a1c"/>';
      case 'star':
        return '<path d="M60 10 l3.5 7.2 7.8 1.1 -5.6 5.4 1.3 7.8 -7 -3.7 -7 3.7 1.3 -7.8 -5.6 -5.4 7.8 -1.1 Z" fill="#ffe27a" stroke="#f2b33a"/>';
      default: return '';
    }
  }

  /* ---------- set 2 sea creatures (whole figure: back + body + head + face) ---------- */
  var SEA_SP = { fish: 1, crab: 1, starfish: 1, clam: 1, jelly: 1, puffer: 1, seahorse: 1, penguin: 1, turtle: 1, octopus: 1, seal: 1, dolphin: 1, whale: 1 };
  function hi(x, y, rx, ry) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="#fff" opacity=".22" transform="rotate(-20 ' + x + ' ' + y + ')"/>'; }
  function blush(x1, x2, y) {
    return '<ellipse cx="' + x1 + '" cy="' + y + '" rx="5.5" ry="3.4" fill="' + BLUSH + '" opacity=".6"/><ellipse cx="' + x2 + '" cy="' + y + '" rx="5.5" ry="3.4" fill="' + BLUSH + '" opacity=".6"/>';
  }
  function seaFigure(c) {
    var s = '', i;
    switch (c.sp) {
      case 'fish':
        s += '<path d="M88 66 L112 46 Q106 66 112 86 Z" fill="' + c.c3 + '"/>';
        s += '<path d="M44 40 Q58 20 74 38 Z" fill="' + c.c3 + '"/>';
        s += '<ellipse cx="58" cy="66" rx="36" ry="30" fill="' + c.c + '"/>' + hi(46, 48, 11, 5);
        s += '<ellipse cx="56" cy="80" rx="20" ry="11" fill="' + c.c2 + '"/>';
        if (c.acc === 'stripes') s += '<path d="M70 40 Q76 66 70 92 M82 46 Q87 66 82 86" stroke="' + c.c3 + '" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/>';
        s += '<ellipse cx="66" cy="78" rx="8" ry="4" fill="' + c.c3 + '" transform="rotate(25 66 78)"/>';
        return s + eyes(44, 64, 60, true) + blush(36, 72, 71) + mouth(72) +
          '<circle cx="28" cy="50" r="3.5" fill="none" stroke="#fff" stroke-width="1.5" opacity=".8"/><circle cx="22" cy="40" r="2.4" fill="none" stroke="#fff" stroke-width="1.3" opacity=".7"/>';
      case 'puffer':
        for (i = 0; i < 14; i++) {
          var a = i / 14 * Math.PI * 2, x1 = h(60 + Math.cos(a) * 32), y1 = h(64 + Math.sin(a) * 32);
          var x2 = h(60 + Math.cos(a) * 42), y2 = h(64 + Math.sin(a) * 42);
          s += '<path d="M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2 + '" stroke="' + c.c3 + '" stroke-width="4" stroke-linecap="round"/>';
        }
        s += '<circle cx="60" cy="64" r="34" fill="' + c.c + '"/>' + hi(48, 44, 12, 6);
        s += '<ellipse cx="60" cy="80" rx="22" ry="13" fill="' + c.c2 + '"/>';
        s += '<ellipse cx="24" cy="70" rx="7" ry="4" fill="' + c.c3 + '" transform="rotate(-25 24 70)"/><ellipse cx="96" cy="70" rx="7" ry="4" fill="' + c.c3 + '" transform="rotate(25 96 70)"/>';
        return s + eyes(47, 73, 58, true) + cheeks(70) + '<ellipse cx="60" cy="73" rx="4" ry="3.4" fill="' + INK + '"/>';
      case 'octopus':
        [[30, 112], [42, 116], [54, 118], [66, 118], [78, 116], [90, 112]].forEach(function (p, k) {
          var sx = 36 + k * 9.6, mx = h((sx + p[0]) / 2 + (k % 2 ? 6 : -6));
          s += '<path d="M' + h(sx) + ' 76 Q' + mx + ' 98 ' + p[0] + ' ' + p[1] + '" stroke="' + c.c + '" stroke-width="9" fill="none" stroke-linecap="round"/>';
          s += '<circle cx="' + h((sx + p[0]) / 2) + '" cy="' + h(96 + (k % 2) * 2) + '" r="1.8" fill="' + c.c2 + '"/>';
        });
        s += '<ellipse cx="60" cy="52" rx="33" ry="31" fill="' + c.c + '"/>' + hi(48, 34, 11, 6);
        s += '<path d="M30 70 Q60 84 90 70 L90 76 Q60 90 30 76 Z" fill="' + c.c + '"/>';
        return s + eyes(47, 73, 56, false) + cheeks(66) + mouth(67);
      case 'crab':
        s += '<path d="M30 80 L14 90 M30 88 L16 100 M34 94 L22 108 M90 80 L106 90 M90 88 L104 100 M86 94 L98 108" stroke="' + c.c3 + '" stroke-width="4" stroke-linecap="round"/>';
        s += '<path d="M34 70 L24 56 M86 70 L96 56" stroke="' + c.c + '" stroke-width="6" stroke-linecap="round"/>';
        s += '<circle cx="20" cy="50" r="12" fill="' + c.c + '"/><path d="M14 40 L22 50 L10 48 Z" fill="' + c.bg[0] + '"/>';
        s += '<circle cx="100" cy="50" r="12" fill="' + c.c + '"/><path d="M106 40 L98 50 L110 48 Z" fill="' + c.bg[0] + '"/>';
        s += '<path d="M50 62 L46 40 M70 62 L74 40" stroke="' + c.c + '" stroke-width="4" stroke-linecap="round"/>';
        s += '<ellipse cx="60" cy="78" rx="34" ry="24" fill="' + c.c + '"/>' + hi(46, 64, 11, 5);
        s += '<ellipse cx="60" cy="86" rx="20" ry="11" fill="' + c.c2 + '"/>';
        s += '<circle cx="46" cy="38" r="9" fill="#fff"/><circle cx="74" cy="38" r="9" fill="#fff"/>';
        return s + eyes(46, 74, 38, false) + blush(42, 78, 78) + mouth(82, 'wide');
      case 'starfish':
        var pts = [];
        for (i = 0; i < 10; i++) {
          var ang = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 22 : 50;
          pts.push(h(60 + Math.cos(ang) * rr) + ' ' + h(66 + Math.sin(ang) * rr));
        }
        s += '<path d="M' + pts.join(' L') + ' Z" fill="' + c.c + '" stroke="' + c.c + '" stroke-width="10" stroke-linejoin="round"/>';
        s += '<circle cx="60" cy="22" r="2" fill="' + c.c2 + '"/><circle cx="24" cy="54" r="2" fill="' + c.c2 + '"/><circle cx="96" cy="54" r="2" fill="' + c.c2 + '"/><circle cx="36" cy="100" r="2" fill="' + c.c2 + '"/><circle cx="84" cy="100" r="2" fill="' + c.c2 + '"/>';
        return s + eyes(50, 70, 62, false) + blush(42, 78, 72) + mouth(72);
      case 'clam':
        s += '<path d="M18 72 Q20 28 60 24 Q100 28 102 72 Z" fill="' + c.c + '"/>';
        s += '<path d="M60 26 V70 M42 30 L50 70 M78 30 L70 70 M28 42 L40 70 M92 42 L80 70" stroke="' + c.c3 + '" stroke-width="1.8" opacity=".7"/>' + hi(42, 38, 10, 5);
        s += '<path d="M22 74 Q60 82 98 74 Q94 104 60 108 Q26 104 22 74 Z" fill="' + c.c3 + '" opacity=".35"/>';
        s += '<circle cx="60" cy="88" r="9" fill="#fff7f0"/><circle cx="57" cy="85" r="3" fill="#fff"/>';
        s += '<path d="M18 74 Q60 120 102 74 Q100 82 96 84 Q60 112 24 84 Q20 82 18 74 Z" fill="' + c.c + '"/>';
        return s + eyes(47, 73, 50, false) + cheeks(60) + mouth(60);
      case 'jelly':
        s += '<path d="M36 70 Q30 86 38 96 Q44 104 38 114 M50 72 Q46 90 52 100 Q56 108 52 116 M70 72 Q74 90 68 100 Q64 108 68 116 M84 70 Q90 86 82 96 Q76 104 82 114" stroke="' + c.c3 + '" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
        s += '<path d="M24 66 Q24 22 60 22 Q96 22 96 66 Q88 74 78 66 Q69 74 60 66 Q51 74 42 66 Q33 74 24 66 Z" fill="' + c.c + '" opacity=".95"/>';
        s += '<ellipse cx="60" cy="44" rx="20" ry="12" fill="' + c.c2 + '" opacity=".55"/>' + hi(44, 34, 9, 5);
        return s + eyes(47, 73, 48, false) + cheeks(58) + mouth(58);
      case 'seahorse':
        s += '<path d="M50 62 Q36 84 54 94 Q72 102 66 112 Q60 120 50 114" stroke="' + c.c + '" stroke-width="16" fill="none" stroke-linecap="round"/>';
        s += '<path d="M50 70 Q44 84 56 90" stroke="' + c.c2 + '" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="3 4"/>';
        s += '<ellipse cx="34" cy="78" rx="8" ry="12" fill="' + c.c3 + '" opacity=".85"/>';
        s += '<path d="M40 30 L34 22 L44 26 L44 18 L50 26 L54 18 L56 28 Z" fill="' + c.c3 + '"/>';
        s += '<ellipse cx="82" cy="50" rx="14" ry="7" fill="' + c.c + '"/><circle cx="95" cy="50" r="3.2" fill="' + c.c3 + '"/>';
        s += '<circle cx="58" cy="46" r="24" fill="' + c.c + '"/>' + hi(50, 32, 8, 4);
        return s + eyes(52, 68, 44, false) + blush(48, 72, 54) + mouth(55);
      case 'penguin':
        s += '<ellipse cx="49" cy="112" rx="8" ry="4.5" fill="' + c.c3 + '"/><ellipse cx="71" cy="112" rx="8" ry="4.5" fill="' + c.c3 + '"/>';
        s += '<ellipse cx="34" cy="92" rx="7" ry="15" fill="' + c.c + '" transform="rotate(18 34 92)"/><ellipse cx="86" cy="92" rx="7" ry="15" fill="' + c.c + '" transform="rotate(-18 86 92)"/>';
        s += '<ellipse cx="60" cy="94" rx="25" ry="20" fill="' + c.c + '"/><ellipse cx="60" cy="98" rx="16" ry="14" fill="' + c.c2 + '"/>';
        s += head(c) + '<circle cx="49" cy="58" r="13" fill="' + c.c2 + '"/><circle cx="71" cy="58" r="13" fill="' + c.c2 + '"/><ellipse cx="60" cy="68" rx="18" ry="11" fill="' + c.c2 + '"/>';
        return s + eyes(50, 70, 56, false) + cheeks(68) + mouth(66, 'beak');
      case 'turtle':
        s += '<ellipse cx="28" cy="98" rx="11" ry="6" fill="' + c.c + '" transform="rotate(-25 28 98)"/><ellipse cx="92" cy="98" rx="11" ry="6" fill="' + c.c + '" transform="rotate(25 92 98)"/>';
        s += '<ellipse cx="60" cy="96" rx="34" ry="20" fill="' + c.c3 + '"/>';
        s += '<path d="M48 84 L60 78 L72 84 L72 96 L60 102 L48 96 Z" fill="none" stroke="' + c.c2 + '" stroke-width="2"/><path d="M48 90 H32 M72 90 H88 M60 102 V114" stroke="' + c.c2 + '" stroke-width="2"/>';
        s += '<circle cx="60" cy="52" r="29" fill="' + c.c + '"/>' + hi(50, 36, 10, 5);
        return s + eyes(48, 72, 52, false) + blush(40, 80, 62) + mouth(63);
      case 'seal':
        s += '<ellipse cx="44" cy="114" rx="11" ry="4" fill="' + c.c3 + '" transform="rotate(-12 44 114)"/><ellipse cx="76" cy="114" rx="11" ry="4" fill="' + c.c3 + '" transform="rotate(12 76 114)"/>';
        s += '<ellipse cx="60" cy="96" rx="27" ry="20" fill="' + c.c + '"/><ellipse cx="60" cy="100" rx="15" ry="12" fill="' + c.c2 + '"/>';
        s += '<ellipse cx="32" cy="100" rx="6" ry="11" fill="' + c.c3 + '" transform="rotate(35 32 100)"/><ellipse cx="88" cy="100" rx="6" ry="11" fill="' + c.c3 + '" transform="rotate(-35 88 100)"/>';
        s += head(c) + '<ellipse cx="60" cy="68" rx="14" ry="9" fill="' + c.c2 + '"/>';
        s += '<path d="M48 68 H34 M48 71 L35 75 M72 68 H86 M72 71 L85 75" stroke="' + c.c3 + '" stroke-width="1.3" stroke-linecap="round"/>';
        return s + eyes(47, 73, 54, true) + cheeks(64, 0.45) + nose(64) + mouth(70);
      case 'dolphin':
        s += '<path d="M54 30 Q62 10 76 26 Z" fill="' + c.c3 + '"/>';
        s += '<ellipse cx="60" cy="102" rx="20" ry="13" fill="' + c.c + '"/><ellipse cx="60" cy="104" rx="11" ry="8" fill="' + c.c2 + '"/>';
        s += '<ellipse cx="36" cy="96" rx="5.5" ry="12" fill="' + c.c3 + '" transform="rotate(40 36 96)"/><ellipse cx="84" cy="96" rx="5.5" ry="12" fill="' + c.c3 + '" transform="rotate(-40 84 96)"/>';
        s += '<ellipse cx="60" cy="58" rx="32" ry="30" fill="' + c.c + '"/>' + hi(48, 40, 11, 6);
        s += '<ellipse cx="60" cy="76" rx="15" ry="9" fill="' + c.c2 + '"/>';
        return s + eyes(46, 74, 56, false) + blush(38, 82, 66) + mouth(77, 'wide');
      case 'whale':
        s += '<path d="M96 66 Q110 46 118 40 Q112 54 116 62 Q104 60 98 76 Z" fill="' + c.c3 + '"/>';
        s += '<path d="M60 30 Q54 18 44 16 M60 30 Q66 18 76 16 M60 30 V14" stroke="#bfe8f5" stroke-width="3.4" fill="none" stroke-linecap="round"/>';
        s += '<ellipse cx="58" cy="72" rx="44" ry="36" fill="' + c.c + '"/>' + hi(40, 50, 13, 6);
        s += '<path d="M24 86 Q58 112 92 86 Q86 104 58 106 Q30 104 24 86 Z" fill="' + c.c2 + '"/>';
        s += '<path d="M40 94 Q58 104 76 94 M46 100 Q58 106 70 100" stroke="' + c.c3 + '" stroke-width="1.4" fill="none" opacity=".6"/>';
        s += '<ellipse cx="22" cy="96" rx="5" ry="11" fill="' + c.c3 + '" transform="rotate(45 22 96)"/>';
        return s + eyes(42, 72, 66, false) + blush(34, 80, 76) + mouth(78, 'wide');
    }
    return '';
  }
  function seaAcc(c) {
    switch (c.acc) {
      case 'conch':
        return '<path d="M86 36 Q104 34 106 52 Q106 66 90 66 Q78 62 80 50 Q84 40 96 46 Q100 54 92 56" fill="#f7d7b6" stroke="#d9a77a" stroke-width="2"/>';
      case 'kelp':
        return '<path d="M98 118 Q90 100 100 86 Q110 72 100 56" stroke="#5fae6a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 118 Q22 104 14 92" stroke="#7fbf6a" stroke-width="4" fill="none" stroke-linecap="round"/>';
      case 'sailor':
        return '<path d="M38 30 Q60 6 82 30 Z" fill="#ffffff" stroke="#c9d3de"/><rect x="36" y="27" width="48" height="7" rx="3" fill="#3f6fb0"/><circle cx="60" cy="18" r="3" fill="#ffd55c"/>';
      case 'wave':
        return '<path d="M4 108 Q18 96 30 106 Q42 116 54 104 Q66 94 78 106 Q90 116 102 104 Q110 98 116 102 V120 H4 Z" fill="#ffffff" opacity=".65"/>';
      case 'staff':
        return '<path d="M98 112 V40" stroke="#c9a46a" stroke-width="4" stroke-linecap="round"/><circle cx="98" cy="34" r="7" fill="#fff7f0" stroke="#e2b34a" stroke-width="2"/><circle cx="96" cy="32" r="2.2" fill="#fff"/>' +
               '<path d="M36 84 Q60 94 84 84 L84 90 Q60 100 36 90 Z" fill="' + c.c3 + '"/>';
      case 'crown':
        return '<path d="M42 22 L46 6 L54 16 L60 2 L66 16 L74 6 L78 22 Z" fill="#ffd84d" stroke="#c48a1c" stroke-width="1.5"/><circle cx="60" cy="14" r="2.6" fill="#e2574c"/>' +
               '<circle cx="60" cy="88" r="9" fill="#ffe27a" stroke="#c48a1c"/><circle cx="57" cy="85" r="3" fill="#fff"/>';
    }
    return acc(c);
  }

  /* background: soft gradient + little forest decor seeded by card number */
  function backdrop(c) {
    var g = '<defs><radialGradient id="bg' + c.id + '" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="' + c.bg[0] + '"/><stop offset="1" stop-color="' + c.bg[1] + '"/></radialGradient>' +
            (c.r === 'rainbow' ? '<linearGradient id="rb' + c.id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8fa3"/><stop offset=".25" stop-color="#ffd27a"/><stop offset=".5" stop-color="#9be3a8"/><stop offset=".75" stop-color="#8fc8ff"/><stop offset="1" stop-color="#c3a3ff"/></linearGradient>' : '') +
            '</defs><rect width="120" height="120" fill="url(#bg' + c.id + ')"/>';
    var rnd = mulberry32(c.no * 7919), s = '';
    var dark = /^#[0-5]/.test(c.bg[0]);
    var leaf = dark ? 'rgba(255,255,255,.18)' : 'rgba(95,140,80,.22)';
    var sea = c.set === 2;
    for (var i = 0; i < 5; i++) {
      var x = h(8 + rnd() * 104), y = h(8 + rnd() * 50), a = Math.round(rnd() * 360);
      if (sea) s += '<circle cx="' + x + '" cy="' + y + '" r="' + h(2 + rnd() * 3) + '" fill="none" stroke="rgba(255,255,255,' + (dark ? '.4' : '.75') + ')" stroke-width="1.3"/>';
      else s += '<ellipse cx="' + x + '" cy="' + y + '" rx="5" ry="2.4" fill="' + leaf + '" transform="rotate(' + a + ' ' + x + ' ' + y + ')"/>';
    }
    if (R_INDEX[c.r] >= R_INDEX.shiny || dark) {
      for (var j = 0; j < 4 + R_INDEX[c.r]; j++) {
        var sx = h(6 + rnd() * 108), sy = h(6 + rnd() * 70), r = h(0.8 + rnd() * 1.6);
        s += '<circle cx="' + sx + '" cy="' + sy + '" r="' + r + '" fill="#fff" opacity="' + (dark ? 0.85 : 0.75) + '"/>';
      }
    }
    // ground
    s += '<ellipse cx="60" cy="118" rx="48" ry="9" fill="' + (dark ? 'rgba(0,0,0,.22)' : (sea ? 'rgba(214,190,140,.45)' : 'rgba(95,125,80,.18)')) + '"/>';
    if (c.r === 'rainbow') s += '<path d="M8 70 A52 52 0 0 1 112 70" fill="none" stroke="url(#rb' + c.id + ')" stroke-width="7" opacity=".55"/>';
    return g + s;
  }

  /* art(id) → full card picture; art(id, true) → character only (for the
     album's not-collected silhouette, which CSS paints one flat colour). */
  function art(id, bare) {
    var c = BY_ID[id];
    if (!c) return '';
    return '<svg class="mc-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      (bare ? (c.r === 'rainbow' ? backdrop(c).replace(/<rect[^>]*\/>[\s\S]*$/, '') : '') : backdrop(c)) +
      (SEA_SP[c.sp] ? seaFigure(c) + seaAcc(c) : back(c) + ears(c) + bodyFor(c) + headFor(c) + face(c) + (c.set === 2 ? seaAcc(c) : acc(c))) + '</svg>';
  }

  var API = {
    VERSION: VERSION, RARITIES: RARITIES, R_INDEX: R_INDEX, CARDS: CARDS, SEA: SEA, SKY: SKY, ALL: ALL, SETS: SETS, BY_ID: BY_ID, COLLECTION: COLLECTION,
    KEEPSAKES: KEEPSAKES, keepsakeOf: keepsakeOf, PREMIUM_PRICE: PREMIUM_PRICE, priceOf: priceOf,
    cardsOf: cardsOf, isDone: isDone, doneAt: doneAt, unlocked: unlocked, activeSet: activeSet, setActive: setActive,
    PACK_PRICE: PACK_PRICE, PACK_SIZE: PACK_SIZE, START_COINS: START_COINS, GUARANTEE_EVERY: GUARANTEE_EVERY,
    COMPLETE_BONUS: COMPLETE_BONUS, MINI_REWARD: MINI_REWARD,
    mulberry32: mulberry32, rollRarity: rollRarity, newState: newState, sanitize: sanitize,
    ownedCount: ownedCount, dupes: dupes, packsToGuarantee: packsToGuarantee, openPack: openPack,
    sellPrice: sellPrice, sellOne: sellOne, bulkPreview: bulkPreview, sellAllDupes: sellAllDupes,
    miniReward: miniReward, art: art
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  else root.MMCards = API;
})(typeof window !== 'undefined' ? window : this);
