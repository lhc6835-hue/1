// Contact sheet: every race and many poses, on alternating light and grass backgrounds.
import { resolveLook } from "../../src/characters/looks.js";
import { poseFor, blitCharacter } from "../../src/characters/anim.js";
export const LOOKS = [
  { race: "human", body: "human", skin: 1, hair: "ponytail", hairColor: 2, eyes: 1, outfit: "tunic", cloth: 0, cape: "short", capeColor: 1, bag: "satchel" },
  { race: "human", body: "tall", skin: 3, hair: "short", hairColor: 0, outfit: "coat", cloth: 2, pants: 1, hat: "beret", hatColor: 7 },
  { race: "liska", body: "human", skin: 0, hair: "bob", hairColor: 2, outfit: "dress", cloth: 11, cape: "scarf", capeColor: 3 },
  { race: "fae", body: "tiny", skin: 0, hair: "bun", hairColor: 3, outfit: "dress", cloth: 6 },
  { race: "mosskin", body: "small", hair: "short", hairColor: 8, outfit: "tunic", cloth: 3 },
  { race: "rhone", body: "stout", hair: "shaved", hairColor: 5, outfit: "vest", cloth: 8, cloth2: 1 },
  { race: "kessari", body: "human", hair: "spiky", hairColor: 6, outfit: "robe", cloth: 10, cape: "long", capeColor: 2 },
  { race: "seren", body: "tall", hair: "long", hairColor: 11, outfit: "robe", cloth: 5 },
  { race: "human", body: "small", skin: 2, hair: "curly", hairColor: 1, outfit: "vest", cloth: 9, hat: "cap", hatColor: 2, bag: "backpack" },
  { race: "human", body: "human", skin: 4, hair: "braid", hairColor: 7, outfit: "tunic", cloth: 4, hat: "straw", acc: "glasses" },
];
const ANIMS = ["idle", "walk", "walk", "walk", "run", "run", "rise", "apex", "fall", "land", "turn", "climb", "sit", "talk", "pickup", "gather", "chop", "cast", "reel", "cook", "attack1", "attack2", "attack3", "roll", "hurt", "celebrate", "wave", "glide"];
export default async function (cv, q) {
  const Z = +(q.get("z") || 4), cw = 34, ch = 40;
  cv.width = cw * ANIMS.length * Z; cv.height = ch * LOOKS.length * Z;
  const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false; ctx.scale(Z, Z);
  LOOKS.forEach((l, j) => {
    const L = resolveLook(l);
    ANIMS.forEach((a, i) => {
      ctx.fillStyle = (i + j) % 2 ? "#cfc6b4" : "#5a7a4a"; ctx.fillRect(i * cw, j * ch, cw, ch);
      const tt = a.startsWith("attack") ? 0.12 : a === "cast" ? 0.6 : 0.03;
      const P = poseFor({ anim: a, t: tt, dist: i * 6, seed: j, style: l.race === "fae" ? "floaty" : "normal" });
      blitCharacter(ctx, L, P, i * cw + 17, j * ch + 35, 1);
    });
  });
}
