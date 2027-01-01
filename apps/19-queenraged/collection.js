/* MonoMint · NO.19 킹받는 퀸 — collection.js v1.8.0 「성깔 여왕 도감」
   판을 풀면 여왕 한 명을 모신다. 그림은 전부 코드로 그리는 인라인 SVG(이미지 파일 없음), 뽑기 값은 판 번호·기록으로 정해지는
   고정 계산이라 같은 상태면 같은 결과가 나온다. 결제·광고 연결 없음. 저장은 이 기기 localStorage 한 칸. */
(function (root) {
  'use strict';

  var KEY = 'mm.kit.19-queenraged.dex';
  var SHARD_GOAL = 10;
  var INK = '#2b1d12';
  var TIERS = [
    { id: 'c', ko: '흔한 성깔', en: 'Common', color: '#8a6a35', bg: '#f3dfb8', shard: 1 },
    { id: 'r', ko: '레어 성깔', en: 'Rare', color: '#1f5f99', bg: '#c6e0f7', shard: 2 },
    { id: 'e', ko: '에픽 성깔', en: 'Epic', color: '#6a3a9c', bg: '#e2d0f6', shard: 3 },
    { id: 'l', ko: '전설의 성깔', en: 'Legendary', color: '#8a5200', bg: '#ffd36b', shard: 5 }
  ];
  /* 등급 확률(%): 0 = 힌트도 실수도 있음, 1 = 둘 중 하나만 깨끗, 2 = 힌트·실수 모두 없음 */
  var ODDS = [
    { c: 70, r: 24, e: 5, l: 1 },
    { c: 55, r: 30, e: 12, l: 3 },
    { c: 40, r: 32, e: 20, l: 8 }
  ];

  /* id | 등급 | 이름 KO | 이름 EN | 대사 KO | 대사 EN | 피부 얼굴 머리 머리색 눈 눈썹 입 왕관 소품 장식 옷색 */
  var DATA = [
    'hmph|c|흥칫뿡 여왕|Queen Hmph|흥. 삐진 거 아니거든?|Hmph. I am NOT sulking.|0 round bob 0 side angry pout classic none blush 0',
    'nap|c|5분만 여왕|Queen Five More Minutes|5분만… 진짜 5분만…|Five more minutes... for real...|1 wide messy 1 closed none drool tilted pillow none 1',
    'late|c|거의 다 옴 여왕|Queen Almost There|거의 다 왔어. (출발 안 함)|Almost there. (Has not left.)|2 oval pony 2 wink raised grin tiny phone none 2',
    'diet|c|내일부터 여왕|Queen Starting Tomorrow|다이어트는 내일부터야.|The diet starts tomorrow.|0 pear buns 3 happy none cat paper donut blush 3',
    'what|c|뭐 어쩌라고 여왕|Queen So What|그래서 뭐. 어쩌라고.|And? So what?|3 square short 0 half flat flat classic none none 4',
    'eung|c|ㅇㅇ 여왕|Queen K|ㅇㅇ|k.|1 long straight 4 dot flat flat pin phone none 5',
    'tmi|c|티엠아이 여왕|Queen TMI|안 물어봤지만 말해 줄게.|You did not ask, but listen.|2 round curly 5 spark raised open flower mic none 0',
    'sniff|c|눈물 연기 여왕|Queen Crocodile Tears|나 지금 우는 거 보여?|Can you see me crying?|0 heart twin 6 tears worry wobble tiny hanky blush 1',
    'munch|c|한 입만 여왕|Queen Just One Bite|딱 한 입만. (다 먹음)|Just one bite. (All gone.)|4 wide twin 0 spark none tongue leaf spoon crumb 2',
    'lol|c|ㅋㅋ 여왕|Queen LOL|ㅋㅋㅋㅋ 거기 뒀어? ㅋㅋㅋ|LOL you put it THERE?|1 round spiky 2 happy none laugh tilted none tearlol 3',
    'nope|c|싫은데 여왕|Queen Nope|싫은데? 안 할 건데?|Nope. Not doing it.|3 oval braid 1 eyeroll flat tongue paper sign none 4',
    'huh|c|네? 여왕|Queen Sorry What|네? 뭐라고요? 네?|Huh? What? Huh?|2 long bob 4 wide raised oh pin cup glasses 5',
    'penny|c|더치페이 여왕|Queen Split The Bill|17원 더 보내야 해.|You still owe me 17 won.|0 square bun 5 half raised smirk coin calc glasses 0',
    'selfie|c|보정 여왕|Queen Filter|이 사진 지워. 당장.|Delete that photo. Now.|1 heart wave 3 wink none kiss flower mirror blush 1',
    'hungry|c|배고파서 예민 여왕|Queen Hangry|말 걸지 마. 배고파.|Do not talk to me. Hungry.|4 pear pony 0 angry angry grit pot spoon vein 2',
    'cold|c|패딩 여왕|Queen Puffer|춥다고 했잖아. 창문 닫아.|I said it is cold. Shut it.|0 wide hood 6 half worry wobble tiny cup rednose 3',
    'maybe|c|아무거나 여왕|Queen Anything Is Fine|아무거나 좋아. 그건 빼고.|Anything is fine. Not that.|2 round side 2 side flat flat leaf menu none 4',
    'oops|c|내가 언제 여왕|Queen Never Said That|내가 언제? 증거 있어?|Me? When? Got proof?|3 oval short 5 wide raised whistle cracked none sweat 5',
    'judge|r|위아래로 여왕|Queen Side Eye|(말없이 위아래로 훑는 중)|(Silently looks you up and down.)|0 long hime 0 side raised smirk tall fan none 2',
    'boss|r|퇴근 직전 여왕|Queen One Last Thing|아 참, 하나만 더.|Oh, just one more thing.|1 square beehive 4 half raised grin classic stamp glasses 5',
    'detect|r|명탐정 여왕|Queen Detective|어제 1시에 접속했던데?|You were online at 1 a.m.|2 oval wave 1 squint raised smirk tilted lens monocle 0',
    'gym|r|오운완 여왕|Queen Gym Selfie|3분 하고 왔어. 뿌듯해.|Did three minutes. So proud.|4 square pony 3 angry angry grit band dumbbell sweat 1',
    'allnight|r|밤샘 여왕|Queen All Nighter|안 졸려. 눈만 감은 거야.|Not sleepy. Just resting eyes.|0 oval messy 5 swirl worry wobble tilted cup dark 3',
    'rich|r|플렉스 여왕|Queen Flex|이거 얼만지 안 물어봐?|Aren\'t you going to ask the price?|1 heart curly 2 shades none grin tall bag earring 4',
    'duck|r|오리 집사 여왕|Queen Duck Butler|꽥. 아니, 내가 말한 거 아냐.|Quack. That was not me.|2 round buns 0 wide none duckbill tiny duck blush 0',
    'onion|r|대파 장군 여왕|Queen Green Onion|장 보고 왔다. 덤벼.|I did the groceries. Fight me.|3 wide bun 1 angry angry laugh pot onion bandaid 2',
    'fake|r|영혼 없는 여왕|Queen Soulless Wow|와~ 대단하다~ (무표정)|Wow. Amazing. (No face.)|0 long straight 6 blank flat flat pin clap none 1',
    'spoil|r|스포일러 여왕|Queen Spoiler|범인 알려 줄까? 벌써 말함.|Wanna know the killer? Too late.|4 oval mohawk 3 spark raised tongue spike popcorn none 4',
    'dry|r|드라이 1시간 여왕|Queen Blow Dry|앞머리 건드리면 끝이야.|Touch my bangs and it is over.|1 round roll 4 squint angry pout flower dryer blush 5',
    'deer|r|모른 척 여왕|Queen Who Me|(안 들리는 척 휘파람)|(Whistles, hears nothing.)|2 pear side 5 side none whistle leaf headset sweat 3',
    'thunder|e|버럭 여왕|Queen Thunder|야!!! …아니야, 말해.|HEY!!! ...no, go on.|3 square spiky 7 angry angry yell spike bolt vein 3',
    'drama|e|드라마 여왕|Queen Drama|오늘 내 인생 최악이야. (3번째)|Worst day of my life. (3rd today.)|0 heart wave 8 tears worry yell tall rose tearlol 4',
    'cool|e|쿨한 척 여왕|Queen Totally Chill|나 진짜 괜찮아. 진짜. 진짜로.|I am totally fine. Totally.|4 oval hime 9 shades none wobble band soda sweat 1',
    'hacker|e|키보드 여왕|Queen Keyboard|[입력 중…] 3시간째|[typing...] for three hours|1 wide hood 10 swirl flat smirk cone laptop dark 5',
    'cake|e|주인공병 여왕|Queen Birthday Month|이번 달은 다 내 생일이야.|The whole month is my birthday.|2 round twin 8 heart none laugh cake popper blush 0',
    'ghost|e|읽씹 여왕|Queen Seen At Nine|읽었어. 그게 답이야.|I read it. That is the reply.|5 long curtain 11 blank none flat halo phone dark 2',
    'sword|e|훈수 여왕|Queen Backseat|아니 거기 말고! 거기 말고!|Not there! NOT there!|3 pear beehive 9 wide angry yell crowncrown sword vein 3',
    'cat|e|집사 거부 여왕|Queen Pet Me Not|만지지 마. 왜 안 만져?|Don\'t touch. Why aren\'t you?|0 heart catear 7 half raised cat tiny yarn whisker 4',
    'king|l|킹받게 여왕|Queen Kingraged|킹? 내가 더 받았거든.|King-raged? I am Queen-raged.|0 square mustachio 8 squint angry smirk towering scepter mustache 3',
    'upside|l|거꾸로 여왕|Queen Upside Down|왕관은 원래 이렇게 쓰는 거야.|This IS how you wear a crown.|2 oval afro 10 eyeroll raised tongue upside banana earring 4',
    'gold|l|황금 뻔뻔 여왕|Queen Golden Nerve|잘못? 내 사전엔 없는데.|Fault? Not in my dictionary.|6 heart roll 12 heart raised grin halo trophy sparkle 4',
    'final|l|최종 보스 여왕|Queen Final Boss|…또 풀었어? 흥. 잘했네.|...solved it again? Hmph. Nice.|5 long flame 13 glow angry smirk towering orb sparkle 2'
  ];

  var QUEENS = DATA.map(function (line) {
    var f = line.split('|'), a = f[6].split(' ');
    return {
      id: f[0], tier: f[1], ko: f[2], en: f[3], qko: f[4], qen: f[5],
      art: { skin: +a[0], face: a[1], hair: a[2], hc: +a[3], eyes: a[4], brows: a[5], mouth: a[6], crown: a[7], prop: a[8], acc: a[9], dress: +a[10] }
    };
  });
  var BY_ID = {};
  QUEENS.forEach(function (q) { BY_ID[q.id] = q; });

  /* ---------- 그림 ---------- */

  var SKIN = ['#ffd9bc', '#f6c49b', '#e8ac7d', '#c98d62', '#a86f4a', '#e9f0f2', '#ffd766'];
  var HAIR = ['#3a2417', '#8a4b22', '#d9822b', '#f0c04a', '#4a4a68', '#b03a2e', '#e86c9a', '#2f6f8f', '#7a48a8', '#2f7d5b', '#d8d8e0', '#8fb8e8', '#f5a623', '#e4483a'];
  var DRESS = ['#c93a27', '#2f6b3a', '#2f5f8f', '#6a3a9c', '#d9822b', '#4a4a68'];
  var GOLD = '#ffd21f';

  function p(d, fill, sw, extra) {
    return '<path d="' + d + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="' + (sw == null ? 1.8 : sw) + '" stroke-linejoin="round" stroke-linecap="round"' + (extra || '') + '/>';
  }
  function c(x, y, r, fill, sw) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="' + (sw == null ? 1.8 : sw) + '"/>'; }
  function e(x, y, rx, ry, fill, sw) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="' + (sw == null ? 1.8 : sw) + '"/>'; }
  function box(x, y, w, h, r, fill, sw) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + (fill || 'none') + '" stroke="' + INK + '" stroke-width="' + (sw == null ? 1.8 : sw) + '"/>'; }

  var FACE = {
    round: function (f) { return c(50, 54, 24, f); },
    oval: function (f) { return e(50, 54, 21, 26, f); },
    wide: function (f) { return e(50, 55, 28, 22, f); },
    square: function (f) { return box(27, 31, 46, 47, 12, f); },
    heart: function (f) { return p('M26 47C26 25 74 25 74 47C74 62 61 73 50 80C39 73 26 62 26 47Z', f); },
    pear: function (f) { return p('M34 33C42 27 58 27 66 33C69 45 80 56 76 68C69 83 31 83 24 68C20 56 31 45 34 33Z', f); },
    long: function (f) { return box(30, 29, 40, 54, 20, f); }
  };

  /* 머리: [뒤 겹, 앞 겹] */
  var BANG = 'M27 47C25 24 75 24 73 47C66 36 58 35 50 35C42 35 34 36 27 47Z';
  var HAIRS = {
    bob: function (h) { return [p('M22 70C16 14 84 14 78 70L66 70L34 70Z', h), p('M27 46C30 24 70 24 73 46Q50 36 27 46Z', h)]; },
    messy: function (h) { return [p('M20 66L14 52L22 46L16 34L28 32L28 20L42 25L52 14L60 25L74 20L73 33L86 36L78 47L86 56L76 66Z', h), p('M27 45L32 30L70 30L73 45L63 37L58 44L50 35L44 42L37 36Z', h)]; },
    pony: function (h) { return [p('M68 30C96 26 98 58 82 74C86 58 80 46 68 46Z', h) + c(50, 52, 27, h), p(BANG, h) + c(71, 32, 4, '#ffd36b')]; },
    buns: function (h) { return [c(26, 30, 12, h) + c(74, 30, 12, h) + c(50, 50, 26, h), p('M27 46C28 24 72 24 73 46L60 34L50 42L40 34Z', h)]; },
    short: function (h) { return [p('M24 56C18 18 82 18 76 56Z', h), p('M27 42C32 25 68 25 73 42C60 36 40 36 27 42Z', h)]; },
    straight: function (h) { return [p('M22 90C20 40 26 22 50 22C74 22 80 40 78 90L66 90L66 50L34 50L34 90Z', h), p('M28 44C30 24 70 24 72 44L50 30Z', h)]; },
    curly: function (h) {
      var s = '', i, pts = [[24, 36], [34, 25], [50, 21], [66, 25], [76, 36], [79, 50], [76, 64], [24, 64], [21, 50]];
      for (i = 0; i < pts.length; i++) { s += c(pts[i][0], pts[i][1], 10, h); }
      return [s, c(36, 34, 7, h) + c(48, 31, 8, h) + c(61, 33, 7, h)];
    },
    twin: function (h) { return [p('M28 34C4 34 8 70 14 84C18 70 30 60 30 48Z', h) + p('M72 34C96 34 92 70 86 84C82 70 70 60 70 48Z', h) + c(50, 52, 26, h), p(BANG, h) + c(28, 36, 4, '#ff9e8a') + c(72, 36, 4, '#ff9e8a')]; },
    spiky: function (h) { return [p('M20 62L10 40L25 40L18 18L38 28L44 8L54 26L70 10L68 30L88 24L78 42L92 46L78 62Z', h), p('M27 44L34 28L40 40L46 28L54 40L60 27L66 40L72 34L73 46C60 36 40 36 27 44Z', h)]; },
    braid: function (h) { return [c(50, 52, 27, h) + e(24, 62, 6, 7, h) + e(22, 74, 5.5, 6.5, h) + e(21, 85, 5, 6, h) + e(76, 62, 6, 7, h) + e(78, 74, 5.5, 6.5, h) + e(79, 85, 5, 6, h), p('M27 46C28 24 72 24 73 46L50 33Z', h)]; },
    bun: function (h) { return [c(50, 22, 12, h) + c(50, 52, 26, h), p('M27 45C28 26 72 26 73 45C66 34 34 34 27 45Z', h)]; },
    wave: function (h) { return [p('M24 40C10 52 24 60 14 72C24 76 16 86 28 90C36 80 32 60 34 50L66 50C68 60 64 80 72 90C84 86 76 76 86 72C76 60 90 52 76 40C70 18 30 18 24 40Z', h), p('M27 45C30 24 66 22 73 40C62 34 52 44 44 37C38 34 30 38 27 45Z', h)]; },
    hime: function (h) { return [p('M22 92C18 40 24 22 50 22C76 22 82 40 78 92L68 92L68 52L32 52L32 92Z', h), box(29, 29, 42, 13, 5, h) + p('M27 38L27 68L36 68L34 38Z', h) + p('M73 38L73 68L64 68L66 38Z', h)]; },
    side: function (h) { return [c(50, 52, 26, h) + p('M30 36C6 38 10 62 18 74C20 60 30 58 32 48Z', h), p('M27 48C24 24 74 22 73 42C58 30 44 46 27 48Z', h)]; },
    hood: function (h) { return [p('M16 92C10 2 90 2 84 92Z', h), p('M26 46C28 22 72 22 74 46C64 30 36 30 26 46Z', h) + p('M40 84L38 96M60 84L62 96', null, 2.4)]; },
    beehive: function (h) { return [e(50, 28, 22, 24, h) + c(50, 52, 26, h), p('M27 46C28 26 72 26 73 46C60 30 40 44 27 46Z', h) + p('M32 20Q50 14 68 22M30 30Q50 24 70 32', null, 1.2)]; },
    roll: function (h) { return [p('M22 74C12 30 34 20 50 20C66 20 88 30 78 74Q72 66 66 70L34 70Q28 66 22 74Z', h), box(32, 28, 36, 13, 6.5, '#ff9e8a') + p('M39 28V41M46 28V41M54 28V41M61 28V41', null, 1.2)]; },
    mohawk: function (h) { return ['', p('M41 38L38 12L46 22L50 4L55 21L63 10L59 38Z', h) + p('M30 40L33 36M34 34L37 32M66 34L63 32M70 40L67 36', null, 1.4)]; },
    curtain: function (h) { return [p('M24 88C18 40 26 24 50 24C74 24 82 40 76 88Z', h), p('M50 28C34 28 27 44 27 70C36 58 34 42 50 28ZM50 28C66 28 73 44 73 70C64 58 66 42 50 28Z', h)]; },
    catear: function (h) { return [p('M24 46L18 16L40 28Z', h) + p('M76 46L82 16L60 28Z', h) + c(50, 52, 27, h), p(BANG, h) + p('M24 26L32 30L25 36ZM76 26L68 30L75 36Z', '#ff9e8a', 1)]; },
    mustachio: function (h) { return [p('M22 50C10 60 20 80 34 70L66 70C80 80 90 60 78 50C84 16 16 16 22 50Z', h), p('M27 44C30 26 70 26 73 44C66 36 58 42 50 34C42 42 34 36 27 44Z', h)]; },
    afro: function (h) { return [c(50, 44, 34, h), p('M28 44C30 28 70 28 72 44C60 38 40 38 28 44Z', h)]; },
    flame: function (h) { return [p('M18 80C2 54 22 48 14 26C30 34 28 20 30 8C40 20 46 16 50 2C54 16 62 20 72 8C70 22 74 32 88 26C78 46 98 56 82 80Z', h), p('M27 46C28 34 34 36 36 26C42 36 46 34 50 24C54 34 60 36 64 26C66 36 72 34 73 46C60 36 40 36 27 46Z', h)]; }
  };

  function eyePair(fn) { return fn(40, -1) + fn(60, 1); }
  function dot(x, y, r, fill) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (fill || INK) + '"/>'; }
  var EYES = {
    dot: function () { return eyePair(function (x) { return dot(x, 53, 2.8); }); },
    closed: function () { return eyePair(function (x) { return p('M' + (x - 5) + ' 52Q' + x + ' 57 ' + (x + 5) + ' 52', null, 2.2); }); },
    happy: function () { return eyePair(function (x) { return p('M' + (x - 5) + ' 55Q' + x + ' 48 ' + (x + 5) + ' 55', null, 2.4); }); },
    wink: function () { return dot(40, 53, 3.2) + p('M55 53L65 50M55 53L65 56', null, 2); },
    side: function () { return eyePair(function (x) { return e(x, 53, 5.5, 4.2, '#fff', 1.6) + dot(x + 2.8, 53, 2.4); }); },
    eyeroll: function () { return eyePair(function (x) { return c(x, 53, 5.5, '#fff', 1.6) + dot(x + 1, 50, 2.3); }); },
    half: function () { return eyePair(function (x) { return p('M' + (x - 5.5) + ' 51H' + (x + 5.5) + 'Q' + x + ' 60 ' + (x - 5.5) + ' 51Z', '#fff', 1.8) + dot(x, 53.5, 2); }); },
    spark: function () { return eyePair(function (x) { return c(x, 53, 5.5, INK, 1) + dot(x - 1.8, 51, 2, '#fff') + dot(x + 2, 55.5, 1, '#fff'); }); },
    angry: function () { return eyePair(function (x, s) { return p('M' + (x - 5) + ' ' + (s < 0 ? 49 : 54) + 'L' + (x + 5) + ' ' + (s < 0 ? 54 : 49), null, 2.4) + dot(x, 55, 2.4); }); },
    squint: function () { return eyePair(function (x) { return p('M' + (x - 6) + ' 52H' + (x + 6), null, 2.4) + dot(x + 1, 54.5, 2); }); },
    swirl: function () { return eyePair(function (x) { return p('M' + x + ' 53a1.5 1.5 0 0 1 3 0a3 3 0 0 1-6 0a4.5 4.5 0 0 1 9 0a6 6 0 0 1-9 4', null, 1.4); }); },
    wide: function () { return eyePair(function (x) { return c(x, 52, 6.5, '#fff', 1.8) + dot(x, 52, 1.8); }); },
    blank: function () { return eyePair(function (x) { return c(x, 53, 4.5, '#fff', 1.8); }); },
    tears: function () { return eyePair(function (x) { return p('M' + (x - 5) + ' 52H' + (x + 5), null, 2.4) + p('M' + (x - 3) + ' 54Q' + (x - 6) + ' 66 ' + (x - 2) + ' 72Q' + (x + 3) + ' 64 ' + (x + 2) + ' 54Z', '#8fc3f0', 1.2); }); },
    heart: function () { return eyePair(function (x) { return p('M' + x + ' 58C' + (x - 9) + ' 52 ' + (x - 5) + ' 45 ' + x + ' 50C' + (x + 5) + ' 45 ' + (x + 9) + ' 52 ' + x + ' 58Z', '#e4483a', 1.2); }); },
    shades: function () { return p('M29 49H47Q47 60 39 60Q30 60 29 49ZM53 49H71Q70 60 61 60Q53 60 53 49Z', INK) + p('M47 50H53M29 49L25 47M71 49L75 47', null, 2) + p('M33 52L37 56M57 52L61 56', null, 1.6, ' style="stroke:#fff"'); },
    glow: function () { return eyePair(function (x, s) { return p('M' + (x - 6) + ' ' + (s < 0 ? 49 : 53) + 'L' + (x + 6) + ' ' + (s < 0 ? 53 : 49) + 'Q' + x + ' 62 ' + (x - 6) + ' ' + (s < 0 ? 49 : 53) + 'Z', '#ff4d3d', 1.6) + dot(x, 54, 1.4, '#fff'); }); }
  };

  var BROWS = {
    none: '',
    flat: p('M35 45H45M55 45H65', null, 2.2),
    angry: p('M34 42L46 47M66 42L54 47', null, 2.8),
    raised: p('M35 46L45 45M55 43Q60 37 66 41', null, 2.2),
    worry: p('M35 46Q41 45 45 41M65 46Q59 45 55 41', null, 2.2)
  };

  var MOUTHS = {
    pout: p('M45 68Q50 63 55 68Q50 66 45 68Z', '#e4483a', 1.6),
    drool: p('M43 66Q50 72 57 66', null, 2) + p('M55 68Q60 76 56 79Q52 76 55 68Z', '#8fc3f0', 1.2),
    grin: p('M39 64Q50 68 61 64Q58 75 50 75Q42 75 39 64Z', '#fff') + p('M41 69H59', null, 1),
    cat: p('M42 65Q46 71 50 66Q54 71 58 65', null, 2),
    flat: p('M43 68H57', null, 2.4),
    open: p('M42 63H58Q58 76 50 76Q42 76 42 63Z', '#8e2a1d') + p('M46 73Q50 69 54 73', null, 2, ' style="stroke:#ff9e8a"'),
    wobble: p('M41 69Q44 64 47 69T53 69T59 68', null, 2),
    tongue: p('M41 65Q50 70 59 65', null, 2) + p('M47 68Q46 78 52 77Q57 76 55 68Z', '#ff8aa0', 1.6),
    laugh: p('M37 62Q50 66 63 62Q62 78 50 78Q38 78 37 62Z', '#8e2a1d') + p('M43 75Q50 69 57 75Q50 79 43 75Z', '#ff8aa0', 1),
    smirk: p('M42 69Q52 72 60 63M58 61L62 65', null, 2.2),
    oh: e(50, 69, 4, 5.5, '#8e2a1d'),
    kiss: p('M48 64Q55 65 50 68Q56 70 48 73', null, 2.2),
    grit: box(40, 63, 20, 10, 3, '#fff') + p('M40 68H60M45 63V73M50 63V73M55 63V73', null, 1),
    whistle: c(54, 69, 2.8, '#8e2a1d') + p('M62 68q4 -2 3 -6M65 72q6 0 7 -5', null, 1.4),
    duckbill: p('M40 66Q50 60 60 66Q55 74 50 74Q45 74 40 66Z', '#f5a623') + p('M40 66H60', null, 1.2),
    yell: p('M39 61Q50 57 61 61L57 78Q50 80 43 78Z', '#8e2a1d') + p('M43 61.5L45 66L48 60.5L51 66L54 60.5L57 66L58 61', '#fff', 1)
  };

  function crownShape(d, fill) { return p(d, fill || GOLD, 2); }
  var CROWNS = {
    classic: crownShape('M32 32L30 14L41 22L50 9L59 22L70 14L68 32Z') + dot(50, 26, 2.6, '#c93a27'),
    tilted: '<g transform="rotate(22 66 26)">' + crownShape('M55 30L53 14L61 21L66 11L71 21L79 14L77 30Z') + '</g>',
    tiny: crownShape('M43 25L41 13L47 18L50 10L53 18L59 13L57 25Z') + c(50, 9, 2, '#e4483a', 1.2),
    paper: crownShape('M30 33L28 16L36 25L42 13L49 25L56 12L62 25L72 15L70 33Z', '#fff') + p('M34 29H66', null, 1.2),
    pin: p('M36 33Q50 22 64 33', null, 3.4) + crownShape('M44 27L42 16L47 20L50 13L53 20L58 16L56 27Z'),
    flower: p('M28 34Q50 20 72 34', null, 3, ' style="stroke:#2f6b3a"') + [[30, 32], [40, 26], [50, 24], [60, 26], [70, 32]].map(function (q, i) { return c(q[0], q[1], 5, i % 2 ? '#ff9e8a' : '#fff', 1.4) + dot(q[0], q[1], 1.8, '#f5a623'); }).join(''),
    leaf: p('M28 34Q50 18 72 34', null, 2.4) + p('M34 30Q28 18 40 22Q42 28 34 30ZM50 24Q44 10 50 8Q58 14 50 24ZM66 30Q72 18 60 22Q58 28 66 30Z', '#9fd486', 1.6),
    coin: c(50, 20, 11, GOLD, 2) + c(50, 20, 7, null, 1.2) + box(48, 15, 4, 10, 1, '#d9a53a', 1),
    pot: p('M30 33Q30 10 50 10Q70 10 70 33Z', '#b8bcc4', 2) + p('M27 33H73', null, 3.4) + p('M30 22L19 18M70 22L81 18', null, 4),
    tall: crownShape('M34 33L30 4L42 18L50 1L58 18L70 4L66 33Z') + dot(50, 24, 3, '#2f5f8f') + dot(40, 27, 2, '#c93a27') + dot(60, 27, 2, '#c93a27'),
    band: box(29, 26, 42, 9, 3, '#c93a27') + crownShape('M45 26L44 18L48 22L50 16L52 22L56 18L55 26Z'),
    cracked: crownShape('M32 32L30 14L41 22L50 9L59 22L70 14L68 32Z', '#d9c08c') + p('M50 10L46 20L53 23L47 32', null, 1.4),
    spike: crownShape('M28 34L18 10L36 22L40 2L50 20L60 2L64 22L82 10L72 34Z', '#4a4a68') + dot(50, 28, 3, '#ff4d3d'),
    cone: p('M50 2L64 30H36Z', '#f5a623', 2) + p('M44 14H56M40 22H60', null, 3.4, ' style="stroke:#fff"') + box(31, 29, 38, 5, 2, '#f5a623'),
    cake: box(32, 19, 36, 15, 3, '#fff', 2) + p('M32 23q4 8 9 0q4 8 9 0q4 8 9 0q4 8 9 0', '#ff9e8a', 1.4) + p('M42 19V11M50 19V9M58 19V11', null, 2.6) + dot(42, 8, 2.2, '#f5a623') + dot(50, 6, 2.2, '#f5a623') + dot(58, 8, 2.2, '#f5a623'),
    halo: e(50, 10, 20, 5, null, 5.5) + '<ellipse cx="50" cy="10" rx="20" ry="5" fill="none" stroke="#ffd21f" stroke-width="3"/>' + crownShape('M41 31L39 20L46 25L50 18L54 25L61 20L59 31Z'),
    crowncrown: crownShape('M30 34L28 20L40 27L50 17L60 27L72 20L70 34Z') + crownShape('M40 20L38 8L45 13L50 4L55 13L62 8L60 20Z', '#ff9e8a') + dot(50, 28, 2.4, '#2f5f8f'),
    towering: crownShape('M26 34L22 15L34 22L36 8L45 18L50 0L55 18L64 8L66 22L78 15L74 34Z') + box(27, 29, 46, 6, 2, '#c93a27', 1.4) + dot(38, 32, 1.6, '#fff') + dot(50, 32, 1.6, '#fff') + dot(62, 32, 1.6, '#fff') + dot(50, 14, 2.6, '#c93a27'),
    upside: crownShape('M32 18L30 36L41 28L50 41L59 28L70 36L68 18Z') + dot(50, 24, 2.6, '#2f6b3a') + p('M24 16l-6-4M76 16l6-4', null, 2)
  };

  var PROPS = {
    none: '',
    pillow: box(66, 74, 30, 20, 8, '#fff') + p('M72 80q8 4 18 0', null, 1.2) + p('M76 40h8l-8 8h8M87 28h6l-6 6h6', null, 1.8),
    phone: box(73, 62, 17, 29, 4, '#4a4a68') + box(76, 66, 11, 19, 1, '#c6e0f7', 1) + dot(81.5, 88, 1.4, '#fff'),
    donut: c(81, 79, 13, '#f7a8c4') + c(81, 79, 4.5, '#fff') + p('M73 73l3 2M86 71l1 3M90 82l-3 1M76 87l3-1', null, 1.6),
    mic: p('M78 74L72 96', null, 5) + c(81, 68, 9, '#b8bcc4') + p('M74 66H89M74 71H88M78 60V76M85 61V76', null, 1),
    hanky: p('M66 70L94 66L90 92L78 84L68 92Z', '#fff') + p('M72 76L88 73', null, 1, ' style="stroke:#c93a27"'),
    spoon: p('M80 74L76 97', null, 4.5) + e(82, 63, 8, 12, '#b8bcc4') + e(82, 61, 3.5, 6, '#fff', .8),
    sign: p('M82 76V97', null, 4) + box(66, 54, 32, 24, 3, '#fff') + p('M73 59L91 73M91 59L73 73', null, 3.4, ' style="stroke:#c93a27"'),
    cup: p('M70 68H90L87 92H73Z', '#fff') + p('M90 73q9 1 6 8q-2 5-8 3', null, 2) + p('M76 62q-4-4 0-8M84 62q-4-4 0-8', null, 1.6) + p('M72 77H88', null, 5, ' style="stroke:#8a4b22"'),
    calc: box(70, 66, 22, 30, 3, '#4a4a68') + box(73, 69, 16, 7, 1, '#d6f0c0', 1) + [0, 1, 2].map(function (r) { return [0, 1, 2].map(function (k) { return dot(76 + k * 5, 81 + r * 5, 1.6, '#fff'); }).join(''); }).join(''),
    mirror: p('M79 82L75 97', null, 4.5) + e(82, 68, 12, 15, '#ffd36b') + e(82, 68, 8, 11, '#c6e0f7', 1.2) + p('M78 66l5-6', null, 1.6, ' style="stroke:#fff"'),
    menu: box(68, 62, 26, 34, 2, '#c93a27') + box(72, 68, 18, 8, 1, '#fff', 1) + p('M73 81H89M73 86H89M73 91H84', null, 1.6, ' style="stroke:#fff"'),
    fan: p('M82 96L60 74Q70 54 92 58Q100 66 98 78Z', '#ff9e8a') + p('M82 96L66 66M82 96L76 58M82 96L87 57M82 96L96 66', null, 1.2),
    stamp: c(81, 64, 7, '#8a4b22') + box(77, 70, 8, 11, 2, '#8a4b22') + box(69, 80, 24, 8, 2, '#c93a27') + p('M71 95H92', null, 3, ' style="stroke:#c93a27"'),
    lens: p('M76 82L68 96', null, 6) + c(83, 72, 12, '#c6e0f7', 3.4) + p('M78 68q3-5 8-4', null, 2, ' style="stroke:#fff"'),
    dumbbell: p('M68 84L94 70', null, 4.5) + box(62, 78, 9, 17, 3, '#4a4a68') + box(90, 62, 9, 17, 3, '#4a4a68'),
    bag: p('M75 70q0-14 9-14t9 14', null, 2.6) + p('M70 70H98L95 94H73Z', '#e86c9a') + p('M84 76l3 5l-3 5l-3-5Z', GOLD, 1),
    duck: e(80, 86, 15, 10, '#ffd21f') + c(75, 73, 8.5, '#ffd21f') + p('M68 72L58 75L68 78Z', '#f5a623', 1.4) + dot(74, 71, 1.6) + p('M80 85q6 6 11-1', null, 1.4),
    onion: p('M78 96L84 62', null, 8, ' style="stroke:#f4f7e8"') + p('M83 66L78 40M84 64L92 38M84 66L99 48', null, 6, ' style="stroke:#2f7d3a"') + p('M74 96l8 2', null, 2),
    clap: p('M66 90q-4-12 4-16l10 6q4 8-2 14Z', '#ffd9bc') + p('M96 90q4-12-4-16l-10 6q-4 8 2 14Z', '#f6c49b') + p('M81 72V64M73 72l-4-6M89 72l4-6', null, 1.8),
    popcorn: c(72, 70, 6, '#fff3c4') + c(81, 66, 7, '#fff3c4') + c(90, 70, 6, '#fff3c4') + p('M68 73H94L90 96H72Z', '#fff') + p('M76 74L78 95M86 74L84 95', null, 4, ' style="stroke:#c93a27"'),
    dryer: c(80, 72, 11, '#e86c9a') + box(56, 66, 16, 12, 3, '#e86c9a') + p('M82 82L86 96', null, 7) + c(80, 72, 4, '#fff') + p('M52 68h-8M52 74h-10M53 80h-7', null, 1.6),
    headset: p('M24 56Q20 20 50 20Q80 20 76 56', null, 4) + box(19, 50, 9, 17, 4, '#2f5f8f') + box(72, 50, 9, 17, 4, '#2f5f8f') + p('M76 66q-2 14-20 9', null, 2) + c(56, 75, 2.4, INK),
    bolt: p('M84 40L70 68H80L72 96L98 60H86L94 40Z', GOLD, 2),
    rose: p('M80 72Q84 86 76 98', null, 2.6, ' style="stroke:#2f7d3a"') + p('M80 84q10-6 12 0q-6 6-12 0Z', '#9fd486', 1.2) + c(80, 68, 9, '#c93a27') + p('M76 66q4-5 8 0q-3 7-7 2q1-3 4-2', null, 1.3),
    soda: p('M72 64H92L89 94H75Z', '#e4483a') + p('M84 64L90 48H97', null, 3) + p('M74 76H90', null, 4, ' style="stroke:#fff"'),
    laptop: box(60, 70, 34, 22, 2, '#4a4a68') + box(64, 74, 26, 14, 1, '#c6e0f7', 1) + p('M54 92H100L97 97H57Z', '#b8bcc4') + p('M68 78h12M68 83h18', null, 1.4),
    popper: p('M68 96L76 70L92 86Z', '#6a3a9c') + p('M80 68q-2-10 6-14M87 73q8-6 12 0M92 80q6 0 7 6', null, 2) + dot(78, 56, 2.4, '#e4483a') + dot(94, 62, 2.4, '#2f7d5b') + dot(70, 62, 2, '#f5a623'),
    sword: p('M76 74L94 40L98 38L97 43L82 77Z', '#dfe4ea') + p('M70 72L88 82', null, 4.5) + p('M78 78L72 92', null, 6, ' style="stroke:#8a4b22"') + c(71, 94, 3, GOLD),
    yarn: c(81, 82, 13, '#ff9e8a') + p('M70 78q12 2 20 12M72 74q14 0 20 10M70 86q10-2 16 8M94 84q6 8-4 12q-12 4-20-2', null, 1.4),
    scepter: p('M80 66L72 98', null, 4.5, ' style="stroke:#d9a53a"') + c(82, 58, 9, '#c93a27') + p('M82 49V41M77 44H87', null, 3) + p('M72 62q10 8 20 0', GOLD, 1.4),
    banana: p('M68 92Q94 92 92 58L86 58Q84 80 66 82Z', '#ffd21f') + p('M86 58l1-7h5v7', '#8a6a35', 1.4),
    trophy: p('M70 58H94Q94 80 82 80Q70 80 70 58Z', GOLD) + p('M70 62q-10 0-6 8q3 5 10 4M94 62q10 0 6 8q-3 5-10 4', null, 2.2) + box(78, 80, 8, 8, 1, GOLD) + box(72, 88, 20, 8, 2, '#8a4b22'),
    orb: c(80, 78, 15, '#7a48a8') + p('M72 72q4-8 12-7', null, 2.4, ' style="stroke:#fff"') + dot(84, 82, 2.4, '#fff') + dot(76, 86, 1.2, '#fff') + p('M64 94q16 10 32 0', GOLD)
  };

  var ACC = {
    none: '',
    blush: '<g fill="#f2686b" opacity=".55"><ellipse cx="33" cy="63" rx="5" ry="3"/><ellipse cx="67" cy="63" rx="5" ry="3"/></g>',
    glasses: c(40, 53, 9, null, 2) + c(60, 53, 9, null, 2) + p('M49 52h2', null, 2),
    monocle: c(60, 53, 9.5, null, 2.4) + p('M68 59Q74 72 68 84', null, 1.2),
    crumb: dot(35, 68, 1.8, '#8a4b22') + dot(39, 72, 1.3, '#8a4b22') + dot(63, 70, 1.6, '#8a4b22'),
    tearlol: p('M29 55q-9 2-7 9q6 1 9-6ZM71 55q9 2 7 9q-6 1-9-6Z', '#8fc3f0', 1.2),
    vein: p('M66 34q4 2 2 6M76 34q-4 2-2 6M66 34q2 4 6 2M76 40q-4-2-6 0', null, 1.8, ' style="stroke:#c93a27"'),
    rednose: c(50, 61, 4, '#f2686b', 1),
    sweat: p('M74 44Q80 54 75 57Q69 54 74 44Z', '#8fc3f0', 1.4),
    dark: '<g fill="#6a4a8a" opacity=".45"><ellipse cx="40" cy="60" rx="7" ry="3"/><ellipse cx="60" cy="60" rx="7" ry="3"/></g>',
    earring: c(25, 66, 4, GOLD, 1.4) + c(75, 66, 4, GOLD, 1.4),
    bandaid: '<g transform="rotate(-24 34 64)">' + box(27, 61, 15, 6.5, 3, '#f3dfb8', 1.2) + dot(34.5, 64.2, 1) + '</g>',
    whisker: p('M34 62L18 59M34 66L19 68M66 62L82 59M66 66L81 68', null, 1.2),
    mustache: p('M50 62Q44 58 38 63Q34 66 30 61Q33 71 42 68Q48 67 50 64Q52 67 58 68Q67 71 70 61Q66 66 62 63Q56 58 50 62Z', INK, 1),
    sparkle: ['M14 22', 'M87 30', 'M10 70'].map(function (m) { return p(m + 'q1 5 6 6q-5 1-6 6q-1-5-6-6q5-1 6-6Z', '#fff', 1.2); }).join('')
  };

  /* o.bg === false 이면 바탕 없이(잠긴 실루엣용) */
  function art(q, o) {
    var a = q.art, skin = SKIN[a.skin], hair = HAIRS[a.hair](HAIR[a.hc]);
    var tier = TIERS.filter(function (t) { return t.id === q.tier; })[0];
    var bg = o && o.bg === false ? '' : '<rect x="1" y="1" width="98" height="98" rx="18" fill="' + tier.bg + '"/>';
    var dress = p('M20 100Q22 78 38 76L62 76Q78 78 80 100Z', DRESS[a.dress]) + p('M38 76Q50 88 62 76L58 74H42Z', '#fff', 1.4);
    return '<svg class="dex-art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' + bg + hair[0] + dress + FACE[a.face](skin) +
      p('M49 58q-2 4 2 4', null, 1.4) + (BROWS[a.brows] || '') + EYES[a.eyes]() + MOUTHS[a.mouth] + hair[1] +
      ACC[a.acc] + CROWNS[a.crown] + PROPS[a.prop] + '</svg>';
  }

  /* ---------- 저장 · 뽑기 (화면 없이 테스트 가능) ---------- */

  function hash(s) {
    var h = 2166136261, i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return h >>> 0;
  }
  function count(v) { return typeof v === 'number' && isFinite(v) && v >= 1 ? Math.floor(v) : 0; }
  function clean(raw) {
    var st = { v: 1, owned: {}, shards: 0, day: '', got: {} }, k, g;
    if (!raw || typeof raw !== 'object') { return st; }
    if (raw.owned && typeof raw.owned === 'object') {
      for (k in raw.owned) { if (Object.prototype.hasOwnProperty.call(BY_ID, k) && count(raw.owned[k])) { st.owned[k] = count(raw.owned[k]); } }
    }
    st.shards = count(raw.shards);
    if (typeof raw.day === 'string') { st.day = raw.day; }
    if (raw.got && typeof raw.got === 'object') {
      for (k in raw.got) {
        g = raw.got[k];
        if (g && typeof g === 'object' && Object.prototype.hasOwnProperty.call(BY_ID, g.q)) { st.got[k] = { q: g.q, isNew: !!g.isNew, shards: count(g.shards) }; }
      }
    }
    return st;
  }
  var mem = null;   /* 저장이 막힌 기기에서 이번 방문 동안 이어 가는 값 */
  function storageOf(s) { if (s) { return s; } try { return root.localStorage || null; } catch (err) { return null; } }
  function load(s) {
    if (!s && mem) { return clean(mem); }
    var box_ = storageOf(s);
    try { return clean(JSON.parse(box_.getItem(KEY) || 'null')); } catch (err) { return clean(null); }
  }
  function save(st, s) {
    var box_ = storageOf(s);
    try { box_.setItem(KEY, JSON.stringify(st)); if (!s) { mem = null; } } catch (err) { if (!s) { mem = st; } }
  }
  function ownedCount(st) { return Object.keys(st.owned).length; }

  /* 판 하나를 푼 보상. o: { id, daily, day, mistakes, hints }. 같은 날 같은 판은 한 번만(다시 부르면 again: true로 같은 여왕). */
  function claim(o, s) {
    var st = load(s), key = (o.daily ? 'd:' : 'p:') + o.id, prev;
    if (st.day !== o.day) { st.day = o.day; st.got = {}; }
    prev = st.got[key];
    if (prev) { return { queen: BY_ID[prev.q], isNew: prev.isNew, shards: prev.shards, again: true, pity: false, quality: 0 }; }
    var quality = (o.hints ? 0 : 1) + (o.mistakes ? 0 : 1);
    var seed = [o.id, o.daily ? o.day : '', quality, ownedCount(st), st.shards].join('|');
    var roll = hash(seed + '|tier') % 100, odds = ODDS[quality], at = 0, sum = 0, i;
    for (i = 0; i < TIERS.length; i++) { sum += odds[TIERS[i].id]; if (roll < sum) { at = i; break; } }
    var pity = st.shards >= SHARD_GOAL;
    var needNew = o.daily || pity;
    var free = function (t) { return QUEENS.filter(function (q) { return q.tier === TIERS[t].id && (!needNew || !st.owned[q.id]); }); };
    var pool = free(at), d;
    /* 뽑힌 등급에 새 여왕이 없으면 가까운 등급(아래 먼저)에서 찾는다 */
    for (d = 1; !pool.length && d < TIERS.length; d++) {
      if (at - d >= 0) { pool = free(at - d); }
      if (!pool.length && at + d < TIERS.length) { pool = free(at + d); }
    }
    if (!pool.length) { pool = QUEENS.filter(function (q) { return q.tier === TIERS[at].id; }); }
    var q = pool[hash(seed + '|who') % pool.length];
    var isNew = !st.owned[q.id], gain = 0;
    if (pity && isNew) { st.shards -= SHARD_GOAL; } else { pity = false; }
    if (!isNew) { gain = TIERS.filter(function (t) { return t.id === q.tier; })[0].shard; st.shards += gain; }
    st.owned[q.id] = (st.owned[q.id] || 0) + 1;
    st.got[key] = { q: q.id, isNew: isNew, shards: gain };
    save(st, s);
    return { queen: q, isNew: isNew, shards: gain, again: false, pity: pity, quality: quality };
  }

  /* ---------- 화면 ---------- */

  var TEXT = {
    ko: {
      btn: '여왕 도감', title: '성깔 여왕 도감', progress: '{a} / {b}명 모심', shards: '왕관 조각 {n}/{g}', ready: '왕관 조각 {n}개 · 다음 판은 새 여왕 확정',
      how: '판을 풀 때마다 여왕 한 명이 와! 오늘의 판은 새 여왕 확정! 힌트·실수 없이 풀면 귀한 여왕이 잘 와 ㅋ',
      dup: '이미 모신 여왕이 또 오면 왕관 조각을 줘! {g}개 모이면 다음 판은 새 여왕 확정!',
      odds: '등급 확률: 힌트·실수 0 · 하나만 0 · 둘 다 있음', lock: '아직 못 만남', fresh: '새 여왕 등장!', again: '또 왔네 ㅋ! 왕관 조각 +{n}', had: '이 판에서 모신 여왕이야',
      perfect: '힌트·실수 0 — 귀한 여왕 확률 업!', open: '도감 보기', close: '닫기', back: '목록으로', times: '{n}번 만남', cell: '{name}, {tier}'
    },
    en: {
      btn: 'Queen book', title: 'Sassy Queen Book', progress: '{a} / {b} collected', shards: 'Crown shards {n}/{g}', ready: '{n} crown shards · next solve is a new queen',
      how: 'Every solve brings a queen! Daily boards always bring a new one. No hints and no mistakes boost your rare odds.',
      dup: 'A queen you already have leaves crown shards! {g} shards make your next solve a brand new queen.',
      odds: 'Tier odds: clean · one slip · hint and mistake', lock: 'Not met yet', fresh: 'A new queen!', again: 'Her again! LOL — crown shards +{n}', had: 'Your queen for this board',
      perfect: 'No hints, no mistakes: better rare odds!', open: 'Open book', close: 'Close', back: 'Back', times: 'Met {n} times', cell: '{name}, {tier}'
    }
  };
  function tr(lang, k, v) {
    var s = TEXT[lang === 'en' ? 'en' : 'ko'][k];
    return s.replace(/\{(\w+)\}/g, function (m, n) { return v && v[n] != null ? v[n] : m; });
  }
  function nameOf(q, lang) { return lang === 'en' ? q.en : q.ko; }
  function quoteOf(q, lang) { return lang === 'en' ? q.qen : q.qko; }
  function tierOf(q) { return TIERS.filter(function (t) { return t.id === q.tier; })[0]; }
  function tag(q, lang) { var t = tierOf(q); return '<span class="dex-tag dex-tag--' + q.tier + '">' + t[lang === 'en' ? 'en' : 'ko'] + '</span>'; }

  /* 결과 화면 속 등장 장면 */
  function showReward(el, r, lang) {
    if (!el) { return; }
    if (!r) { el.hidden = true; return; }
    var q = r.queen, st = load(), head = r.again ? tr(lang, 'had') : r.isNew ? tr(lang, 'fresh') : tr(lang, 'again', { n: r.shards });
    el.className = 'dex-reward dex-reward--' + q.tier + (r.isNew && !r.again ? ' is-new' : '');
    el.innerHTML = '<p class="dex-head">' + head + '</p><div class="dex-stage">' + art(q) + '</div>' +
      '<p class="dex-name">' + tag(q, lang) + '<b>' + nameOf(q, lang) + '</b></p><p class="dex-quote">“' + quoteOf(q, lang) + '”</p>' +
      (!r.again && r.quality === 2 ? '<p class="dex-note">' + tr(lang, 'perfect') + '</p>' : '') +
      '<button class="mm-btn mm-btn--ghost" type="button">' + tr(lang, 'open') + ' · ' + ownedCount(st) + '/' + QUEENS.length + '</button>';
    el.querySelector('button').addEventListener('click', function () { openBook(lang); });
    el.hidden = false;
  }

  var onShut = null;
  function dialog() {
    var d = root.document.getElementById('dexDlg');
    if (d) { return d; }
    d = root.document.createElement('dialog');
    d.id = 'dexDlg'; d.className = 'dex-dlg'; d.setAttribute('aria-labelledby', 'dexTitle');
    root.document.body.appendChild(d);
    d.addEventListener('click', function (ev) { if (ev.target === d) { d.close(); } });
    d.addEventListener('close', function () { var f = onShut; onShut = null; if (f) { f(); } });
    return d;
  }

  function openBook(lang, onClose) {
    var d = dialog(), st = load(), n = ownedCount(st);
    var oddsRows = TIERS.map(function (t) { return '<li><span>' + t[lang === 'en' ? 'en' : 'ko'] + '</span><b>' + ODDS[2][t.id] + ' · ' + ODDS[1][t.id] + ' · ' + ODDS[0][t.id] + '%</b></li>'; }).join('');
    var groups = TIERS.map(function (t) {
      var list = QUEENS.filter(function (q) { return q.tier === t.id; });
      var have = list.filter(function (q) { return st.owned[q.id]; }).length;
      return '<h3><span class="dex-tag dex-tag--' + t.id + '">' + t[lang === 'en' ? 'en' : 'ko'] + '</span><span>' + have + '/' + list.length + '</span></h3><div class="dex-grid">' +
        list.map(function (q) {
          if (!st.owned[q.id]) {
            return '<div class="dex-cell is-locked" role="img" aria-label="' + tr(lang, 'lock') + '">' + art(q, { bg: false }) + '<span>???</span></div>';
          }
          return '<button type="button" class="dex-cell" data-q="' + q.id + '">' + art(q) + '<span>' + nameOf(q, lang) + '</span></button>';
        }).join('') + '</div>';
    }).join('');
    d.innerHTML = '<div class="dex-sheet"><div class="dex-top"><h2 id="dexTitle" tabindex="-1">' + tr(lang, 'title') + '</h2>' +
      '<button type="button" class="dex-x" data-x aria-label="' + tr(lang, 'close') + '">✕</button></div>' +
      '<div class="dex-list"><p class="dex-progress"><b>' + tr(lang, 'progress', { a: n, b: QUEENS.length }) + '</b></p>' +
      '<div class="dex-bar" aria-hidden="true"><i style="width:' + Math.round(n / QUEENS.length * 100) + '%"></i></div>' +
      '<p class="dex-shards">' + tr(lang, st.shards >= SHARD_GOAL ? 'ready' : 'shards', { n: st.shards, g: SHARD_GOAL }) + '</p>' +
      '<p class="dex-note">' + tr(lang, 'how') + '</p>' + groups +
      '<p class="dex-note">' + tr(lang, 'dup', { g: SHARD_GOAL }) + '</p><p class="dex-note">' + tr(lang, 'odds') + '</p><ul class="dex-odds">' + oddsRows + '</ul></div>' +
      '<div class="dex-one" hidden></div></div>';
    var list = d.querySelector('.dex-list'), one = d.querySelector('.dex-one'), back = 0;
    d.querySelector('[data-x]').addEventListener('click', function () { d.close(); });
    list.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-q]');
      if (!b) { return; }
      var q = BY_ID[b.getAttribute('data-q')];
      back = d.scrollTop;
      one.innerHTML = '<div class="dex-stage">' + art(q) + '</div><p class="dex-name">' + tag(q, lang) + '<b>' + nameOf(q, lang) + '</b></p><p class="dex-quote">“' + quoteOf(q, lang) + '”</p>' +
        '<p class="dex-note">' + tr(lang, 'times', { n: st.owned[q.id] }) + '</p><button type="button" class="mm-btn">' + tr(lang, 'back') + '</button>';
      one.querySelector('button').addEventListener('click', function () { one.hidden = true; list.hidden = false; d.scrollTop = back; b.focus({ preventScroll: true }); });
      list.hidden = true; one.hidden = false; d.scrollTop = 0; one.querySelector('button').focus({ preventScroll: true });
    });
    if (onClose) { onShut = onClose; }
    if (!d.open) { d.showModal(); }
    d.scrollTop = 0;
    d.querySelector('#dexTitle').focus({ preventScroll: true });
  }

  var api = { KEY: KEY, QUEENS: QUEENS, TIERS: TIERS, ODDS: ODDS, SHARD_GOAL: SHARD_GOAL, art: art, load: load, claim: claim, showReward: showReward, openBook: openBook };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.QueenDex = api;

  if (root.document) {
    var label = function () {
      var b = root.document.getElementById('dexBtn');
      if (b) { b.setAttribute('aria-label', tr(root.MonoMintI18n ? root.MonoMintI18n.lang : 'ko', 'btn')); }
    };
    root.document.addEventListener('monomint:langchange', function () {
      var d = root.document.getElementById('dexDlg');
      if (d && d.open) { d.close(); }
      label();
    });
    label();
  }
})(typeof window !== 'undefined' ? window : globalThis);
