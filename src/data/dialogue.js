// Story and quest dialogue. topics[npc] is an ordered list of (g) => nodes | null; the first that returns nodes
// is played. Node types (see systems/dialogue.js):
//   "text"                      the NPC speaks
//   ["p", "text"]               the player speaks
//   ["n", "text"]               narration
//   [npcId, "text"]             someone else speaks
//   { choice: [[label, nodes, cond?], ...] }
//   { do: (g) => void }         effect
//   { emote: "anim", t }        NPC plays an animation
// Relationship points are given by the dialogue runner (+8 for the first talk each day).

import { smallTalk, greeting } from "./npcs.js";

const Q = (g, id) => g.q(id); // -1 not started, n = current step, 99 done

export const TOPICS = {
  orda: [
    (g) => Q(g, "m_letter") === 1 && [
      { do: (g) => g.set("met_orda") },
      "어서 오렴. 기록관은 처음이지? 여기 사람들은 다 아는 얼굴인데.",
      ["p", "숲에서 깨어났을 때 이 편지를 쥐고 있었어요. 받는 사람이 오르다 씨라고 적혀 있어서요."],
      { emote: "read", t: 1.4 },
      "…이 봉인. 이건 우리 집안 봉인이야. 그런데 날짜가… 40년 전이구나.",
      "'언니에게. 약속을 지키러 가. 돌아오면 다 이야기해 줄게. 종이 다시 울리기 전에—' …여기서 글씨가 끊겼어.",
      "이상하지. 나한테 동생이 있었던가? …있었던 것 같기도 하고. 가슴 한쪽이 텅 빈 것처럼 아파.",
      { choice: [
        ["동생이 있었던 게 아닐까요?", ["모르겠어. 이 마을 누구도 그런 이야기를 한 적이 없어. 그런데 왜… 저 빈 의자를 한 번도 치우지 못했을까."]],
        ["저도 기억이 없어요. 이름조차.", ["그렇구나. 기억이 없는 사람이 잊힌 편지를 들고 왔다니. 우연치고는 너무 잘 맞는걸."]],
      ] },
      "편지 끝에 그림이 하나 있어. 세 개의 문양. 숲 곳곳에 이런 돌이 서 있단다. 계곡에 하나, 반딧불 동굴에 하나, 그리고 약속의 유적에 하나.",
      "탁본을 떠다 주겠니? 문양을 맞춰 보면 이 편지가 어디로 가려 했는지 알 수 있을지도 몰라.",
      { do: (g) => { g.qDone("m_letter"); g.qStart("m_glyphs"); g.give("glyphrub", 1, true); g.rel("orda", 30); } },
      "아, 그리고 — 오늘 밤은 여관에서 묵으렴. 미나에게 내 이름을 대면 돼. 네 이름은… 뭐라고 부르면 될까?",
      { do: (g) => g.askName() },
      (g) => [`${g.playerName}. 좋은 이름이야. 이 책에 적어 둘게. 그래야 잊지 않지.`],
    ],
    (g) => Q(g, "m_glyphs") === 0 && g.glyphCount() >= 3 && [
      "세 문양을 다 모았구나! 어디 보자…",
      { do: (g) => g.qStep("m_glyphs", 1) },
      { emote: "read", t: 1.6 },
      "'파수꾼의 문은 세 문양을 지닌 자에게 열린다. 이름을 잃은 자는 이름을 찾고, 약속을 잃은 자는 약속을 찾으리라.'",
      "그리고 서명이… 리엔. 리엔이라.",
      { emote: "think", t: 1.2 },
      "그 이름을 소리 내어 말하니까 목이 메는구나. 왜일까. 처음 듣는 이름인데.",
      ["p", "유적 안쪽에 문이 있다고 했죠. 가 볼게요."],
      "조심하렴. 유적엔 이끼 파수꾼이 산다는 옛이야기가 있어. 세라핀이라는 순례자가 유적 입구에 머문다고 들었다. 그 사람에게 먼저 물어보렴.",
      { do: (g) => { g.qDone("m_glyphs"); g.qStart("m_warden"); g.rel("orda", 40); g.xp(60); } },
    ],
    (g) => Q(g, "m_glyphs") === 0 && [
      `문양석은 ${g.glyphCount()}개 찾았구나. 계곡, 동굴, 유적… 서두르지 않아도 돼. 40년을 기다린 편지니까.`,
      g.glyphCount() === 0 ? "계곡의 문양석은 폭포 근처에 있을 거야. 동굴 것은 덩굴 너머 깊숙한 곳에 있다더구나." : "남은 문양석도 곧 찾을 거야. 넌 길을 잘 찾는 눈을 가졌어.",
    ],
    (g) => Q(g, "m_echo") >= 0 && Q(g, "m_echo") < 99 && g.flag("saw_lien_echo") && !g.flag("orda_heard_echo") && [
      { do: (g) => g.set("orda_heard_echo") },
      ["p", "계곡에서 리엔의 메아리를 봤어요. 티리 씨에게 약속을 남기고 있었어요."],
      "티리에게…? 그 노인이 매일 저녁 계곡에 가는 게…",
      "아. 아아. 그랬구나. 우리는 모두, 무언가를 잊고도 그 자리를 지키고 있었던 거야.",
      "빈터로 가렴. 리엔이 마지막으로 향한 곳. 이 숲의 기억이 고이는 곳이야. 기억의 다리는 등불을 든 자에게만 보인다고 연대기에 적혀 있어.",
      { do: (g) => g.rel("orda", 40) },
    ],
    (g) => g.q("q_chronicle") === -1 && g.flag("met_orda") && g.q("m_letter") === 99 && [
      "그러고 보니 부탁이 하나 있어. 오래된 연대기가 있었는데, 몇 해 전 폭풍에 쪽들이 흩어져 버렸단다.",
      "숲 어딘가에 아직 남아 있을 거야. 다섯 장. 찾으면 가져다주겠니?",
      { do: (g) => { g.qStart("q_chronicle"); if (g.has("page1")) g.toast("연대기 1쪽은 이미 갖고 있다."); } },
    ],
    (g) => g.q("q_chronicle") === 0 && g.chronicleCount() >= 5 && [
      "다섯 장 모두! 이 종이 냄새… 고마워.",
      { emote: "read", t: 1.8 },
      "'…우리는 잊기로 했다. 그것이 숲을 지키는 유일한 길이었기에.' 잊기로 했다고? 일부러?",
      "이 조각을 받아 주렴. 연대기 사이에 끼워져 있었어. 귀에 대면 누군가의 목소리가 들려. 나는… 차마 오래 듣지 못하겠더구나.",
      { do: (g) => { g.qDone("q_chronicle"); g.give("echoshard", 1); g.rel("orda", 80); g.xp(80); } },
    ],
    (g) => g.q("q_chronicle") === 0 && [`연대기는 ${g.chronicleCount()}장 모았구나. 쪽들은 보통 사람 눈에 띄지 않는 곳에 숨어 있어. 벽 뒤나, 높은 가지 위나.`],
    (g) => g.flag("chapter1_done") && [
      g.state.ending === "return" ? "리엔… 이제는 기억이 나. 동생의 웃음소리까지. 아프지만, 고마워. 잊은 채로 사는 것보다 훨씬 나아." :
      g.state.ending === "seal" ? "요즘은 빈 의자를 보면 마음이 편안해. 이유는 모르지만… 누군가 잘 지키고 있는 것 같아서." :
      "가끔 네 얼굴을 보면 낯익어. 오래전에 알던 누군가처럼. …이상한 소리지? 늙은이의 착각이야.",
    ],
  ],
  mina: [
    (g) => !g.flag("met_mina") && [
      { do: (g) => g.set("met_mina") },
      "어서 와요, '느린 사과'에! …처음 보는 얼굴인데? 여행자?",
      g.q("m_letter") === 99 ? ["p", "오르다 씨가 여기서 묵으라고 하셨어요."] : ["p", "숲에서 길을 잃었다가 겨우 나왔어요."],
      g.q("m_letter") === 99 ? "오르다 할머니가? 그럼 손님이 아니라 식구지. 2층 끝방 써요. 침대에서 자면 하루가 넘어가고 기운이 다 돌아와요." : "어머, 고생했겠다. 따뜻한 거 줄게. 그리고 기록관의 오르다 할머니한테도 꼭 가 봐요. 이 마을 일은 그분이 다 알아.",
      { do: (g) => { g.set("can_sleep_inn"); g.give("honeybread", 1); } },
      "그 빵은 서비스. 다음부터는 돈 받아요!",
    ],
    (g) => g.q("q_stew") === -1 && g.flag("met_mina") && g.day >= 1 && [
      "아, 마침 잘 왔어요! 버섯이 똑 떨어졌지 뭐야. 스튜를 못 끓이고 있어요.",
      "숲길에 갈색 버섯이 자라요. 쓰러진 나무 근처요. 세 개만 가져다줄래요? 보답으로 할머니 스튜 조리법 알려줄게요.",
      { choice: [["좋아요, 다녀올게요.", [{ do: (g) => g.qStart("q_stew") }, "고마워요! 미나 할머니 비법은 아무한테나 안 알려 주는 거예요."]], ["지금은 좀 바빠요.", ["그래요? 그럼 생각나면 말해 줘요."]]] },
    ],
    (g) => g.q("q_stew") === 0 && g.has("mushroom", 3) && [
      "버섯이다! 와, 향 좋다.",
      { do: (g) => { g.take("mushroom", 3); g.qDone("q_stew"); g.learn("forestStew"); g.money(60); g.rel("mina", 60); g.xp(40); } },
      "약속대로 조리법이에요. 버섯 둘, 허브 둘, 생선 하나. 부엌에서 천천히 끓이면 돼요. 집에 부엌이 없으면 여기 화덕 써도 되고.",
      "아, 그리고 브람 씨가 요즘 몸이 안 좋대요. 따뜻한 국물이 필요할 텐데…",
    ],
    (g) => g.q("q_stew") === 0 && ["버섯 세 개, 잊지 않았죠? 숲길 쓰러진 나무 근처예요."],
    (g) => g.isFestival() && g.q("e_lantern") <= 0 && [
      "왔구나! 오늘은 등불의 밤이에요. 계절이 끝나는 날, 잊고 싶지 않은 걸 등불에 적어서 하늘로 보내요.",
      "자, 이거. 하나는 꼭 띄워야 해요. 뭘 적을지는 비밀!",
      { do: (g) => { g.qStart("e_lantern"); g.qStep("e_lantern", 1); } },
      { choice: [
        ["오늘 만난 사람들의 이름", [{ do: (g) => g.set("lantern_wish", "names") }]],
        ["아직 떠오르지 않는 내 이름", [{ do: (g) => g.set("lantern_wish", "self") }]],
        ["편지 속의 그 사람", [{ do: (g) => g.set("lantern_wish", "lien") }]],
      ] },
      { do: (g) => g.lanternCutscene() },
    ],
    (g) => g.flag("helped_bram") && !g.flag("mina_thanks_bram") && [{ do: (g) => { g.set("mina_thanks_bram"); g.rel("mina", 30); } }, "브람 씨 일어났다면서요? 다들 고마워해요. 이 마을은 작아서, 소문이 빨라."],
    (g) => g.hour >= 9 && g.hour < 22 && !g.flag("shop_inn_today") && [
      { do: (g) => g.set("shop_inn_today") },
      "뭐 먹을래요? 오늘 화덕은 따끈해요.",
      { do: (g) => g.openShop("inn") },
    ],
  ],
  koko: [
    (g) => !g.flag("met_koko") && [
      { do: (g) => g.set("met_koko") },
      "오! 새 얼굴! 새 얼굴은 새 손님! 코코 잡화점에 온 걸 환영해!",
      "씨앗, 미끼, 밧줄, 천, 점토… 숲에서 주운 건 내가 사 줄게. 정직한 값으로. 진짜야. 여우는 거짓말 안 해. 자주는.",
    ],
    (g) => g.q("q_crystal") === -1 && g.flag("met_koko") && g.flag("visited_cave") && [
      "너 반딧불 동굴 다녀왔지? 냄새로 알아. 그 깊은 곳에 푸른 수정이 자란다던데…",
      "하나만 가져다줘! 남쪽 항구에선 그게 금보다 비싸. 대신 내 비밀 창고를 열어 줄게.",
      { do: (g) => g.qStart("q_crystal") },
    ],
    (g) => g.q("q_crystal") === 0 && g.has("crystal") && [
      "이 빛 좀 봐… 아니, 팔 생각 없어. 이건 내가 가질 거야. 고마워, 진짜로.",
      { do: (g) => { g.take("crystal", 1); g.qDone("q_crystal"); g.set("koko_stock2"); g.learn("glowpie"); g.rel("koko", 90); g.xp(60); } },
      "약속대로 창고 개방! 그리고 이거, 우리 할머니 반짝 파이 조리법. 수정 가루는 아주 조금만 넣어야 해.",
    ],
    (g) => g.hour >= 8 && g.hour < 17 && [{ do: (g) => g.openShop("koko") }],
  ],
  baren: [
    (g) => !g.flag("met_baren") && [
      { do: (g) => g.set("met_baren") },
      "…새 얼굴이군.",
      "바렌이다. 쇠를 다룬다. 필요하면 말해.",
    ],
    (g) => g.q("q_gloves") === -1 && g.flag("met_baren") && g.q("m_glyphs") >= 0 && [
      "동굴에 갈 생각이냐. 덩굴 벽을 넘으려면 맨손으론 안 된다.",
      "반딧불 석탄. 세 개. 그걸로 덩굴을 쥐어도 미끄러지지 않는 장갑을 만들어 주지. 석탄은 동굴 벽에서 빛나는 걸 캐면 된다. 곡괭이는 빌려주마.",
      { do: (g) => { g.qStart("q_gloves"); if (!g.has("pickaxe")) g.give("pickaxe", 1); } },
    ],
    (g) => g.q("q_gloves") === 0 && g.has("glowcoal", 3) && [
      "…좋은 석탄이다.",
      { do: (g) => { g.take("glowcoal", 3); g.qStep("q_gloves", 1); } },
      { emote: "hammer", t: 2.2 },
      "다 됐다. 덩굴 장갑. 위쪽 방향키로 덩굴을 쥐어라.",
      { do: (g) => { g.qDone("q_gloves"); g.give("vinegloves", 1); g.unlock("vine"); g.rel("baren", 80); g.xp(60); } },
    ],
    (g) => g.q("q_gloves") === 0 && [`석탄은 세 개. 지금 ${g.count("glowcoal")}개.`],
    (g) => g.hour >= 7 && g.hour < 19 && g.flag("met_baren") && [{ do: (g) => g.openShop("baren") }],
  ],
  ruel: [
    (g) => !g.flag("met_ruel") && [
      { do: (g) => g.set("met_ruel") },
      "어머, 놀라지 마세요. 피부에 이끼가 있는 사람은 처음 보시죠? 모스킨이에요. 루엘이라고 해요.",
      "약초가 필요하면 오세요. 그리고 숲에서 뭘 따든, 뿌리는 남겨 주세요. 내일도 자라야 하니까요.",
    ],
    (g) => g.q("q_bram") === -1 && g.flag("met_ruel") && g.flag("met_mina") && [
      "브람 씨 소식 들었어요? 숲 가장자리 오두막에 사는 나무꾼이요. 열이 내리지 않아요.",
      "약보다 따뜻한 국물이 필요해요. 숲 스튜나 생선 수프 같은 거요. 가져다주시겠어요? 그 사람, 혼자 살거든요.",
      { do: (g) => g.qStart("q_bram") },
    ],
    (g) => g.q("q_dawnbell") === -1 && g.flag("met_ruel") && g.day >= 2 && [
      "부탁이 하나 있어요. 새벽종꽃이라고, 새벽에만 고개를 드는 꽃이 있어요. 숲길 고목 언덕에 피죠.",
      "해가 뜨면 오므라들어서 보이지 않아요. 새벽 다섯 시에서 여덟 시 사이에만요.",
      { do: (g) => g.qStart("q_dawnbell") },
    ],
    (g) => g.q("q_dawnbell") === 0 && g.has("dawnbell") && [
      "새벽종꽃…! 아직 이슬이 맺혀 있네요.",
      { do: (g) => { g.take("dawnbell", 1); g.qDone("q_dawnbell"); g.learn("dawnsalad"); g.learn("mosscharm"); g.rel("ruel", 90); g.xp(60); } },
      "고마워요. 두 가지를 알려 드릴게요. 새벽 샐러드 조리법이랑, 이끼 부적 만드는 법. 부적은 가만히 있으면 상처가 아물어요.",
    ],
    (g) => g.hour >= 9 && g.hour < 17 && g.flag("met_ruel") && [{ do: (g) => g.openShop("ruel") }],
  ],
  fell: [
    (g) => !g.flag("met_fell") && [
      { do: (g) => g.set("met_fell") },
      "손님이다! 승강기 타고 올라온 거야? 살아서? 훌륭해!",
      "난 펠. 페이족이지. 날개? 아, 이거. 찢어졌어. 백 년 전에. 그래서 지금은 나는 대신 '나는 것'을 만들어.",
      "바람 망토라고 들어 봤어? 바람 깃털 다섯 개만 있으면 만들 수 있어. 깃털은 높은 데에 걸려 있어. 아주 높은 데.",
      { do: (g) => g.qStart("q_feathers") },
      (g) => g.feathers() > 0 ? [`벌써 ${g.feathers()}개 갖고 있어? 눈이 좋네!`] : [],
    ],
    (g) => g.q("q_feathers") === 0 && g.feathers() >= 5 && [
      "다섯 개! 다섯 개야! 잠깐만, 잠깐만…",
      { do: (g) => g.qStep("q_feathers", 1) },
      { emote: "craft", t: 2.4 },
      "짜잔! 바람 망토! 공중에서 점프를 꾹 누르고 있으면 천천히 내려가. 떨어지는 걸 '활공'으로 바꾸는 거지.",
      "숲길 고목 저 멀리 가지 끝에 구멍이 하나 있다던데. 걸어서는 못 가. 날아서라면… 몰라도.",
      { do: (g) => { g.qDone("q_feathers"); g.give("glidecloak", 1); g.unlock("glide"); g.set("glide_seen"); g.rel("fell", 100); g.xp(80); } },
    ],
    (g) => g.q("q_feathers") === 0 && [`깃털은 ${g.feathers()}/5. 고목 위, 계곡 절벽, 동굴 천장… 높은 곳은 다 의심해 봐!`],
  ],
  haro: [
    (g) => !g.flag("met_haro") && [
      { do: (g) => g.set("met_haro") },
      "…물고기가 놀라잖나. 앉게.",
      { emote: "fishwait", t: 1 },
      "낚시 해 봤나? 없다고? 허. 그럼 이걸 쓰게. 내 두 번째 낚싯대야. 첫 번째는 달잉어가 가져갔지.",
      { do: (g) => { g.give("rod", 1); g.rel("haro", 20); } },
      "물가에 서서 Q를 누르면 던진다. 찌가 움직이면 바로 당기고, 줄이 끊어지지 않게 힘을 조절해. 나머지는 물이 가르쳐 줄 거야.",
      { do: (g) => g.qStart("q_carp") },
      "그리고… 달잉어를 보면 꼭 알려 주게. 보름 무렵 자정, 이 연못이야. 다들 늙은이 헛소리라지만.",
    ],
    (g) => g.q("q_carp") === 0 && g.has("mooncarp") && [
      "그, 그건…!",
      { emote: "think", t: 1.2 },
      "은빛 비늘. 달 같은 눈. 맞아. 맞아! 내가 본 게 꿈이 아니었어!",
      "고맙네, 젊은이. 오십 년 묵은 체증이 내려갔어. 이건 자네 거야. 내 거라고 해 봐야, 내가 놓친 거니까.",
      { do: (g) => { g.qDone("q_carp"); g.give("trophy", 1); g.rel("haro", 150); g.money(200); g.xp(150); } },
      "…그날 밤 달잉어 위에 누가 서 있었어. 물 위에, 맨발로. 등불을 든 여자였지. 이 얘기는 아무한테도 안 했네.",
    ],
  ],
  noel: [
    (g) => !g.flag("met_noel") && [
      { do: (g) => g.set("met_noel") },
      "너 누구야? 처음 보는데. 어디서 왔어? 숲? 숲에서 왔다고? 숲에 사람이 살아?",
      ["p", "숲에서 깨어났어. 그 전은 기억이 안 나."],
      "우와. 그럼 넌 숲이 낳은 거야? 멋지다!",
    ],
    (g) => g.q("q_toy") === -1 && g.flag("met_noel") && [
      "있잖아… 비밀인데. 내 여우 인형을 잃어버렸어. 계곡 연못에 놀러 갔다가.",
      "이모한테 말하면 혼나. 계곡엔 혼자 가지 말랬거든. 찾아 줄 수 있어?",
      { do: (g) => g.qStart("q_toy") },
    ],
    (g) => g.q("q_toy") === 0 && g.has("toy") && [
      "여우다!! 귀 한쪽 닳은 거 맞아! 내 거야!",
      { do: (g) => { g.take("toy", 1); g.qDone("q_toy"); g.give("painting", 1); g.rel("noel", 120); g.xp(40); } },
      "이거 줄게. 내가 그린 그림이야. 마을 언덕. 집에 걸어 둬! 꼭!",
    ],
  ],
  tirri: [
    (g) => !g.flag("met_tirri") && [
      { do: (g) => g.set("met_tirri") },
      "…아. 누가 온 줄도 몰랐군. 티리라네.",
      "이 나이가 되면 앉아 있는 게 일이야. 특히 해 질 녘엔 계곡 벤치에 앉아 있지. 왜냐고? …글쎄.",
    ],
    (g) => g.q("m_echo") === 1 && [
      ["p", "티리 씨. 계곡 벤치에서… 누군가의 메아리를 봤어요. 리엔이라는 사람이요."],
      { emote: "think", t: 1.6 },
      "리엔.",
      "…리엔. 그래. 리엔이었어. 이 벤치에서 기다리라고 했지. 종이 울리기 전에 돌아온다고.",
      "사십 년 동안 기다리면서 누구를 기다리는지도 몰랐다니. 우스운 노인이지.",
      { choice: [
        ["우습지 않아요. 약속을 지키신 거예요.", ["…고맙네. 그 말이 듣고 싶었던 것 같아.", { do: (g) => g.rel("tirri", 80) }]],
        ["리엔은 어디로 갔을까요?", ["빈터. 숲의 기억이 모이는 곳이라고 했어. 유적 너머, 다리가 없는 곳에 다리가 있다고. 그땐 무슨 말인지 몰랐지."]],
      ] },
      "자네 손에 든 등불… 그거, 리엔 것과 똑같군. 아니, 그것 자체인가.",
      "가 보게. 리엔이 못다 한 걸, 자네가 끝내 줄 수 있을지도 모르니.",
      { do: (g) => { g.qDone("m_echo"); g.qStart("m_glade"); g.rel("tirri", 60); g.xp(80); } },
    ],
    (g) => g.flag("chapter1_done") && [
      g.state.ending === "return" ? "이제 기다리지 않아도 되네. 그래도 해 질 녘엔 여기 앉아. 이젠 슬프지 않아. 그리울 뿐이지." :
      g.state.ending === "seal" ? "요즘도 해 질 녘엔 이 벤치에 앉게 돼. 기다리는 게 뭔지는 모르겠지만, 나쁘지 않아." :
      "자네 웃는 모습이… 누구를 닮았는데. 아니야, 신경 쓰지 말게.",
    ],
  ],
  serafine: [
    (g) => !g.flag("met_serafine") && [
      { do: (g) => g.set("met_serafine") },
      "멈추세요. …아, 칼을 든 자가 아니군요. 실례했습니다.",
      "세라핀입니다. 세렌족 순례자예요. 잊힌 약속을 찾아 걷고 있죠.",
      g.q("m_warden") >= 0 ? ["p", "유적 안쪽, 파수꾼의 문으로 가야 해요."] : ["p", "이 유적에 문양석이 있다고 들었어요."],
      "이 안에는 이끼 파수꾼이 있습니다. 약속을 지키는 돌. 싸울 수도 있고, 약속을 증명할 수도 있죠.",
      "맨손으로는 안 됩니다. 이 검을 빌려 드릴게요. 순례자의 검. 가볍지만 정직해요.",
      { do: (g) => { g.give("sword", 1); g.equip("sword"); g.set("hasSword"); } },
      "X로 베고, 연속으로 누르면 세 번까지 이어집니다. C로 구르면 공격을 피할 수 있고, V로 막을 수 있어요. 가시벌들이 유적 입구에 둥지를 틀었으니, 연습 삼아 조심히.",
    ],
    (g) => g.q("m_warden") === 0 && !g.has("token") && g.chronicleCount() >= 3 && [
      "연대기를 읽으셨군요. 눈빛이 달라졌어요.",
      "그렇다면 이걸 드리죠. 파수꾼의 증표. 파수꾼은 약속을 기억하는 자를 공격하지 않습니다. 싸울지, 증표를 보일지는 당신의 선택이에요.",
      { do: (g) => { g.give("token", 1); g.rel("serafine", 60); } },
    ],
    (g) => g.q("m_warden") === 0 && ["파수꾼의 문은 유적 가장 깊은 곳에 있습니다. 문양 세 개가 모이면 열리죠. 연대기 쪽을 세 장 이상 읽었다면 다른 길도 있어요."],
    (g) => g.flag("warden_spared") && !g.flag("sera_spared_talk") && [{ do: (g) => { g.set("sera_spared_talk"); g.rel("serafine", 80); } }, "파수꾼과 싸우지 않았군요. …세렌은 이런 순간을 잊지 못해요. 다행이죠."],
    (g) => g.flag("warden_fought") && !g.flag("sera_fought_talk") && [{ do: (g) => { g.set("sera_fought_talk"); g.rel("serafine", 30); } }, "파수꾼을 쓰러뜨렸군요. 그는 다시 일어날 겁니다. 돌은 오래 기억하니까요. 원망하진 않을 거예요."],
  ],
  bram: [
    (g) => !g.flag("met_bram") && [
      { do: (g) => g.set("met_bram") },
      "콜록… 누구요? 아, 루엘이 보냈나. 미안하오, 일어나질 못해서.",
    ],
    (g) => g.q("q_bram") === 0 && (g.has("forestStew") || g.has("fishsoup")) && [
      "이 냄새… 스튜인가?",
      { do: (g) => { g.take(g.has("forestStew") ? "forestStew" : "fishsoup", 1); g.qDone("q_bram"); g.set("helped_bram"); g.give("axe", 1); g.rel("bram", 120); g.xp(70); } },
      { emote: "eat", t: 1.6 },
      "…살 것 같군. 몸이 데워지니 머리도 맑아져.",
      "이거 받아 주시오. 내 손도끼요. 쓰러진 통나무나 그루터기를 다듬을 수 있소. 살아 있는 나무는 베지 마시오. 숲이 기억하니까.",
    ],
  ],
};

/** pick the dialogue for an NPC now */
export function talkTo(id, g) {
  for (const t of TOPICS[id] || []) {
    const r = t(g);
    if (r && r.length) return r;
  }
  const out = [];
  const gr = greeting(id, g);
  if (gr) out.push(gr);
  out.push(smallTalk(id, g));
  return out;
}
