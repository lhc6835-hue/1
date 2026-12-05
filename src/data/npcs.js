// The people of Emerald Forest. Each NPC: look (rig), walk style, voice pitch, schedule, likes, and a talk()
// function that returns dialogue nodes for the current situation (see src/systems/dialogue.js for node types).
// Schedules: [fromHour, map, xTile, anim?] — the last matching entry wins; `rain` overrides outdoors in bad weather.

const loved = (...a) => a, liked = (...a) => a;

export const NPCS = {
  orda: {
    name: "오르다", title: "기록관", race: "인간", age: "일흔둘",
    look: { race: "human", body: "human", skin: 0, hair: "bun", hairColor: 9, eyes: 0, outfit: "robe", cloth: 4, pants: 1, shoes: 1, acc: "glasses", cape: "scarf", capeColor: 5 },
    style: "elder", pitch: 0.8, item: "book",
    schedule: [[0, "archive", 10, "sleep"], [7, "archive", 14, "read"], [18, "village", 104, "read"], [21, "archive", 10, "sleep"]],
    rain: [[7, "archive", 14, "read"]],
    loves: loved("page1", "page2", "page3", "page4", "page5", "herbtea", "echoshard"), likes: liked("wildflower", "dawnbell", "berryjam"), dislikes: ["oldboot", "glowcoal"],
    desc: "솔빛 마을의 기록관. 숲에서 일어난 일을 40년 넘게 적어 왔다. 늘 빈 의자 하나를 치우지 않는다.",
  },
  mina: {
    name: "미나", title: "여관 '느린 사과' 주인", race: "인간", age: "서른넷",
    look: { race: "human", body: "human", skin: 2, hair: "braid", hairColor: 3, eyes: 2, outfit: "dress", cloth: 1, cloth2: 5, pants: 0, shoes: 0, hat: "headband", hatColor: 5 },
    style: "normal", pitch: 1.1, item: "ladle",
    schedule: [[0, "inn", 30, "sleep"], [6, "village", 66, "water"], [9, "inn", 21, "idle"], [23, "inn", 30, "sleep"]],
    rain: [[6, "inn", 21, "idle"]],
    loves: loved("forestStew", "dawnbell", "honeybread"), likes: liked("mushroom", "berry", "herb", "grilledfish"), dislikes: ["oldboot", "stone"],
    desc: "할머니에게 물려받은 여관을 지킨다. 손님 이름은 한 번 들으면 절대 잊지 않는다.",
  },
  koko: {
    name: "코코", title: "잡화상", race: "리스카", age: "스물여덟",
    look: { race: "liska", body: "human", skin: 1, hair: "short", hairColor: 6, eyes: 3, outfit: "vest", cloth: 9, cloth2: 5, pants: 2, shoes: 2, bag: "pouch", hat: "cap", hatColor: 7 },
    style: "bouncy", pitch: 1.2,
    schedule: [[0, "shop", 26, "sleep"], [8, "shop", 18, "idle"], [17, "village", 80, "idle"], [20, "shop", 26, "sleep"]],
    rain: [[8, "shop", 18, "idle"]],
    loves: loved("crystal", "berryjam", "glowpie"), likes: liked("acorn", "copper", "trout"), dislikes: ["moss", "oldboot"],
    desc: "남쪽 항구에서 올라온 여우족 상인. 셈이 빠르고 말이 더 빠르다. 반짝이는 것에 약하다.",
  },
  baren: {
    name: "바렌", title: "대장장이", race: "론", age: "쉰하나",
    look: { race: "rhone", body: "stout", skin: 4, hair: "shaved", hairColor: 0, eyes: 0, outfit: "vest", cloth: 8, cloth2: 9, pants: 0, shoes: 1, beard: true },
    style: "heavy", pitch: 0.65, item: "hammer",
    schedule: [[0, "smithy", 8, "sleep"], [7, "smithy", 18, "hammer"], [12, "inn", 36, "eat"], [13, "smithy", 18, "hammer"], [19, "inn", 38, "idle"], [22, "smithy", 8, "sleep"]],
    loves: loved("iron", "glowcoal", "forestStew"), likes: liked("copper", "grilledfish", "log"), dislikes: ["wildflower", "berryjam"],
    desc: "북쪽 산맥에서 내려온 뿔 달린 론족. 말수가 적지만 망치 소리로 대답한다.",
  },
  ruel: {
    name: "루엘", title: "약초상", race: "모스킨", age: "모름",
    look: { race: "mosskin", body: "tall", skin: 1, hair: "long", hairColor: 10, eyes: 5, outfit: "robe", cloth: 6, pants: 3, shoes: 2, bag: "satchel" },
    style: "prim", pitch: 0.95, item: "basket",
    schedule: [[0, "herb", 24, "sleep"], [6, "forest_edge", 160, "gather"], [9, "herb", 16, "craft"], [17, "village", 96, "idle"], [20, "herb", 24, "sleep"]],
    rain: [[6, "herb", 16, "craft"]],
    loves: loved("dawnbell", "dew", "herbtea"), likes: liked("herb", "moss", "mushroom", "wildflower"), dislikes: ["grilledfish", "copper"],
    desc: "피부에 이끼가 자라는 숲의 사람. 식물의 이름을 사람 이름보다 잘 기억한다.",
  },
  fell: {
    name: "펠", title: "발명가", race: "페이", age: "백열둘",
    look: { race: "fae", body: "small", skin: 3, hair: "spiky", hairColor: 11, eyes: 4, outfit: "coat", cloth: 10, pants: 1, shoes: 2, acc: "glasses", bag: "backpack" },
    style: "floaty", pitch: 1.35,
    schedule: [[0, "treehouse", 10, "sleep"], [8, "treehouse", 20, "craft"], [18, "village", 30, "think"], [22, "treehouse", 10, "sleep"]],
    rain: [[8, "treehouse", 20, "craft"]],
    loves: loved("feather", "crystal", "copper"), likes: liked("acorn", "rope", "plank"), dislikes: ["herbtea", "moss"],
    desc: "마을 위 고목에 집을 짓고 사는 페이족. 날개가 반쯤 찢어져 날지 못한다. 대신 나는 것을 만든다.",
  },
  haro: {
    name: "하로", title: "늙은 어부", race: "인간", age: "예순아홉",
    look: { race: "human", body: "human", skin: 3, hair: "shaved", hairColor: 9, eyes: 1, outfit: "coat", cloth: 10, pants: 2, shoes: 0, hat: "straw", hatColor: 3, beard: true },
    style: "elder", pitch: 0.75, item: "rod",
    schedule: [[0, "village", 190, "sleep"], [5, "ravine", 33, "fishwait"], [11, "inn", 40, "eat"], [14, "ravine", 33, "fishwait"], [20, "village", 190, "sit"], [22, "village", 190, "sleep"]],
    loves: loved("mooncarp", "fishsoup", "catfish"), likes: liked("trout", "perch", "grilledfish"), dislikes: ["berryjam", "wildflower"],
    desc: "계곡 연못에서 반평생을 보냈다. 달잉어를 딱 한 번 봤다고 한다. 아무도 믿지 않는다.",
  },
  noel: {
    name: "노엘", title: "마을 아이", race: "인간", age: "아홉",
    look: { race: "human", body: "small", skin: 1, hair: "curly", hairColor: 4, eyes: 1, outfit: "tunic", cloth: 3, pants: 4, shoes: 3, acc: "freckles" },
    style: "bouncy", pitch: 1.5,
    schedule: [[0, "inn", 12, "sleep"], [8, "village", 74, "idle"], [12, "inn", 14, "eat"], [14, "village", 120, "idle"], [18, "inn", 12, "sleep"]],
    rain: [[8, "inn", 14, "read"]],
    loves: loved("toy", "berry", "honeybread"), likes: liked("acorn", "wildflower", "minnow", "feather"), dislikes: ["herbtea", "stone"],
    desc: "미나의 조카. 질문이 많고 무서운 게 없다. 동굴만 빼고.",
  },
  tirri: {
    name: "티리", title: "벤치의 노인", race: "케사리", age: "일흔다섯",
    look: { race: "kessari", body: "human", skin: 0, hair: "short", hairColor: 8, eyes: 0, outfit: "coat", cloth: 2, pants: 1, shoes: 1, cape: "scarf", capeColor: 7 },
    style: "elder", pitch: 0.7,
    schedule: [[0, "village", 160, "sleep"], [7, "village", 141, "sit"], [16, "ravine", 64, "sit"], [21, "village", 160, "sleep"]],
    rain: [[7, "inn", 44, "sit"]],
    loves: loved("echoshard", "dawnbell", "herbtea"), likes: liked("wildflower", "honeybread", "feather"), dislikes: ["oldboot"],
    desc: "새 부리를 닮은 얼굴의 케사리 노인. 매일 저녁 계곡 벤치에 앉아 누군가를 기다린다. 누구를 기다리는지는 모른다고 한다.",
  },
  serafine: {
    name: "세라핀", title: "유리 순례자", race: "세렌", age: "알 수 없음",
    look: { race: "seren", body: "tall", skin: 0, hair: "long", hairColor: 7, eyes: 5, outfit: "coat", cloth: 5, cloth2: 2, pants: 1, shoes: 1, cape: "long", capeColor: 2 },
    style: "prim", pitch: 0.9, item: "spear",
    schedule: [[0, "ruins", 22, "sit"], [6, "ruins", 26, "idle"], [20, "ruins", 22, "sit"]],
    loves: loved("crystal", "echoshard", "page5"), likes: liked("herbtea", "dew", "glowpie"), dislikes: ["glowcoal", "oldboot"],
    desc: "유리 같은 피부의 세렌족. 세렌은 아무것도 잊지 못한다. 그래서 그녀는 잊힌 것들을 찾아 걷는다.",
  },
  bram: {
    name: "브람", title: "나무꾼", race: "인간", age: "마흔",
    look: { race: "human", body: "tall", skin: 3, hair: "short", hairColor: 1, eyes: 2, outfit: "vest", cloth: 1, cloth2: 6, pants: 0, shoes: 0, beard: true },
    style: "heavy", pitch: 0.8,
    schedule: [[0, "bramhouse", 14, "sleep"]],
    healthy: [[0, "bramhouse", 14, "sleep"], [7, "forest_edge", 210, "chop"], [17, "inn", 34, "idle"], [21, "bramhouse", 14, "sleep"]],
    loves: loved("forestStew", "fishsoup", "honeybread"), likes: liked("log", "grilledfish", "mushroomskewer"), dislikes: ["wildflower"],
    desc: "숲 가장자리에서 나무를 하는 사내. 쓰러진 나무만 벤다는 원칙이 있다.",
  },
};

// small talk by situation (used when no topic has priority)
export function smallTalk(id, g) {
  const h = g.hour, w = g.weather, s = g.season;
  const T = {
    orda: [
      h < 10 && "아침 공기에 잉크가 잘 마르지. 좋은 날이야.",
      h >= 18 && "저녁엔 눈이 침침해서 큰 글씨만 읽는단다. 늙는다는 건 그런 거야.",
      w === "rain" && "비 오는 날 기록관은 종이 냄새가 진해져. 난 이 냄새가 좋아.",
      w === "memory" && "기억비… 오늘 같은 날엔 다들 이유 없이 마음이 무거워지지. 옛날엔 축복이라 불렀는데.",
      "책장 맨 아래 칸은 건드리지 말아 주렴. 아직 정리가 안 됐어. …40년째.",
      "뭔가 떠오르는 게 있으면 적어 두렴. 기억은 생각보다 빨리 흐려진단다.",
    ],
    mina: [
      h < 9 && "아침 우물물이 제일 차가워. 국을 끓이면 맛이 달라.",
      h >= 20 && "이 시간엔 바렌 씨랑 하로 할아버지가 꼭 같은 자리에 앉아. 서로 말은 안 하면서.",
      w === "rain" && "비 오는 날엔 손님이 늘어. 다들 젖은 신발을 난롯가에 말리러 오거든.",
      s === "winter" && "겨울엔 스튜 냄비를 하루 종일 불에 올려 둬. 문 열 때마다 김이 확 나지.",
      "배고프면 언제든 와. 외상은… 한 번까지만.",
      "노엘 봤어? 또 어디로 사라졌는지 몰라.",
    ],
    koko: [
      "구경은 공짜! 만지는 것도 공짜! 사 가는 건… 당연히 공짜 아니지.",
      w === "rain" && "비 오면 장사 공치는 날이야. 그래도 우산은 잘 팔리지. …우산 들여놓을걸.",
      h >= 17 && "오늘 장사 끝! 이제부터는 그냥 수다 떠는 여우야.",
      "남쪽 항구엔 바다가 하늘보다 넓어. 언젠가 보여 주고 싶다.",
    ],
    baren: [
      "…음.",
      "쇠는 거짓말을 안 해. 두드린 만큼 단단해지지.",
      h >= 19 && "하루 일 끝나고 마시는 사과주 한 잔. 그걸로 충분해.",
      w === "storm" && "천둥 치는 날엔 불이 잘 붙어. 이상하지?",
      "도구가 망가지면 가져와. 버리는 것보다 고치는 게 낫다.",
    ],
    ruel: [
      h < 9 && "이 시간 숲은 이슬 냄새가 나요. 식물들이 제일 수다스러운 시간이죠.",
      w === "rain" && "비는 숲의 식사 시간이에요. 방해하지 않는 게 예의랍니다.",
      s === "autumn" && "가을엔 버섯이 말을 많이 해요. 독버섯은 특히 말이 많죠. 조심하세요.",
      "허브는 햇빛 반, 그늘 반. 사람도 그렇죠.",
      "제 팔의 이끼요? 아프지 않아요. 오히려 비 오는 날엔 간지러워요.",
    ],
    fell: [
      "날개가 찢어졌다고 하늘을 포기할 순 없지! 공기는 결국 계산이야, 계산.",
      "바람 깃털이 왜 높은 데만 걸리는지 알아? 깃털도 높은 데를 좋아하거든. 나처럼.",
      w === "storm" && "오늘 같은 바람이면 실험 대신 창문을 지켜야 해. 지난번엔 지붕이 날아갔거든.",
      "내 집 승강기 타 봤어? 도르래 열두 개! 세 번 중에 두 번은 멀쩡하게 올라가.",
    ],
    haro: [
      h < 11 && "쉿. 송어가 듣는다.",
      w === "rain" && "비 오는 날 밤엔 메기가 올라와. 젊었을 땐 밤새 기다렸지.",
      "달잉어? …보름 무렵, 자정쯤. 물이 은빛으로 갈라졌어. 그날 이후로 아무도 내 말을 안 믿지.",
      "낚시는 기다리는 법을 배우는 일이야. 물고기는 그다음이고.",
    ],
    noel: [
      "있잖아, 동굴에 반딧불이 사는 거 알아? 근데 난 안 가. 무서워서가 아니라… 그냥 안 가.",
      "티리 할아버지는 왜 맨날 계곡에 앉아 있어? 물어보면 모른대. 어른들은 이상해.",
      w === "rain" && "비 오는 날엔 이모가 밖에 못 나가게 해. 그래서 창문에 그림 그려.",
      "나중에 크면 펠 아저씨처럼 하늘 나는 거 만들 거야. 아니 진짜로 날 거야.",
    ],
    tirri: [
      "…아, 미안하네. 잠깐 딴생각을 했어.",
      h >= 16 && "해 질 녘 계곡은 소리가 멀리 가지. 누가 부르면 여기서도 들릴 거야.",
      "왜 여기 앉아 있냐고? …글쎄. 오래전부터 그래 왔어. 이유는 잊어버렸지만, 습관은 남더군.",
      w === "memory" && "기억비가 오는군. …이상하지, 이 비만 오면 누군가 웃는 소리가 들리는 것 같아.",
    ],
    serafine: [
      "세렌은 잊지 못합니다. 첫걸음부터 어제의 빗방울 수까지. 무겁냐고요? …익숙해졌을 뿐이에요.",
      "이 유적의 돌들은 아직 약속을 기억합니다. 귀를 대 보세요.",
      h >= 20 && "불 곁에 앉으세요. 밤의 유적은 차갑습니다.",
      "잊는다는 건 어떤 기분인가요? 저는 그게 늘 궁금했어요.",
    ],
    bram: [
      g.flag("helped_bram") ? "덕분에 다시 도끼를 들 수 있게 됐어. 쓰러진 나무만 베는 거, 잊지 않았지?" : "콜록… 미안, 오늘은 일어나기가 힘드네.",
      "숲은 필요한 만큼만 내준다. 그 이상을 가져가면 숲이 기억해.",
    ],
  };
  const list = (T[id] || ["..."]).filter(Boolean);
  return list[Math.floor((g.day * 7 + h) % list.length)];
}

// greeting by time of day and relationship
export function greeting(id, g) {
  const hearts = g.hearts(id), h = g.hour;
  const first = !g.flag("met_" + id);
  if (first) return null;
  const tod = h < 11 ? "좋은 아침" : h < 17 ? "안녕" : "좋은 저녁";
  if (hearts >= 6) return `${tod}, ${g.playerName}! 왔구나.`;
  if (hearts >= 3) return `${tod}, ${g.playerName}.`;
  return null;
}
