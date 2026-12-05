// Quests: id -> { name, kind (main/side/event), giver, steps: [objective text], reward text }.
// Progress lives in state.quests[id] = { step, done, t }. Steps advance from dialogue and world events.

export const QUESTS = {
  // ---- main: Prologue & Chapter 1 "이끼의 약속"
  m_letter: { kind: "main", name: "늦은 편지", giver: null, steps: ["숲길을 따라 사람이 사는 곳을 찾기", "솔빛 마을의 기록관 오르다에게 편지를 전하기"], reward: "" },
  m_glyphs: { kind: "main", name: "세 개의 문양", giver: "orda", steps: ["숲에 남은 세 개의 문양석을 찾아 탁본하기 (계곡 · 동굴 · 유적)", "오르다에게 탁본을 보여주기"], reward: "약속의 유적 안쪽 문" },
  m_warden: { kind: "main", name: "이끼 파수꾼", giver: "orda", steps: ["약속의 유적 가장 안쪽, 파수꾼의 문으로 가기", "파수꾼을 지나 성소에 들어가기"], reward: "기억의 등불" },
  m_echo: { kind: "main", name: "기다리는 사람", giver: null, steps: ["속삭임 계곡의 벤치에서 기억의 등불을 비춰 보기", "티리와 이야기하기"], reward: "" },
  m_glade: { kind: "main", name: "기억의 빈터", giver: null, steps: ["유적의 기억 다리를 건너 숲의 빈터로 가기", "빈터 한가운데의 기억과 마주하기"], reward: "첫 번째 단서" },
  // ---- side
  q_stew: { kind: "side", name: "버섯이 떨어졌어요", giver: "mina", steps: ["갈색 버섯 3개를 미나에게 가져다주기"], reward: "숲 스튜 조리법, 60 실버" },
  q_bram: { kind: "side", name: "아픈 나무꾼", giver: "ruel", steps: ["따뜻한 국물 요리(숲 스튜나 생선 수프)를 브람에게 가져다주기"], reward: "손도끼" },
  q_gloves: { kind: "side", name: "반딧불 석탄", giver: "baren", steps: ["반딧불 동굴에서 반딧불 석탄 3개 캐 오기", "바렌에게 석탄 건네기"], reward: "덩굴 장갑 (덩굴 벽 오르기)" },
  q_feathers: { kind: "side", name: "바람을 엮는 법", giver: "fell", steps: ["높은 곳에 걸린 바람 깃털 5개 모으기", "펠에게 깃털 가져가기"], reward: "바람 망토 (활공)" },
  q_carp: { kind: "side", name: "달잉어", giver: "haro", steps: ["밤의 연못에서 전설의 달잉어 낚기", "하로에게 보여주기"], reward: "달잉어 박제, 하로의 이야기" },
  q_dawnbell: { kind: "side", name: "새벽에만 피는 꽃", giver: "ruel", steps: ["새벽(5~8시)에 새벽종꽃 따 오기"], reward: "새벽 샐러드 조리법, 이끼 부적 제작법" },
  q_chronicle: { kind: "side", name: "흩어진 연대기", giver: "orda", steps: ["숲 곳곳에 숨겨진 연대기 쪽 5장 모으기", "오르다에게 가져가기"], reward: "메아리 조각" },
  q_toy: { kind: "side", name: "잃어버린 여우", giver: "noel", steps: ["노엘의 나무 여우 인형 찾기 (계곡 연못 근처)", "노엘에게 돌려주기"], reward: "노엘의 그림 (가구)" },
  q_crystal: { kind: "side", name: "푸른 수정", giver: "koko", steps: ["반딧불 동굴 깊은 곳에서 푸른 수정 캐 오기"], reward: "코코 상점 새 물건, 반짝 파이 조리법" },
  // ---- event
  e_lantern: { kind: "event", name: "등불의 밤", giver: "mina", steps: ["계절의 마지막 날 저녁, 마을 광장의 등불 축제에 가기", "미나에게 등불 받기"], reward: "추억" },
};

export const QUEST_KIND = { main: "메인", side: "부탁", event: "행사" };
