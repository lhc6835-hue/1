// Appearance data: palettes and parts for the player customizer and every NPC.

// muted, grounded colors (no candy tones): skin, hair and cloth all lean a little grey
export const SKIN = [
  ["#e6c8ac", "#bf9a80"], ["#d2a888", "#a67e64"], ["#b4845e", "#8a6046"], ["#8a5e40", "#68442e"], ["#5e3e2a", "#432a1c"],
];
export const SKIN_RACE = {
  mosskin: ["#8aac6a", "#5e7e4a"], seren: ["#aecad6", "#7e9cb0"], rhone: ["#a88a76", "#80665a"], kessari: ["#d6c0a0", "#ac9478"],
};
export const HAIR_COLORS = [
  ["#2e2422", "#1c1514"], ["#5a3a26", "#3c2618"], ["#8e5430", "#64381e"], ["#b8945a", "#8a6a3a"], ["#cfc4aa", "#a09680"],
  ["#6e7078", "#4c4e56"], ["#26304a", "#181e30"], ["#5e2a30", "#3e1a20"], ["#344e3a", "#223428"], ["#8a5060", "#623644"],
  ["#4a3e6a", "#302848"], ["#c8ccd2", "#9aa0a8"],
];
export const EYE_COLORS = ["#1a1418", "#22344a", "#2a3a22", "#4a2a18", "#3a2244", "#1a3e3a"];
export const CLOTH = [
  ["#3e5a4c", "#2a3e36"], ["#7e4434", "#582e24"], ["#38496a", "#26334c"], ["#9a8448", "#6e5c30"], ["#5a3e5a", "#3e2a40"],
  ["#b2aa98", "#857e70"], ["#4e5a36", "#363e26"], ["#6a3038", "#4a2028"], ["#33333e", "#22222a"], ["#a46a3e", "#784a2a"],
  ["#567a88", "#3c5662"], ["#a08088", "#765c64"],
];
export const PANTS = [["#3e3028", "#2a201a"], ["#2a3240", "#1c222c"], ["#5a4c36", "#403626"], ["#34402f", "#242c20"], ["#a89c80", "#7e745e"]];
export const SHOES = [["#3a2620", "#241814"], ["#24222a", "#16141a"], ["#5e4630", "#423020"], ["#5a2a22", "#3e1c16"]];

export const HAIR_STYLES = ["short", "bob", "long", "ponytail", "spiky", "bun", "braid", "curly", "shaved"];
export const HAIR_NAMES = { short: "짧은 머리", bob: "단발", long: "긴 머리", ponytail: "포니테일", spiky: "삐죽 머리", bun: "올림머리", braid: "땋은 머리", curly: "곱슬", shaved: "아주 짧게" };
export const HATS = ["none", "beret", "straw", "hood", "cap", "flower", "headband"];
export const HAT_NAMES = { none: "없음", beret: "베레모", straw: "밀짚모자", hood: "두건", cap: "깃털 모자", flower: "꽃핀", headband: "머리띠" };
export const OUTFITS = ["tunic", "dress", "coat", "vest", "robe"];
export const OUTFIT_NAMES = { tunic: "여행자 튜닉", dress: "원피스", coat: "긴 외투", vest: "조끼와 셔츠", robe: "로브" };
export const CAPES = ["none", "short", "long", "scarf"];
export const CAPE_NAMES = { none: "없음", short: "짧은 망토", long: "긴 망토", scarf: "목도리" };
export const BAGS = ["none", "satchel", "backpack", "pouch"];
export const BAG_NAMES = { none: "없음", satchel: "어깨 가방", backpack: "배낭", pouch: "허리 주머니" };
export const ACCESSORIES = ["none", "glasses", "earring", "necklace", "freckles"];
export const ACC_NAMES = { none: "없음", glasses: "동그란 안경", earring: "귀걸이", necklace: "목걸이", freckles: "주근깨" };

export const BODY = {
  // grounded proportions: small head (~1/5 of height), long legs, ~24px tall adults (3 tiles)
  human: { leg: 10, torso: 7, head: 5, tw: 5 },
  small: { leg: 6, torso: 5, head: 5, tw: 4 },
  tall: { leg: 11, torso: 8, head: 5, tw: 6 },
  tiny: { leg: 5, torso: 4, head: 4, tw: 3 },
  stout: { leg: 8, torso: 8, head: 5, tw: 7 },
};

export const DEFAULT_PLAYER = {
  race: "human", body: "human", skin: 1, hair: "ponytail", hairColor: 2, eyes: 1,
  outfit: "tunic", cloth: 0, pants: 0, shoes: 0, hat: "none", hatColor: 3, cape: "short", capeColor: 1,
  bag: "satchel", acc: "none", accColor: 3,
};

/** resolve a look (indices -> concrete colors) once; result is what the rig reads */
export function resolveLook(l) {
  const race = l.race || "human";
  const skin = SKIN_RACE[race] || SKIN[l.skin ?? 1];
  return {
    ...l,
    race,
    B: BODY[l.body || "human"],
    skinC: skin,
    hairC: l.hairRaw || HAIR_COLORS[l.hairColor ?? 0],
    eyeC: EYE_COLORS[l.eyes ?? 0],
    clothC: l.clothRaw || CLOTH[l.cloth ?? 0],
    cloth2C: l.cloth2Raw || CLOTH[l.cloth2 ?? 5],
    pantsC: PANTS[l.pants ?? 0],
    shoesC: SHOES[l.shoes ?? 0],
    hatC: CLOTH[l.hatColor ?? 3],
    capeC: CLOTH[l.capeColor ?? 1],
    accC: CLOTH[l.accColor ?? 3],
    key: JSON.stringify(l),
  };
}
