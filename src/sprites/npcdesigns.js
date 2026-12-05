// NPC designs for the v2 sprite system, built from each NPC's look data (data/npcs.js) so every villager has a
// race-true head, a build that matches how they move, their own colours and what they carry. Individual hand-tuned
// silhouettes come on top of this (see the NPC redesign pass); this is the shared translation layer.
import { BODIES, CHAIN } from "./designs.js";
import { NPCS } from "../data/npcs.js";
import { SKIN, HAIR_COLORS, CLOTH, PANTS, SHOES } from "../characters/looks.js";

const HEAD = { human: "human", liska: "liska", kessari: "kessari", rhone: "rhone", mosskin: "mosskin", fae: "fae", seren: "seren" };
const RACE_HAIR = { liska: "fox", kessari: "crest", mosskin: "leafy" };
const HAIR = { bun: "bun", braid: "braid", short: "short", long: "long", curly: "curly", spiky: "spiky", shaved: null, ponytail: "long", bob: "short" };
const HAT = { headband: "band", cap: "cap", straw: "straw", hood: "hood", beret: "cap" };

function buildFor(look, style) {
  if (look.race === "fae") return BODIES.fae;
  if (look.body === "small") return BODIES.child;
  if (look.body === "stout") return BODIES.broad;
  if (look.body === "tall") return style === "heavy" ? BODIES.stocky : BODIES.tall;
  if (style === "elder") return BODIES.elder;
  if (style === "heavy") return BODIES.stocky;
  return BODIES.slight;
}

export function npcDesign(id) {
  const n = NPCS[id], L = n.look, style = n.style;
  const cloth = CLOTH[L.cloth ?? 0], cloth2 = CLOTH[L.cloth2 ?? L.cloth ?? 0], hairC = HAIR_COLORS[L.hairColor ?? 0][0];
  const head = L.race === "human" ? (L.body === "small" ? "child" : style === "elder" ? "elder" : "human") : HEAD[L.race] || "human";
  const D = {
    id, name: n.name, body: buildFor(L, style), head,
    skin: SKIN[L.skin ?? 0][0], eyes: "#1c1826",
    hair: (RACE_HAIR[L.race] || HAIR[L.hair]) ? { style: RACE_HAIR[L.race] || HAIR[L.hair], color: hairC } : null,
    outfit: { top: cloth[0], shirt: cloth2[0], sleeveLen: 0.85, cuff: cloth2[0], pants: PANTS[L.pants ?? 0][0], boots: SHOES[L.shoes ?? 0][0], bootTop: 0.25, belt: "#2e2018", buckle: "#a8905a", open: 0 },
    gear: [], chains: [],
    gait: { stride: style === "heavy" ? 0.85 : style === "bouncy" ? 1.1 : style === "elder" ? 0.75 : 0.95, lift: style === "bouncy" ? 3.2 : 2.2, arm: style === "prim" ? 0.3 : 0.45, lean: style === "elder" ? 0.12 : 0.05, bob: style === "bouncy" ? 1.4 : 0.9 },
    carry: n.item || null,
  };
  if (!D.hair) D.hair = { style: "short", color: SKIN[L.skin ?? 0][1], none: true };
  const o = D.outfit;
  // garments
  if (L.outfit === "robe") { o.skirt = 13; o.flare = 2.2; o.sleeveLen = 1; o.beltLo = 0.04; }
  if (L.outfit === "dress") { o.skirt = 9; o.flare = 2; o.skirtColor = cloth[0]; o.top = cloth[0]; o.shirt = cloth2[0]; D.chains.push(CHAIN.apronTie(cloth2[0])); }
  if (L.outfit === "coat") { D.chains.push(CHAIN.coatTail(cloth[0], 3)); o.open = 0.4; o.shirt = cloth2[0] === cloth[0] ? "#a8987a" : cloth2[0]; }
  if (L.outfit === "vest") { o.top = cloth2[0]; o.chestBand = cloth[0]; o.sleeveLen = 0.55; o.shirt = cloth2[0]; o.open = 0.2; }
  if (L.outfit === "tunic") { o.sleeveLen = 0.6; o.hemBand = cloth2[0]; }
  // race features
  if (L.race === "liska") { D.fur = "#b8683a"; D.earInner = "#e8c8b0"; D.legs = "digi"; D.claws = true; D.chains.push({ ...CHAIN.tail("#b8683a", "#efe4d0"), stiff: 0.4, drag: 6 }); D.hair.color = "#b8683a"; D.hair.accent = hairC; }
  if (L.race === "kessari") { D.beak = "#c8a050"; D.legs = "bird"; }
  if (L.race === "rhone") { D.horn = "#d8ccb0"; }
  if (L.race === "mosskin") { D.leaf = "#5a8a4a"; D.mark = "#3a5a2a"; }
  if (L.race === "fae") { D.wings = { len: 9, color: "#bfe0e8", torn: true }; }
  if (L.race === "seren") { D.mark = "#9ad8f4"; }
  if (L.beard) { D.beard = L.race === "rhone" || style === "elder" ? "full" : "short"; D.beardColor = hairC; }
  if (L.hat && HAT[L.hat]) D.hat = { kind: HAT[L.hat], color: CLOTH[L.hatColor ?? 0][0] };
  if (L.cape === "scarf") { const c = CLOTH[L.capeColor ?? 0][0]; D.gear.push({ kind: "scarf", at: "neck", color: c }); D.chains.push(CHAIN.scarfTail(c, c)); }
  if (L.cape === "long") D.chains.push(CHAIN.cape(CLOTH[L.capeColor ?? 0][0], 8));
  if (L.bag === "satchel" || L.bag === "pouch") D.gear.push({ kind: "pouch", at: "belt", side: "L", color: "#5e3e26" });
  if (L.bag === "backpack") D.gear.push({ kind: "tube", at: "back", color: "#5e4630", cap: "#8a7a5a" });
  if (L.hair === "braid") D.chains.push(CHAIN.braid("#a8905a"));
  return D;
}
