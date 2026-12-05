// Trees v2: grown as a real structure, then foliated along it.
//   1. skeleton: trunk -> limbs -> branches -> twigs, each a tapered segment with its own angle, gnarl and fate
//      (leafy, dead, broken). Heavy horizontal limbs droop, young shoots turn toward the light.
//   2. foliage: every leafy twig end carries a spray of individual leaf marks (2-4px strokes that droop away from
//      the twig), not a disc. Sprays differ in size and density, so the crown has holes the sky shows through.
//   3. light: leaves are first drawn into an occupancy mask, then each leaf pixel is shaded by how much canopy
//      sits between it and the sun (self-shadow), by which side of its spray faces the light, and by a per-leaf tone.
//      Edges that face the sun get a warm rim. The result reads as clumps with depth, not as stacked balls.
//   4. layers: back foliage / wood / front foliage are separate buffers so the crown can sway over a still trunk.
// Light comes from the upper left (matches characters and terrain).

import { ArtBuffer } from "../engine/art.js";
import { Rng, noise2, noise1, clamp, mix, shade, hex, R, G, B } from "../core/util.js";

const LX = -0.55, LY = -0.83;            // direction TO the sun
const OCC_STEPS = 9;

// ------------------------------------------------------------------ ramps
/** 8-step foliage ramp from deep teal shadow to warm sunlit yellow-green, derived from the season's leaf ramp */
export function leafRamp(base, warm = "#d8c878", cool = "#0a1a1e") {
  const b = base;
  return [mix(b[0], cool, 0.35), b[0], b[1], b[2], b[3], b[4], b[5], mix(b[5], warm, 0.45)].map((c) => hex(c));
}
const BARK = (pal) => [mix(pal.bark[0], "#0c0c18", 0.3), pal.bark[0], pal.bark[1], pal.bark[2], pal.bark[3], pal.bark[4], mix(pal.bark[5], "#d8b080", 0.25)].map((c) => hex(c));

// ------------------------------------------------------------------ species
// shape rules; lengths are fractions of the tree height
const TYPES = {
  ancient:  { trunkW: 0.13, crownBase: 0.42, limbs: [5, 7], limbLen: [0.26, 0.42], limbUp: [0.15, 0.75], depth: 4, kidLen: [0.55, 0.75], spread: 0.75, gnarl: 0.22, droop: 0.25, spray: [9, 15], dens: 1.0, dead: 0.12, broken: 0.08, roots: [5, 7], rootLen: [0.12, 0.26], moss: 0.65, vines: 6 },
  spread:   { trunkW: 0.085, crownBase: 0.36, limbs: [4, 5], limbLen: [0.3, 0.46], limbUp: [0.05, 0.55], depth: 3, kidLen: [0.5, 0.72], spread: 0.8, gnarl: 0.16, droop: 0.3, spray: [8, 13], dens: 0.95, dead: 0.08, broken: 0.04, roots: [2, 4], rootLen: [0.06, 0.12], moss: 0.35, vines: 0 },
  slender:  { trunkW: 0.03, crownBase: 0.5, limbs: [6, 9], limbLen: [0.08, 0.17], limbUp: [0.6, 1.1], depth: 2, kidLen: [0.55, 0.8], spread: 0.6, gnarl: 0.1, droop: 0.05, spray: [4, 7], dens: 0.8, dead: 0.15, broken: 0.05, roots: [0, 1], rootLen: [0.03, 0.05], moss: 0.1, vines: 0, pale: true },
  rooted:   { trunkW: 0.1, crownBase: 0.45, limbs: [3, 5], limbLen: [0.26, 0.38], limbUp: [0.2, 0.7], depth: 3, kidLen: [0.5, 0.72], spread: 0.7, gnarl: 0.2, droop: 0.2, spray: [7, 12], dens: 0.9, dead: 0.1, broken: 0.05, roots: [4, 6], rootLen: [0.18, 0.32], archRoots: true, moss: 0.5, vines: 2 },
  broken:   { trunkW: 0.1, crownBase: 0.35, limbs: [2, 3], limbLen: [0.18, 0.3], limbUp: [0.1, 0.6], depth: 2, kidLen: [0.45, 0.65], spread: 0.7, gnarl: 0.25, droop: 0.2, spray: [5, 9], dens: 0.6, dead: 0.35, broken: 0.25, roots: [3, 4], rootLen: [0.08, 0.14], moss: 0.7, vines: 1, snapped: 0.62 },
  vined:    { trunkW: 0.08, crownBase: 0.4, limbs: [3, 5], limbLen: [0.24, 0.38], limbUp: [0.1, 0.6], depth: 3, kidLen: [0.5, 0.7], spread: 0.75, gnarl: 0.18, droop: 0.35, spray: [7, 11], dens: 0.85, dead: 0.06, broken: 0.03, roots: [2, 3], rootLen: [0.06, 0.1], moss: 0.6, vines: 12 },
  blossom:  { trunkW: 0.07, crownBase: 0.4, limbs: [3, 5], limbLen: [0.22, 0.34], limbUp: [0.3, 0.9], depth: 3, kidLen: [0.5, 0.72], spread: 0.85, gnarl: 0.2, droop: 0.15, spray: [6, 10], dens: 0.85, dead: 0.04, broken: 0.02, roots: [1, 3], rootLen: [0.05, 0.08], moss: 0.2, vines: 0, blossom: ["#e8c0c8", "#f4dde0", "#c890a0"] },
  sunleaf:  { trunkW: 0.05, crownBase: 0.48, limbs: [4, 6], limbLen: [0.16, 0.28], limbUp: [0.4, 1.0], depth: 3, kidLen: [0.55, 0.75], spread: 0.7, gnarl: 0.12, droop: 0.1, spray: [6, 10], dens: 0.85, dead: 0.04, broken: 0.02, roots: [1, 2], rootLen: [0.04, 0.07], moss: 0.15, vines: 0, pale: true, leafTint: ["#8aa060", "#d8c060"] },
};

// ------------------------------------------------------------------ grow
/**
 * growTree2({ type, h, seed, pal, haze?, hazeK?, scale? })
 * -> { w, h, ax, ay, back, wood, front (ArtBuffers), mask (Uint8Array leaf occupancy), info }
 */
export function growTree2(spec) {
  const { type = "spread", seed = 1, pal } = spec;
  if (type === "conifer") return growConifer(spec);
  const R = TYPES[type] || TYPES.spread, rng = new Rng(seed * 7 + 3);
  const H = spec.h ?? 140;
  const pad = 30, Wd = Math.ceil(H * (R.spread * 1.4 + 0.3)) + pad * 2, Hd = Math.ceil(H * 1.45) + pad;
  const SC = clamp(H / 150, 0.6, 1.8);   // spray size follows tree size
  const ax = Math.floor(Wd / 2) + Math.round(rng.range(-0.06, 0.06) * H), ay = Hd - 6;
  const segs = [], sprays = [], vinesAt = [];
  const tw = Math.max(2.2, H * R.trunkW);

  // trunk: a gentle S-curve that leans, thinning upward; may be snapped
  const lean = rng.range(-0.18, 0.18), top = H * (R.snapped ?? 1);
  let x = ax, y = ay, ang = -Math.PI / 2 + lean * 0.4;
  const trunk = [[x, y]];
  const nT = 8;
  for (let i = 1; i <= nT; i++) {
    const t = i / nT;
    ang += Math.sin(t * 5 + seed) * R.gnarl * 0.35 - (ang + Math.PI / 2) * 0.25;
    const L = top / nT;
    const nx = x + Math.cos(ang) * L, ny = y + Math.sin(ang) * L;
    segs.push({ x0: x, y0: y, x1: nx, y1: ny, w0: tw * (1 - (i - 1) / nT * 0.55), w1: tw * (1 - i / nT * 0.55), lv: 0, trunk: true });
    x = nx; y = ny; trunk.push([x, y]);
  }
  if (R.snapped) segs.push({ x0: x, y0: y, x1: x + rng.range(-2, 2), y1: y - tw * 0.6, w0: tw * 0.45, w1: tw * 0.15, lv: 0, splinter: true });

  // a recursive branch: bends with gravity/light, ends in a spray, a dead twig, or a broken stub
  const branch = (x0, y0, a, len, w, lv) => {
    const n = 3;
    let bx = x0, by = y0, ba = a;
    for (let i = 0; i < n; i++) {
      // horizontal heavy limbs droop; thin ones turn up toward the light
      const horiz = Math.cos(ba) ** 2;
      ba += (rng.range(-1, 1) * R.gnarl) + horiz * R.droop * (w / tw) * 0.35 - horiz * (1 - w / tw) * 0.12 * Math.sign(Math.cos(ba)) * Math.sign(Math.sin(ba) + 0.001) * 0;
      ba += (-Math.PI / 2 - ba) * (lv >= 2 ? 0.08 : 0.02);
      const L = len / n, ex = bx + Math.cos(ba) * L, ey = by + Math.sin(ba) * L;
      segs.push({ x0: bx, y0: by, x1: ex, y1: ey, w0: w * (1 - (i / n) * 0.45), w1: w * (1 - ((i + 1) / n) * 0.45), lv });
      // short lateral twigs with their own small sprays along big limbs
      if (lv >= 1 && rng.chance(0.7)) {
        const sa = ba + rng.pick([-1, 1]) * rng.range(0.6, 1.2), sl = len * rng.range(0.16, 0.3);
        const sx = bx + Math.cos(sa) * sl, sy = by + Math.sin(sa) * sl;
        segs.push({ x0: bx, y0: by, x1: sx, y1: sy, w0: Math.max(1, w * 0.4), w1: 1, lv: lv + 1 });
        sprays.push({ x: sx, y: sy, r: rng.range(R.spray[0], R.spray[1]) * 0.6 * SC, a: sa, lv: lv + 1 });
      }
      bx = ex; by = ey;
    }
    const fate = rng.next();
    if (lv >= 1 && fate < R.broken) { segs.push({ x0: bx, y0: by, x1: bx + Math.cos(ba) * 1.5, y1: by + Math.sin(ba) * 1.5, w0: w * 0.6, w1: w * 0.5, lv, stub: true }); return; }
    if (lv >= 1 && fate < R.broken + R.dead) {
      // a dead twig: grey, forked, no leaves
      for (let k = 0; k < 2; k++) { const da = ba + rng.range(-0.7, 0.7); segs.push({ x0: bx, y0: by, x1: bx + Math.cos(da) * len * 0.35, y1: by + Math.sin(da) * len * 0.35, w0: Math.max(1, w * 0.5), w1: 1, lv: lv + 1, dead: true }); }
      return;
    }
    if (lv >= R.depth || len < 6) { sprays.push({ x: bx, y: by, r: rng.range(R.spray[0], R.spray[1]) * SC * (0.8 + 0.3 * Math.min(1, len / (H * 0.12))), a: ba, lv }); return; }
    const kids = rng.int(2, lv === 0 ? 3 : 3);
    for (let k = 0; k < kids; k++) {
      const da = (k - (kids - 1) / 2) * rng.range(0.45, 0.85) + rng.range(-0.2, 0.2);
      branch(bx, by, ba + da, len * rng.range(R.kidLen[0], R.kidLen[1]), Math.max(1, w * rng.range(0.55, 0.7)), lv + 1);
    }
    if (lv >= 1 && rng.chance(0.75)) sprays.push({ x: bx, y: by, r: rng.range(R.spray[0], R.spray[1]) * 0.9 * SC, a: ba, lv });
    if (lv <= 1 && R.vines && vinesAt.length < R.vines && rng.chance(0.6)) vinesAt.push([bx, by, rng.range(H * 0.08, H * 0.3)]);
  };
  // main limbs leave the trunk from the crown base upward, alternating sides with irregular spacing
  const nL = rng.int(R.limbs[0], R.limbs[1]);
  let side = rng.chance(0.5) ? 1 : -1;
  for (let i = 0; i < nL; i++) {
    const t = R.crownBase + (1 - R.crownBase) * (i / Math.max(1, nL - 1)) * (R.snapped ? 0.75 : 1) + rng.range(-0.04, 0.04);
    const [px, py] = trunk[clamp(Math.round(t * nT), 1, nT)];
    side = rng.chance(0.75) ? -side : side;
    const up = rng.range(R.limbUp[0], R.limbUp[1]) * (1 - t * 0.25);
    const a = -Math.PI / 2 + side * (Math.PI / 2 - up);
    const L = H * rng.range(R.limbLen[0], R.limbLen[1]) * (1 - (t - R.crownBase) * 0.5);
    branch(px, py, a, L, tw * rng.range(0.38, 0.55) * (1 - t * 0.4), 1);
  }
  // the leader continues up out of the crown
  if (!R.snapped) branch(trunk[nT][0], trunk[nT][1], -Math.PI / 2 + rng.range(-0.25, 0.25), H * 0.18, tw * 0.4, 1);
  else for (let k = 0; k < 2; k++) branch(trunk[nT][0], trunk[nT][1] + 4, -Math.PI / 2 + (k ? 0.8 : -0.9), H * 0.1, 1.5, 3);  // new shoots

  // roots: buttresses that spread along the ground, or arches that lift off it
  const nR = rng.int(R.roots[0], R.roots[1]);
  for (let i = 0; i < nR; i++) {
    const s = i % 2 ? 1 : -1, L = H * rng.range(R.rootLen[0], R.rootLen[1]);
    const sx = ax + s * tw * rng.range(0.1, 0.4), sy = ay - tw * rng.range(0.3, 0.8);
    if (R.archRoots && i < 4) {
      const mx = sx + s * L * 0.45, my = ay - tw * rng.range(0.35, 0.7), ex = sx + s * L, ey = ay + 1;
      segs.push({ x0: sx, y0: sy, x1: mx, y1: my, w0: tw * 0.42, w1: tw * 0.22, lv: 0, root: true });
      segs.push({ x0: mx, y0: my, x1: ex, y1: ey, w0: tw * 0.22, w1: 1.5, lv: 0, root: true });
    } else {
      const mx = sx + s * L * 0.4, my = ay - rng.range(0, 2);
      segs.push({ x0: sx, y0: sy, x1: mx, y1: my, w0: tw * 0.5, w1: tw * 0.2, lv: 0, root: true });
      segs.push({ x0: mx, y0: my, x1: sx + s * L, y1: ay + 1, w0: tw * 0.2, w1: 1, lv: 0, root: true });
    }
  }

  // ---------------------------------------------------------------- paint
  const wood = new ArtBuffer(Wd, Hd), back = new ArtBuffer(Wd, Hd), front = new ArtBuffer(Wd, Hd);
  const BK = R.pale ? [hex("#3a3634"), hex("#5c5650"), hex("#8a8278"), hex("#aaa298"), hex("#c8c0b4"), hex("#dcd6cc"), hex("#ece8e0")] : BARK(pal);
  const moss = pal.moss.map((c) => hex(c));
  for (const s of segs) paintSegment(wood, s, BK, moss, R, seed);
  // vines hanging from limbs
  for (const [vx, vy, len] of vinesAt) {
    let x = vx, k = rng.range(0.2, 0.5);
    for (let i = 0; i < len; i++) {
      x += Math.sin(i * 0.15 + vx) * 0.25;
      const c = moss[clamp(3 - (i % 7 === 0 ? 2 : 0) - (i > len * 0.8 ? 1 : 0), 0, 4)];
      wood.px(x, vy + i, c);
      if (i % 5 === 2) wood.px(x + (i % 10 < 5 ? 1 : -1), vy + i, moss[4]);
      if (rng.chance(k * 0.15)) wood.px(x - 1, vy + i, moss[2]);
    }
  }
  const ramp = R.leafTint ? leafRamp(pal.leaf).map((c, i) => hex(mix(c, R.leafTint[i > 4 ? 1 : 0], i > 4 ? 0.45 : 0.2))) : leafRamp(rng.chance(0.5) ? pal.leaf : pal.leaf2);
  const mask = foliate(Wd, Hd, sprays, rng, R, ramp, back, front, pal);
  // a soft contact shadow and moss collar at the trunk base
  return { w: Wd, h: Hd, ax, ay, back, wood, front, mask, info: { type, sprays: sprays.length, trunkW: tw } };
}

function paintSegment(buf, s, BK, moss, R, seed) {
  const dx = s.x1 - s.x0, dy = s.y1 - s.y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;                 // across the limb
  const steps = Math.ceil(len * 2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, cx = s.x0 + dx * t, cy = s.y0 + dy * t, r = (s.w0 + (s.w1 - s.w0) * t) / 2;
    for (let u = -r; u <= r; u += 0.5) {
      const px = cx + nx * u, py = cy + ny * u, q = u / Math.max(0.6, r);
      // cylinder normal across the limb: which side faces the sun
      const facing = (nx * LX + ny * LY) * q;           // + = lit side
      const nz = Math.sqrt(Math.max(0, 1 - q * q));
      let lv = facing * 0.75 + nz * 0.35 - 0.15;
      // bark: grooves run along the limb, plates break across them
      // long ridges and furrows running along the limb (stretched noise), broken now and then by a knot
      const along = (t * len + (s.x0 + s.y0) * 0.37);
      const across = (q * r) * 0.9;
      const groove = noise2(along * 0.07, across + seed * 0.1, seed + 3) * 0.7 + noise2(along * 0.3, across * 1.6, seed + 4) * 0.3;
      if (groove > 0.6) lv -= 0.32 + (groove - 0.6) * 0.8; else if (groove < 0.28) lv += 0.12;
      if (s.root) lv -= 0.1 * (1 - t);
      if (s.dead || s.stub || s.splinter) lv += 0.15;
      let k = clamp(Math.round(3 + lv * 3), 0, BK.length - 1);
      if (Math.abs(q) > 0.9) k = Math.max(0, k - 1);
      let c = BK[k];
      if (s.dead) c = mix(c, "#8a8a84", 0.45);
      // moss grows on the upper, lit side of the old wood and on roots
      if (!s.dead && R.moss && (s.lv <= 1 || s.root) && facing > 0.05) {
        const mz = noise2(px * 0.16, py * 0.09, seed + 9) * 0.75 + rnd(px, py) * 0.25;
        if (mz < R.moss * 0.55 * (0.4 + facing)) c = mix(c, moss[clamp(k - 1, 1, 4)], 0.75);
      }
      if (s.splinter && rnd(px, py) > 0.6) c = BK[5];
      buf.px(px, py, c);
    }
  }
}
const rnd = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

/** leaf sprays -> occupancy -> self-shadowed shading into back/front buffers; returns the occupancy mask */
function foliate(W, H, sprays, rng, R, ramp, back, front, pal) {
  const occ = new Uint8Array(W * H), tone = new Float32Array(W * H), layer = new Uint8Array(W * H), tip = new Uint8Array(W * H);
  const blos = R.blossom ? new Uint8Array(W * H) : null;
  for (const s of sprays) {
    const isFront = rng.chance(0.62) ? 1 : 0;
    const n = Math.round(s.r * s.r * 1.25 * R.dens);
    const shapeSeed = rng.int(0, 1e5);
    // spray hangs from its twig: center shifted outward and a little down
    const cx = s.x + Math.cos(s.a) * s.r * 0.35, cy = s.y + Math.sin(s.a) * s.r * 0.2 + s.r * 0.25;
    for (let i = 0; i < n; i++) {
      const ang = rng.range(0, Math.PI * 2), edge = 0.65 + 0.55 * noise1(ang * 1.7 + shapeSeed, shapeSeed);
      const rr = Math.sqrt(rng.next()) * s.r * edge;
      const lx = cx + Math.cos(ang) * rr * 1.25, ly = cy + Math.sin(ang) * rr * 0.8;
      // each leaf: a short stroke drooping outward from the spray
      const out = Math.atan2(ly - s.y, lx - s.x);
      const la = out * 0.4 + Math.PI / 2 * 0.6 + rng.range(-0.5, 0.5);
      const L = rng.int(2, 4);
      // spray-level lighting: the side of the spray facing the sun is brighter
      const nxs = (lx - cx) / (s.r * 1.25), nys = (ly - cy) / (s.r * 0.8);
      const leafTone = 0.5 + 0.42 * (nxs * LX + nys * LY) + rng.range(-0.13, 0.13);
      for (let k = 0; k < L; k++) {
        const px = Math.round(lx + Math.cos(la) * k), py = Math.round(ly + Math.sin(la) * k);
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const j = py * W + px;
        if (occ[j] && layer[j] === 1 && !isFront) continue;      // back leaves never cover front ones
        occ[j] = 1; tone[j] = leafTone; layer[j] = isFront ? 1 : 2; tip[j] = k === 0 ? 1 : 0;
        if (blos && rng.chance(0.06) && k === 0) blos[j] = 1 + rng.int(0, 2);
      }
    }
  }
  // self-shadow: how much foliage lies toward the sun from each leaf pixel
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = y * W + x;
    if (!occ[j]) continue;
    let o = 0;
    for (let s = 2; s <= OCC_STEPS * 2; s += 2) {
      const sx = Math.round(x + LX * s), sy = Math.round(y + LY * s);
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) break;
      if (occ[sy * W + sx]) o += 1 / (1 + s * 0.12);
    }
    // rim: open air right next to the pixel on the sun side
    const rx = Math.round(x + LX * 1.4), ry = Math.round(y + LY * 1.4);
    const rim = rx >= 0 && ry >= 0 && rx < W && ry < H && !occ[ry * W + rx];
    let v = tone[j] + 0.08 - o * 0.1 + (rim ? 0.28 : 0) + (tip[j] ? 0.05 : 0);
    if (layer[j] === 2) v -= 0.22;                                 // back sprays sit deeper in shadow
    const k = clamp(Math.round(v * 7), 0, 7);
    let c = ramp[k];
    if (blos && blos[j] && v > 0.25) c = hex(R.blossom[blos[j] - 1]);
    if (pal.snow && rim && v > 0.4) c = hex("#e8eef4");
    (layer[j] === 1 ? front : back).d[j] = c;
  }
  return occ;
}

// ------------------------------------------------------------------ conifer
// a straight leader with whorls of branches; each whorl is a set of sagging needle sprays of uneven length,
// lower whorls longer and partly dead, gaps between tiers show the trunk.
function growConifer(spec) {
  const { seed = 1, pal } = spec, rng = new Rng(seed * 13 + 5);
  const H = spec.h ?? 150, Wd = Math.ceil(H * 0.62) + 30, Hd = Math.ceil(H + 20);
  const ax = Math.floor(Wd / 2), ay = Hd - 5, tw = Math.max(2, H * 0.035);
  const wood = new ArtBuffer(Wd, Hd), back = new ArtBuffer(Wd, Hd), front = new ArtBuffer(Wd, Hd);
  const BK = BARK(pal), moss = pal.moss.map((c) => hex(c));
  const lean = rng.range(-0.04, 0.04);
  paintSegment(wood, { x0: ax, y0: ay, x1: ax + lean * H, y1: ay - H, w0: tw, w1: 1, lv: 0, trunk: true }, BK, moss, { moss: 0.2 }, seed);
  const R = { blossom: null, dens: 1 };
  const sprays = [];
  const bare = H * rng.range(0.12, 0.22);
  let y = ay - bare, tier = 0;
  while (y > ay - H + 6) {
    const t = (ay - y) / H;                                  // 0 bottom .. 1 top
    const reach = (1 - t) * H * 0.3 + 4;
    const n = rng.int(2, 4);
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? 1 : -1, L = reach * rng.range(0.6, 1.05);
      const bx = ax + lean * (ay - y), a = (s > 0 ? 0 : Math.PI) + s * rng.range(0.3, 0.62);   // sagging
      const ex = bx + Math.cos(a) * L, ey = y + Math.sin(a) * L + L * 0.15;
      const dead = t < 0.2 && rng.chance(0.25);
      paintSegment(wood, { x0: bx, y0: y, x1: ex, y1: ey, w0: 1.2, w1: 0.8, lv: 2, dead }, BK.map((c) => shade(c, 0.7)), moss, { moss: 0 }, seed + tier);
      if (dead) continue;
      // needles hang along the branch, thickest near the tip
      for (let j = 0.35; j <= 1; j += 0.22) sprays.push({ x: bx + (ex - bx) * j, y: y + (ey - y) * j + 2.5, r: 2.4 + j * (2.8 + (1 - t) * 3), a: a, lv: 2 });
    }
    tier++;
    y -= rng.range(7, 12) * (1 - t * 0.45);
  }
  sprays.push({ x: ax + lean * H, y: ay - H + 3, r: 3, a: -Math.PI / 2, lv: 2 });
  const ramp = leafRamp(pal.leaf.map((c) => mix(c, "#103a3a", 0.25)));
  const mask = foliate(Wd, Hd, sprays.map((s) => ({ ...s })), rng, { dens: 1.15, spray: [3, 5] }, ramp, back, front, pal);
  return { w: Wd, h: Hd, ax, ay, back, wood, front, mask, info: { type: "conifer", sprays: sprays.length, trunkW: tw } };
}

/** flatten the three layers into one buffer (for baked, distant use) */
export function flattenTree(t) {
  const b = new ArtBuffer(t.w, t.h);
  b.stamp(t.back, 0, 0); b.stamp(t.wood, 0, 0); b.stamp(t.front, 0, 0);
  return b;
}

/**
 * A bough for the foreground: a branch that enters from outside the frame (top edge or side) and hangs leaf sprays.
 * Returned as one buffer, already darkened into near-silhouette with a faint lit rim (the closest layer is the
 * darkest and least detailed: it frames the view, it doesn't compete with it).
 */
export function growBough(seed, len, pal, from = "top") {
  const rng = new Rng(seed * 11 + 1);
  const Wd = Math.ceil(len * 1.3) + 40, Hd = Math.ceil(len * 0.9) + 40;
  const wood = new ArtBuffer(Wd, Hd), back = new ArtBuffer(Wd, Hd), front = new ArtBuffer(Wd, Hd);
  const BK = BARK(pal), moss = pal.moss.map((c) => hex(c));
  const sprays = [];
  const grow = (x, y, a, L, w, lv) => {
    let bx = x, by = y, ba = a;
    for (let i = 0; i < 3; i++) {
      ba += rng.range(-0.2, 0.2) + (Math.PI / 2 - ba) * 0.12;   // boughs sag toward the ground
      const ex = bx + Math.cos(ba) * L / 3, ey = by + Math.sin(ba) * L / 3;
      paintSegment(wood, { x0: bx, y0: by, x1: ex, y1: ey, w0: w, w1: Math.max(1, w * 0.75), lv }, BK, moss, { moss: 0.3 }, seed);
      if (lv < 3 && rng.chance(0.8)) grow(ex, ey, ba + rng.pick([-1, 1]) * rng.range(0.4, 1.0), L * rng.range(0.4, 0.6), Math.max(1, w * 0.6), lv + 1);
      sprays.push({ x: ex, y: ey, r: rng.range(6, 11) * (1 - lv * 0.1), a: ba, lv });
      sprays.push({ x: (bx + ex) / 2, y: (by + ey) / 2 + 3, r: rng.range(4, 8), a: ba + 1, lv });
      bx = ex; by = ey;
    }
    sprays.push({ x: bx, y: by, r: rng.range(7, 12), a: ba, lv });
  };
  const x0 = from === "top" ? Wd * 0.15 : 0, y0 = from === "top" ? 0 : Hd * 0.2;
  grow(x0, y0, from === "top" ? rng.range(0.3, 0.7) : rng.range(-0.1, 0.35), len, 5, 0);
  const ramp = leafRamp(pal.leaf);
  foliate(Wd, Hd, sprays, rng, { dens: 1.1, spray: [6, 10] }, ramp, back, front, pal);
  const out = new ArtBuffer(Wd, Hd);
  out.stamp(back, 0, 0); out.stamp(wood, 0, 0); out.stamp(front, 0, 0);
  // into silhouette: crush values toward a deep cool green, keep a hint of the lit rim
  const FG = ["#060b0b", "#0c1613", "#15231d", "#22362a"].map(hex);
  out.tint((c) => { const l = (R(c) * 0.3 + G(c) * 0.55 + B(c) * 0.15) / 255; return FG[clamp(Math.floor((l - 0.06) * 13), 0, 3)]; });
  return out;
}
