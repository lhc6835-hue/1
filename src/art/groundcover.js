// Ground cover: the plants and litter on the forest floor. Every sprite has 3 sway frames (0 left, 1 rest, 2 right)
// so it can lean with the wind and bend away from whoever walks through it; litter has 1 frame and never moves.
// Lit from the upper left like everything else: blade tips and the left side of a leaf catch the light.
import { ArtBuffer } from "../engine/art.js";
import { Rng, clamp, mix, shade } from "../core/util.js";

const frames3 = (w, h, draw) => [0, 1, 2].map((f) => { const b = new ArtBuffer(w, h); draw(b, (f - 1) * 0.5); return b; });

/** a clump of grass: arched blades of mixed length and tone, the occasional seed head */
export function grassClump(seed, pal, tall = 9, lush = 0.5) {
  const rng = new Rng(seed), W = 16, H = tall + 3, ax = 8, ay = H - 1;
  const n = Math.round(6 + lush * 10);
  const blades = Array.from({ length: n }, () => {
    const h = tall * rng.range(0.35, 1), lean = rng.range(-0.5, 0.5) + (rng.chance(0.5) ? 0.25 : -0.25);
    return { x: ax + rng.range(-5, 5) * (0.5 + lush * 0.5), h, lean, tone: rng.int(1, 4), seedHead: h > tall * 0.8 && rng.chance(0.18) };
  }).sort((a, b) => a.tone - b.tone);
  return { ax, ay, frames: frames3(W, H, (b, wind) => {
    for (const bl of blades) {
      let x = bl.x, y = ay;
      for (let k = 0; k < bl.h; k++) {
        const t = k / bl.h;
        x += (bl.lean + wind) * t * 1.1;                              // arching: the lean grows toward the tip
        y -= 1 - t * t * 0.35;
        const c = t > 0.75 ? pal.grass[clamp(bl.tone + 1, 0, 4)] : t < 0.25 ? shade(pal.grass[bl.tone], 0.72) : pal.grass[bl.tone];
        b.px(x, y, c);
      }
      if (bl.seedHead) { b.px(x, y - 1, "#c8b880"); b.px(x + Math.sign(bl.lean + wind), y, "#a89866"); }
    }
  }) };
}

/** a fern: fronds arch up and out, alternate pinnae shorten toward the tip, tips curl down */
export function fernPlant(seed, pal, size = 1) {
  const rng = new Rng(seed), W = Math.round(34 * size), H = Math.round(20 * size), ax = W >> 1, ay = H - 1;
  const nf = rng.int(5, 8);
  const fr = Array.from({ length: nf }, (_, i) => ({
    a: -Math.PI / 2 + ((i + 0.5) / nf - 0.5) * 2.6 + rng.range(-0.15, 0.15), L: rng.range(9, 15) * size, dark: rng.chance(0.35),
  })).sort((p, q) => Number(q.dark) - Number(p.dark));
  const R = pal.leaf;
  return { ax, ay, frames: frames3(W, H, (b, wind) => {
    for (const f of fr) {
      let x = ax, y = ay, a = f.a;
      const side = Math.sign(Math.cos(a)) || 1;
      for (let i = 0; i < f.L; i++) {
        const t = i / f.L;
        a += side * 0.07 * t + wind * 0.03 * t;                     // the frond bows over under its own weight
        x += Math.cos(a); y += Math.sin(a) + t * 0.25;
        const lit = Math.cos(a) < 0 ? 1 : 0;                         // halves facing the sun are lighter
        b.px(x, y, R[f.dark ? 1 : 2]);
        if (i > 1 && i % 2 === (f.dark ? 0 : 1)) {
          const pl = Math.max(1, Math.round((1 - t) * 3.2 * size));
          for (let k = 1; k <= pl; k++) {
            b.px(x + Math.cos(a - 1.4) * k, y + Math.sin(a - 1.4) * k + k * 0.3, R[(f.dark ? 1 : 3) + lit]);
            b.px(x + Math.cos(a + 1.4) * k, y + Math.sin(a + 1.4) * k + k * 0.3, R[f.dark ? 1 : 2]);
          }
        }
      }
    }
  }) };
}

/** wildflowers, each species with its own shape and leaves */
export const FLOWER_KINDS = ["star", "bell", "cup", "spike", "puff"];
export function flowerPlant(seed, pal, kind) {
  const rng = new Rng(seed), W = 14, H = 16, ax = 7, ay = 15;
  const G = pal.grass;
  const col = {
    star: ["#e8e4d6", "#b8b4a4", "#d8b850"], bell: ["#8c9ccc", "#5a6898", "#c8d0ec"], cup: ["#e0c458", "#a88a30", "#f4e6a0"],
    spike: ["#c88aa4", "#94586e", "#e8bccc"], puff: ["#e8e2d8", "#b8aea0", "#f8f4ee"],
  }[kind];
  const n = kind === "spike" ? rng.int(1, 2) : rng.int(2, 4);
  const stems = Array.from({ length: n }, () => ({ x: ax + rng.range(-4, 4), h: rng.range(5, kind === "spike" ? 12 : 9), lean: rng.range(-0.3, 0.3) }));
  return { ax, ay, frames: frames3(W, H, (b, wind) => {
    // basal leaves
    for (let i = 0; i < 4; i++) { const dx = (i % 2 ? 1 : -1) * (1 + (i >> 1) * 2); b.px(ax + dx, ay, G[2]); b.px(ax + dx * 1.4, ay - 1, G[i % 2 ? 3 : 2]); }
    for (const s of stems) {
      let x = s.x, y = ay;
      for (let k = 0; k < s.h; k++) { x += (s.lean + wind) * (k / s.h) * 0.6; y -= 1; b.px(x, y, G[k > s.h * 0.6 ? 2 : 1]); if (k === Math.round(s.h * 0.4)) b.px(x + 1, y, G[3]); }
      const X = Math.round(x), Y = Math.round(y);
      if (kind === "star") { b.px(X, Y - 1, col[0]); b.px(X - 1, Y, col[0]); b.px(X + 1, Y, col[1]); b.px(X, Y + 1, col[1]); b.px(X, Y, col[2]); }
      else if (kind === "bell") { b.px(X + 1, Y, G[2]); b.px(X + 1, Y + 1, col[0]); b.px(X + 2, Y + 1, col[1]); b.px(X + 1, Y + 2, col[1]); b.px(X - 1, Y + 2, col[0]); b.px(X - 1, Y + 3, col[1]); }
      else if (kind === "cup") { b.px(X - 1, Y - 1, col[0]); b.px(X + 1, Y - 1, col[1]); b.px(X, Y, col[0]); b.px(X - 1, Y, col[2]); b.px(X + 1, Y, col[1]); }
      else if (kind === "spike") { for (let k = 0; k < 5; k++) { b.px(X + (k % 2 ? 1 : -1) * (k < 3 ? 1 : 0), Y - k, col[k % 2]); b.px(X, Y - k, col[k === 4 ? 2 : 0]); } }
      else { b.px(X, Y - 1, col[2]); b.px(X - 1, Y, col[0]); b.px(X, Y, col[0]); b.px(X + 1, Y, col[1]); b.px(X, Y + 1, col[1]); }
    }
  }) };
}

/** mushrooms: a family of caps of different ages, gills shaded under the rim */
export function mushroomCluster(seed, kind = "brown") {
  const rng = new Rng(seed), W = 16, H = 11, ay = 10;
  const cap = { brown: ["#3e2a1e", "#6e4a30", "#9a7050", "#c09a72"], red: ["#5a1c18", "#8e2e26", "#b84a3a", "#d88a70"], pale: ["#7a7060", "#a8a08a", "#ccc4ac", "#e8e2d0"] }[kind];
  const b = new ArtBuffer(W, H);
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const x = 3 + i * 3 + rng.int(-1, 1), hh = rng.int(1, 5), r = hh > 3 ? 2 : 1;
    for (let y = 0; y < hh; y++) b.px(x, ay - y, y === 0 ? "#8a8070" : "#d6ccb4");
    const top = ay - hh;
    for (let dx = -r; dx <= r; dx++) { b.px(x + dx, top, dx === -r ? cap[2] : dx === r ? cap[0] : cap[1]); }
    for (let dx = -r + 1; dx <= r - 1; dx++) b.px(x + dx, top - 1, dx < 0 ? cap[3] : cap[2]);
    if (r === 1) b.px(x, top - 1, cap[3]);
    b.px(x, top + 1, "#3a3028");                                      // gill shadow
  }
  return { ax: 8, ay, frames: [b] };
}

/** forest litter: fallen leaves, a twig, a pebble or two — flat on the ground, one frame */
export function litter(seed, pal) {
  const rng = new Rng(seed), W = 18, H = 4, ay = 3, b = new ArtBuffer(W, H);
  const leafC = [pal.leaf[1], pal.leaf[2], "#6a5030", "#8a6a3a", "#a07a40", "#5a3e26"];
  for (let i = 0; i < rng.int(2, 5); i++) { const x = rng.int(1, W - 3), c = rng.pick(leafC); b.px(x, ay, c); b.px(x + 1, ay, shade(c, 0.8)); if (rng.chance(0.5)) b.px(x + (rng.chance(0.5) ? 1 : 0), ay - 1, mix(c, "#e0d0a0", 0.25)); }
  if (rng.chance(0.45)) { const x = rng.int(1, 8), L = rng.int(4, 9); for (let k = 0; k < L; k++) b.px(x + k, ay - (k > L / 2 && rng.chance(0.3) ? 1 : 0), k === 0 ? "#3a2818" : "#5e4630"); }
  if (rng.chance(0.4)) { const x = rng.int(2, W - 3); b.px(x, ay, "#6a645c"); b.px(x + 1, ay, "#4a4640"); b.px(x, ay - 1, "#8a847a"); }
  return { ax: 9, ay, frames: [b] };
}

/** an understory shrub: woody stems fanning from one base, leaves as short drooping strokes along them, lit from
 *  the upper left, darker and sparser inside — never a round blob */
export function shrub(seed, pal, w = 20, berries = false) {
  const rng = new Rng(seed), H = Math.round(w * 0.85) + 6, W = w + 12, ax = W >> 1, ay = H - 1;
  const b = new ArtBuffer(W, H), R = rng.chance(0.5) ? pal.leaf : pal.leaf2;
  const stems = rng.int(4, 7), tips = [];
  for (let s = 0; s < stems; s++) {
    let a = -Math.PI / 2 + (s / (stems - 1) - 0.5) * 1.9 + rng.range(-0.2, 0.2), x = ax + rng.range(-2, 2), y = ay;
    const L = rng.range(0.55, 1) * H * 0.85;
    for (let i = 0; i < L; i++) {
      a += rng.range(-0.12, 0.12) + Math.cos(a) * 0.012;
      x += Math.cos(a); y += Math.sin(a);
      if (i < L * 0.6) b.px(x, y, pal.bark[i < L * 0.3 ? 1 : 2]);
      if (i > L * 0.3 && i % 2 === 0) tips.push([x, y, i / L]);
    }
  }
  // leaves: back (shadowed) pass, then front pass that respects the light
  for (const pass of [0, 1]) for (const [tx, ty, t] of tips) {
    const k = pass ? 5 + Math.round(t * 2) : 4;
    for (let j = 0; j < k; j++) {
      const ox = tx + rng.range(-4, 4), oy = ty + rng.range(-3, 2), L = rng.int(2, 4), lean = rng.range(-0.6, 0.6);
      const facing = (ox - ax) / w * -0.6 + (ay - oy) / H * 0.6;          // upper-left of the shrub is lit
      const tone = pass ? clamp(Math.round(2 + facing * 3 + rng.range(-0.6, 0.6)), 1, 5) : 1;
      for (let i = 0; i < L; i++) b.px(ox + lean * i, oy + i * 0.7, R[clamp(tone - (i === L - 1 ? 1 : 0), 0, 5)]);
    }
  }
  if (berries) for (let i = 0; i < 10; i++) { const [tx, ty] = rng.pick(tips); if (b.get(tx, ty + 1) >>> 24) { b.px(tx, ty + 1, "#8a2a3a"); b.px(tx, ty, "#c4506a"); } }
  return { buf: b, ax, ay };
}
