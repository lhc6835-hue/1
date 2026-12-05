// Character designs. A design is what a character IS (body, materials, gear, cloth chains, gait);
// poses come from anims.js. Player equipment changes produce a new design via playerDesign(equip).

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];

// ------------------------------------------------------------------ body types
export const BODIES = {
  // the wanderer: lean, long-legged, a traveller's build (~35px with hair)
  wanderer: { thigh: 8.2, shin: 8.0, ankle: 1.5, torso: 9.6, shDrop: 1.5, shX: -0.2, neck: 1.2, neckR: 1.15, upper: 5, fore: 4.6,
    r: { thigh: [2.0, 1.5], shin: [1.5, 1.2], upper: [1.4, 1.2], fore: [1.2, 1.0], hand: 1.05 }, prof: [[-2.8, 2.2], [-2.3, 1.8], [-2.8, 2.7], [-2.2, 1.8]] },
  slight: { thigh: 7.2, shin: 7.0, ankle: 1.4, torso: 9.4, shDrop: 1.4, shX: -0.2, neck: 1.3, neckR: 1.0, upper: 4.8, fore: 4.4,
    r: { thigh: [1.7, 1.3], shin: [1.3, 1.1], upper: [1.2, 1.0], fore: [1.05, 0.9], hand: 0.95 }, prof: [[-2.4, 1.9], [-1.8, 1.3], [-2.0, 2.2], [-1.6, 1.3]] },
  tall: { thigh: 8.6, shin: 8.4, ankle: 1.5, torso: 11, shDrop: 1.6, shX: -0.2, neck: 1.5, neckR: 1.1, upper: 5.6, fore: 5.2,
    r: { thigh: [1.8, 1.35], shin: [1.35, 1.1], upper: [1.25, 1.05], fore: [1.1, 0.95], hand: 1.0 }, prof: [[-2.5, 1.9], [-1.9, 1.4], [-2.3, 2.1], [-1.8, 1.4]] },
  broad: { thigh: 6.6, shin: 6.4, ankle: 1.6, torso: 11.2, shDrop: 1.4, shX: 0, neck: 0.8, neckR: 1.7, upper: 5.4, fore: 5.0,
    r: { thigh: [2.5, 2.0], shin: [2.0, 1.7], upper: [2.0, 1.7], fore: [1.8, 1.6], hand: 1.45 }, prof: [[-3.4, 3.0], [-3.0, 3.4], [-3.6, 3.6], [-3.0, 2.4]] },
  stocky: { thigh: 7.0, shin: 6.8, ankle: 1.5, torso: 10.2, shDrop: 1.4, shX: 0, neck: 1.0, neckR: 1.3, upper: 4.9, fore: 4.6,
    r: { thigh: [2.1, 1.6], shin: [1.6, 1.35], upper: [1.5, 1.3], fore: [1.3, 1.15], hand: 1.1 }, prof: [[-2.8, 2.4], [-2.4, 2.6], [-2.6, 2.6], [-2.1, 1.8]] },
  elder: { thigh: 7.0, shin: 6.8, ankle: 1.4, torso: 9.6, shDrop: 1.1, shX: 0.4, neck: 1.0, neckR: 1.0, upper: 4.8, fore: 4.5,
    r: { thigh: [1.7, 1.3], shin: [1.3, 1.05], upper: [1.15, 0.95], fore: [1.0, 0.9], hand: 0.95 }, prof: [[-2.5, 1.9], [-2.0, 1.5], [-2.8, 1.8], [-2.4, 1.2]] },
  child: { thigh: 4.6, shin: 4.4, ankle: 1.2, torso: 7.0, shDrop: 1.1, shX: 0, neck: 0.8, neckR: 1.0, upper: 3.5, fore: 3.2,
    r: { thigh: [1.5, 1.2], shin: [1.2, 1.0], upper: [1.05, 0.9], fore: [0.95, 0.85], hand: 0.9 }, prof: [[-2.1, 1.9], [-1.8, 1.8], [-1.9, 1.9], [-1.5, 1.3]] },
  fae: { thigh: 4.0, shin: 3.9, ankle: 1.1, torso: 6.2, shDrop: 1.0, shX: 0, neck: 0.9, neckR: 0.8, upper: 3.2, fore: 3.0,
    r: { thigh: [1.2, 0.95], shin: [0.95, 0.8], upper: [0.9, 0.8], fore: [0.8, 0.7], hand: 0.8 }, prof: [[-1.8, 1.5], [-1.4, 1.2], [-1.6, 1.6], [-1.3, 1.1]] },
};

// ------------------------------------------------------------------ cloth & hair chains
// anchor(S) gives the attach point from the skeleton; rest = hanging direction (radians, model space, 0 = +x).
const neckBack = (S) => add(add(S.neck, mul(S.fwd, -1.8)), mul(S.up, 0.4));
const headBack = (S) => add(S.headBase, [-3.2, -5.6]);
const waistBack = (S, D) => add(add(S.hip, mul(S.fwd, D.body.prof[1][0] + 0.2)), mul(S.up, 1.6));
const shoulderBack = (S) => add(add(S.sh, mul(S.fwd, -1.8)), mul(S.up, 0.8));

export const CHAIN = {
  scarfTail: (color, stripe) => ({ id: "scarfTail", layer: "back", color, n: 7, seg: 1.7, r0: 1.5, r1: 1.05, anchor: neckBack, rest: 1.95, stiff: 0.05, drag: 2.4, grav: 280, stripe: [0.35, 0.07], stripeColor: stripe, fringe: true }),
  hairLock: (bead) => ({ id: "hairLock", layer: "back", color: "hair", n: 5, seg: 1.5, r0: 0.95, r1: 0.7, anchor: (S) => add(S.headBase, [-2.6, -2.4]), rest: 1.75, stiff: 0.18, drag: 3, grav: 300, tip: 0.18, tipColor: bead }),
  ponytail: () => ({ id: "ponytail", layer: "back", color: "hair", n: 6, seg: 1.6, r0: 1.4, r1: 0.8, anchor: (S) => add(S.headBase, [-3.4, -6.2]), rest: 2.2, stiff: 0.2, drag: 3, grav: 300 }),
  braid: (tie) => ({ id: "braid", layer: "back", color: "hair", n: 7, seg: 1.5, r0: 1.1, r1: 0.8, anchor: (S) => add(S.headBase, [-3.2, -3]), rest: 1.7, stiff: 0.25, drag: 3, grav: 320, tip: 0.12, tipColor: tie }),
  coatTail: (color, len = 3) => ({ id: "coatTail", layer: "back", color, n: len + 1, seg: 2, r0: 1.5, r1: 1.9, anchor: waistBack, rest: 1.82, stiff: 0.35, drag: 4, grav: 400, bias: -0.1 }),
  cape: (color, len = 7, lining) => ({ id: "cape", layer: "back", color, n: len, seg: 2.2, r0: 2.2, r1: 3.2, anchor: shoulderBack, rest: 1.85, stiff: 0.08, drag: 2.6, grav: 300, tip: 0.1, tipColor: lining || color }),
  tail: (color, tip) => ({ id: "tail", layer: "back", color, n: 6, seg: 1.9, r0: 1.3, r1: 2.2, anchor: (S, D) => add(add(S.hip, mul(S.fwd, D.body.prof[0][0] - 0.2)), mul(S.up, 1)), rest: 2.6, stiff: 0.32, drag: 3, grav: 120, tip: 0.25, tipColor: tip, wag: 0.5 }),
  apronTie: (color) => ({ id: "apronTie", layer: "back", color, n: 4, seg: 1.4, r0: 0.6, r1: 0.5, anchor: waistBack, rest: 1.9, stiff: 0.1, drag: 3, grav: 300 }),
  sash: (color) => ({ id: "sash", layer: "mid", color, n: 4, seg: 1.6, r0: 0.9, r1: 0.7, anchor: (S, D) => add(add(S.hip, mul(S.fwd, D.body.prof[1][1] - 0.4)), mul(S.up, 1.4)), rest: 1.6, stiff: 0.2, drag: 3, grav: 320 }),
};

// ------------------------------------------------------------------ the player: 이름 없는 순례자 (the nameless courier)
// Concept: someone who woke up carrying a forty-year-old letter. The identity piece is the letter tube slung across
// the back — brass-capped, worn leather — and a long teal scarf whose tail always trails the motion. A rust
// traveller's jacket left open over a linen shirt, rolled sleeves into wrist wraps, a belt pouch on the left hip,
// tall boots with leather knee guards. Hair: wind-tossed auburn with one braided lock tied off with a brass bead.
export const PLAYER_BASE = {
  id: "player", name: "순례자",
  body: BODIES.wanderer, head: "human", skin: "#c48c6a", eyes: "#1c1826",
  hair: { style: "wander", color: "#4a2620", accent: "#c8a050" },
  outfit: { top: "#8c4a32", shirt: "#a8987a", sleeveLen: 0.5, cuff: "#a8987a", wraps: "#b29e7c", pants: "#3a3a4a", boots: "#4c3224", bootTop: 0.42, belt: "#2e1e16", buckle: "#c8a050", open: 0.55 },
  gear: [
    { kind: "tube", at: "back", color: "#4e3020", cap: "#a88040" },
    { kind: "scarf", at: "neck", color: "#2e6862", stripe: "#c8b48c" },
    { kind: "strap", at: "torso", side: "L", color: "#3e2a1c" },
    { kind: "pouch", at: "belt", side: "L", color: "#5e3e26" },
  ],
  chains: [CHAIN.scarfTail("#2e6862", "#c8b48c"), CHAIN.hairLock("#c8a050"), CHAIN.coatTail("#8c4a32", 2)],
  gait: { stride: 1, lift: 2.6, arm: 0.48, lean: 0.07, bob: 1.0 },
};

/** the player's look with equipment applied: gear changes silhouette and materials, not just icons */
export function playerDesign(eq = {}) {
  const D = structuredClone({ ...PLAYER_BASE, chains: undefined, gear: undefined });
  D.chains = [...PLAYER_BASE.chains]; D.gear = PLAYER_BASE.gear.map((g) => ({ ...g })); D.body = PLAYER_BASE.body;
  if (eq.body === "leathervest") { D.outfit.top = "#5e4030"; D.outfit.chestBand = "#4a3020"; D.outfit.open = 0.5; D.outfit.sleeve = "#cdbd9c"; D.outfit.sleeveLen = 0.62; }
  if (eq.cape === "glidecloak") { D.chains = D.chains.filter((c) => c.id !== "coatTail"); D.chains.push(CHAIN.cape("#4e6e8c", 8, "#d8e4ec")); D.gear.push({ kind: "mantle", at: "torso", color: "#4e6e8c" }); }
  if (eq.weapon === "sword" || eq.weapon === "ironsword") D.gear.push({ kind: "sheath", at: "belt", color: "#3a2a20", guard: eq.weapon === "ironsword" ? "#b8bcc8" : "#c8a050" });
  if (eq.charm === "mosscharm") D.gear.push({ kind: "amulet", at: "neck", color: "#8ad070" });
  if (eq.head === "hood") D.hat = { kind: "hood", color: "#2e6862" };
  D.weapon = eq.weapon || null;
  return D;
}
