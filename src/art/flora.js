// Procedural flora. Every plant is grown from a seed with species rules (branch angles, crown shape,
// bark grooves, moss on the lit side), so no two trees repeat and none are symmetric.
// Light comes from the upper left; shadows lean cool, highlights warm.

import { ArtBuffer } from "../engine/art.js";
import { Rng, noise2, fbm, clamp, mix, shade, hex } from "../core/util.js";

const LX = -0.62, LY = -0.78; // light direction (to the light)

/** A lumpy leaf clump with a shaded ramp and leaf texture. depth 0 (front) .. 1 (back, darker) */
function clump(buf, cx, cy, r, ramp, rng, depth = 0, snow = false) {
  const seed = rng.int(0, 1e6), n = ramp.length;
  const rx = r * 1.3, ry = r * 0.78;
  const x0 = Math.floor(cx - rx * 1.4), x1 = Math.ceil(cx + rx * 1.4), y0 = Math.floor(cy - ry * 1.4), y1 = Math.ceil(cy + ry * 1.3);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
    const d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const edge = 0.78 + 0.32 * noise2(Math.cos(ang) * 2.2 + seed, Math.sin(ang) * 2.2, seed) + 0.12 * noise2(x * 0.45, y * 0.45, seed + 3);
    if (d > edge) continue;
    // shading: normal of a sphere, lit from upper left, plus leaf-cluster texture
    const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, d / edge) ** 2));
    let lit = (-dx * LX - dy * LY) * 0.55 + nz * 0.45;
    const tex = noise2(x * 0.55, y * 0.7, seed + 7);
    lit += (tex - 0.5) * 0.55;
    if (dy > 0.35) lit -= 0.25;                     // underside in shadow
    lit -= depth * 0.6;
    let k = clamp(Math.floor((lit * 0.5 + 0.5) * n), 0, n - 1);
    if (d > edge - 0.12 && k > 1 && dy > -0.2) k--;  // rim darkens except on the lit top
    let c = ramp[k];
    if (snow && dy < -0.25 && tex > 0.35) c = tex > 0.6 ? "#eef2f6" : "#c8d2dc";
    buf.px(x, y, c);
  }
  // sparse bright leaf flecks on the lit crown
  const flecks = Math.floor(r * 0.9);
  for (let i = 0; i < flecks; i++) {
    const a = rng.range(-2.6, -0.4), rr = rng.range(0.3, 0.85) * r;
    const fx = Math.round(cx + Math.cos(a) * rr * 1.3), fy = Math.round(cy + Math.sin(a) * rr * 0.78);
    if (buf.get(fx, fy) >>> 24) { buf.px(fx, fy, ramp[n - 1 - (depth > 0.4 ? 2 : 0)]); if (rng.chance(0.4)) buf.px(fx + 1, fy, ramp[n - 2]); }
  }
}

/** bark-shaded tapered limb from (x0,y0) to (x1,y1) */
function limb(buf, x0, y0, x1, y1, w0, w1, bark, seed, moss) {
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(len));
  const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, w = (w0 + (w1 - w0) * t) / 2;
    for (let s = -w; s <= w; s += 0.5) {
      const px = cx + nx * s, py = cy + ny * s, u = s / Math.max(0.5, w);
      // across the limb: lit side (toward upper-left) is brighter; grooves along the limb
      const side = -(nx * LX + ny * LY) * u;
      const groove = noise2(t * len * 0.12 + seed, u * 3.2, seed) ;
      let k = 2 + Math.round(side * 1.6) + (groove > 0.68 ? -1 : groove < 0.2 ? 1 : 0);
      if (Math.abs(u) > 0.85) k -= 1;
      k = clamp(k, 0, bark.length - 1);
      let c = bark[k];
      if (moss && side > 0.15 && noise2(px * 0.25, py * 0.12, seed + 9) > 0.58) c = moss[clamp(k, 0, moss.length - 1)];
      buf.px(px, py, c);
    }
  }
}

/**
 * Grow a tree. spec: { species, h, seed, pal (season palette), scale }
 * Returns { buf, ax, ay } where (ax, ay) is the trunk base in the buffer.
 */
export function growTree(spec) {
  const { species = "oak", seed = 1, pal } = spec;
  const rng = new Rng(seed);
  const h = spec.h ?? rng.range(90, 150);
  const W = Math.ceil(h * (species === "pine" ? 0.7 : 1.5)) + 40, Hh = Math.ceil(h + 40);
  const buf = new ArtBuffer(W, Hh);
  const ax = Math.floor(W / 2), ay = Hh - 4;
  const bark = species === "birch" ? pal.birch : pal.bark;
  const leaf = rng.chance(0.5) ? pal.leaf : pal.leaf2;
  const bare = pal.snow && species !== "pine";
  const crowns = [];

  if (species === "pine") {
    const tw = Math.max(3, h * 0.05);
    limb(buf, ax, ay, ax + rng.range(-2, 2), ay - h, tw, 1, pal.bark, seed, null);
    const ramp = ["#0c1716", "#122220", "#1a2f2a", "#243e34", "#33523f", "#4a6a4c"];
    const tiers = Math.floor(h / 11);
    for (let i = tiers - 1; i >= 0; i--) {
      const t = i / tiers, ty = ay - h * 0.18 - h * 0.82 * t, wd = (1 - t) * h * 0.3 + 5, dh = 5 + (1 - t) * 6;
      const s0 = rng.int(0, 999);
      // a drooping tier: arched top, ragged hanging lower edge
      for (let x = -wd; x <= wd; x++) {
        const u = x / wd, top = ty + Math.abs(u) * dh * 0.9 - (1 - u * u) * 2;
        const bot = ty + dh * (0.6 + Math.abs(u) * 0.7) + noise2(x * 0.5, i, s0) * 4;
        for (let y = Math.floor(top); y <= bot; y++) {
          const v = (y - top) / Math.max(1, bot - top);
          let k = 3 - Math.round(v * 2.6) + (u < -0.2 ? 1 : 0) + (noise2(x * 0.7, y * 0.9, s0) > 0.62 ? 1 : 0) - (i % 2 ? 0 : 0);
          let c = ramp[clamp(k, 0, 5)];
          if (pal.snow && v < 0.25 && noise2(x, y, s0 + 1) > 0.3) c = v < 0.12 ? "#eef2f6" : "#c4ced8";
          buf.px(ax + x, y, c);
        }
      }
    }
    return { buf, ax, ay };
  }

  // trunk with a slight S-curve, root flare at the base
  const tw = species === "birch" ? Math.max(3, h * 0.045) : species === "dead" ? h * 0.07 : h * (spec.thick ?? 0.13);
  const lean = rng.range(-0.12, 0.12);
  const topY = ay - h * (species === "willow" ? 0.55 : species === "birch" ? 0.7 : 0.6);
  const segs = 5;
  let px = ax, py = ay;
  const trunkPts = [[px, py]];
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const nx = ax + lean * h * t + Math.sin(t * 3 + seed) * h * 0.03;
    const ny = ay - (ay - topY) * t;
    limb(buf, px, py, nx, ny, tw * (1 - (i - 1) / segs * 0.45), tw * (1 - i / segs * 0.45), bark, seed + i, species === "birch" ? null : pal.moss);
    px = nx; py = ny; trunkPts.push([px, py]);
  }
  // roots
  if (species !== "birch") {
    const nr = rng.int(2, 4);
    for (let i = 0; i < nr; i++) {
      const side = i % 2 ? 1 : -1, len = tw * rng.range(0.8, 1.6);
      limb(buf, ax + side * tw * 0.25, ay - tw * 0.5, ax + side * (tw * 0.5 + len), ay + 1, tw * 0.45, 1.2, bark, seed + 20 + i, pal.moss);
    }
  }
  // birch marks
  if (species === "birch") for (let i = 0; i < h / 7; i++) {
    const t = rng.next(), y = ay - (ay - topY) * t, x = ax + lean * h * t + Math.sin(t * 3 + seed) * h * 0.03;
    const w = rng.int(1, 3);
    for (let k = 0; k < w; k++) buf.over(x - tw / 2 + rng.int(0, Math.floor(tw)) + k, y, "#26262a");
  }
  // branches: recursive limbs from the upper trunk
  const branch = (x, y, ang, len, w, depth) => {
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    limb(buf, x, y, ex, ey, w, Math.max(1, w * 0.55), bark, seed + depth * 7 + Math.floor(len), depth < 2 ? pal.moss : null);
    if (depth >= (species === "dead" ? 3 : 2) || len < 8) { crowns.push([ex, ey, len]); return; }
    const kids = rng.int(2, 3);
    for (let i = 0; i < kids; i++) {
      const a = ang + rng.range(-0.75, 0.75) + (species === "willow" ? 0.15 : -0.05);
      branch(ex, ey, a, len * rng.range(0.55, 0.78), Math.max(1, w * 0.6), depth + 1);
    }
    crowns.push([ex, ey, len * 0.8]);
  };
  const nb = species === "birch" ? rng.int(4, 6) : rng.int(3, 4);
  for (let i = 0; i < nb; i++) {
    const t = 0.55 + (i / nb) * 0.45 + rng.range(-0.05, 0.05);
    const [bx, by] = trunkPts[Math.min(segs, Math.round(t * segs))];
    const side = i % 2 ? 1 : -1;
    const ang = -Math.PI / 2 + side * rng.range(0.35, 1.05);
    branch(bx, by, ang, h * rng.range(0.18, 0.3), tw * 0.5, 0);
  }
  if (species === "dead" || bare) {
    if (pal.snow) for (const [x, y] of crowns) { buf.px(x, y - 1, "#e6ecf2"); buf.px(x + 1, y - 1, "#c8d2dc"); }
    return { buf, ax, ay };
  }
  // crown: back clumps first (darker), then front clumps
  const cr = species === "birch" ? h * 0.07 : species === "willow" ? h * 0.09 : h * 0.1;
  const pts = [];
  for (const [x, y, len] of crowns) {
    const k = species === "birch" ? 3 : 2;
    for (let i = 0; i < k; i++) pts.push([x + rng.range(-cr, cr), y + rng.range(-cr * 0.7, cr * 0.3), cr * (species === "birch" ? rng.range(0.45, 0.7) : rng.range(0.8, 1.25)), rng.next()]);
  }
  // a top dome so the crown reads as one mass, not a bunch of balls
  pts.push([px + rng.range(-cr, cr), topY - cr * 1.2, cr * 1.6, 0.3]);
  pts.sort((a, b) => b[3] - a[3]);
  // shadowed inner mass so the crown reads as one canopy with depth, not separate balls
  for (const [x, y, r] of pts) buf.ellipse(x, y + r * 0.25, r * 1.05, r * 0.6, leaf[0]);
  for (const [x, y, r, d] of pts) clump(buf, x, y, r, leaf, rng, d > 0.6 ? 0.5 : d > 0.3 ? 0.2 : 0, pal.snow);
  if (species === "willow") {
    // hanging strands
    for (let i = 0; i < h * 0.9; i++) {
      const x = px + rng.range(-h * 0.42, h * 0.42), y0 = topY + rng.range(-cr, cr), L = rng.range(h * 0.15, h * 0.42);
      for (let k = 0; k < L; k++) if (rng.chance(0.85)) buf.px(x + Math.sin(k * 0.12 + i) * 0.6, y0 + k, leaf[k > L * 0.7 ? 2 : rng.chance(0.3) ? 4 : 3]);
    }
  }
  // blossoms in spring on some trees
  if (pal.flowers && spec.blossom) for (let i = 0; i < h * 0.8; i++) {
    const [x, y] = pts[rng.int(0, pts.length - 1)];
    const fx = x + rng.range(-cr, cr), fy = y + rng.range(-cr, cr * 0.4);
    if (buf.get(fx, fy) >>> 24) buf.px(fx, fy, rng.chance(0.5) ? "#d8a8b8" : "#ecd6dc");
  }
  return { buf, ax, ay };
}

/** a giant ancient tree: a trunk that leaves the top of the screen, buttress roots, hollows, hanging moss */
export function growGiant(spec) {
  const { seed = 1, pal, h = 420, w = 46 } = spec;
  const rng = new Rng(seed);
  const W = w * 4, buf = new ArtBuffer(W, h + 10);
  const ax = W / 2, ay = h + 6;
  for (let y = 0; y <= h; y++) {
    const t = y / h;                                         // 0 top .. 1 base
    const half = w / 2 + Math.pow(t, 6) * w * 0.9 + Math.sin(y * 0.03 + seed) * 2;
    const cx = ax + Math.sin(y * 0.012 + seed) * 6;
    for (let x = Math.floor(cx - half); x <= cx + half; x++) {
      const u = (x - cx) / half;
      const groove = fbm((x - cx) * 0.18, y * 0.025, seed, 3);
      let k = 2 + Math.round(-u * 1.8) + (groove > 0.62 ? -1 : 0) + (groove < 0.3 ? 1 : 0);
      if (Math.abs(u) > 0.9) k--;
      k = clamp(k, 0, pal.bark.length - 1);
      let c = pal.bark[k];
      if (u < -0.1 && fbm(x * 0.08, y * 0.05, seed + 4) > 0.56) c = pal.moss[clamp(k, 0, 4)];
      buf.px(x, y, c);
    }
  }
  // buttress roots
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1, len = w * rng.range(0.9, 1.8);
    limb(buf, ax + side * w * 0.3, ay - w * rng.range(0.6, 1.2), ax + side * (w * 0.6 + len), ay, w * 0.32, 2, pal.bark, seed + i, pal.moss);
  }
  // a hollow
  const hy = ay - w * rng.range(1.6, 2.6), hx = ax + rng.range(-w * 0.15, w * 0.15);
  buf.ellipse(hx, hy, w * 0.14, w * 0.22, "#0c0808");
  buf.ellipse(hx + 1, hy + 1, w * 0.1, w * 0.17, "#140e0c");
  // hanging moss strands
  for (let i = 0; i < 14; i++) {
    const x = ax + rng.range(-w * 0.55, w * 0.55), y0 = rng.range(10, h * 0.6), L = rng.range(6, 22);
    for (let k = 0; k < L; k++) buf.px(x, y0 + k, pal.moss[k > L * 0.6 ? 1 : 2]);
  }
  return { buf, ax, ay };
}

export function growBush(seed, pal, w = 18, berries = false) {
  const rng = new Rng(seed), buf = new ArtBuffer(w + 8, Math.ceil(w * 0.8) + 6);
  const cx = buf.w / 2, by = buf.h - 2;
  const ramp = rng.chance(0.5) ? pal.leaf : pal.leaf2;
  for (let i = 0; i < 5; i++) clump(buf, cx + rng.range(-w * 0.32, w * 0.32), by - w * rng.range(0.18, 0.38), w * rng.range(0.22, 0.34), ramp, rng, i < 2 ? 0.35 : 0, pal.snow);
  if (berries) for (let i = 0; i < 9; i++) { const x = cx + rng.range(-w * 0.4, w * 0.4), y = by - rng.range(2, w * 0.5); if (buf.get(x, y) >>> 24) { buf.px(x, y, "#8a2a3a"); buf.px(x, y - 1, "#c4506a"); } }
  return { buf, ax: Math.floor(cx), ay: by };
}

export function growFern(seed, pal) {
  const rng = new Rng(seed), buf = new ArtBuffer(22, 16), ax = 11, ay = 15;
  const ramp = pal.leaf;
  const fronds = rng.int(4, 6);
  for (let f = 0; f < fronds; f++) {
    const a = -Math.PI / 2 + (f / (fronds - 1) - 0.5) * 2.4 + rng.range(-0.15, 0.15), L = rng.range(8, 12);
    for (let i = 0; i < L; i++) {
      const t = i / L, x = ax + Math.cos(a) * i, y = ay + Math.sin(a) * i + t * t * 4;
      buf.px(x, y, ramp[2]);
      if (i % 2 === 0 && i > 1) { buf.px(x, y - 1, ramp[3 + (t < 0.6 ? 1 : 0)]); buf.px(x + Math.sign(Math.cos(a)), y + 1, ramp[2]); }
    }
  }
  return { buf, ax, ay };
}

export function growRock(seed, pal, w = 14, h = 9, mossy = true, ramp = pal.rock) {
  const rng = new Rng(seed), buf = new ArtBuffer(w + 4, h + 4), cx = buf.w / 2, by = buf.h - 1;
  const s = rng.int(0, 999);
  for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
    const dx = (x + 0.5 - cx) / (w / 2), dy = (y + 0.5 - by) / h;
    if (dy > 0) continue;
    const r = Math.hypot(dx, dy * 1.05) + (noise2(x * 0.3, y * 0.3, s) - 0.5) * 0.35;
    if (r > 1) continue;
    // faceted: quantized normal
    const facet = Math.floor((Math.atan2(dy, dx) + Math.PI) / (Math.PI / 3));
    let k = 2 + ((facet === 2 || facet === 1) ? 1 : facet >= 4 ? -1 : 0) + (dy < -0.65 ? 1 : 0);
    if (r > 0.86) k--;
    let c = ramp[clamp(k, 0, ramp.length - 1)];
    if (mossy && dy < -0.5 && noise2(x * 0.5, y * 0.5, s + 2) > 0.45) c = pal.moss[clamp(k, 1, 4)];
    if (pal.snow && dy < -0.7) c = "#dfe6ee";
    buf.px(x, y, c);
  }
  return { buf, ax: Math.floor(cx), ay: by };
}

export function growLog(seed, pal, len = 40) {
  const rng = new Rng(seed), buf = new ArtBuffer(len + 6, 14), ay = 13;
  limb(buf, 3, ay - 4, len, ay - 5, 8, 7, pal.bark, seed, pal.moss);
  // cut end with rings
  buf.ellipse(len + 1, ay - 5, 2.2, 3.6, "#6e5236"); buf.px(len + 1, ay - 5, "#4a3424"); buf.px(len + 1, ay - 7, "#8a6a46");
  for (let i = 0; i < 4; i++) { const x = rng.int(6, len - 4); buf.px(x, ay - 9, pal.moss[3]); buf.px(x + 1, ay - 9, pal.moss[2]); }
  // mushrooms
  for (let i = 0; i < 2; i++) { const x = rng.int(8, len - 6); buf.px(x, ay - 9, "#d8c8b0"); buf.px(x - 1, ay - 10, "#a85a3a"); buf.px(x, ay - 10, "#c4704a"); buf.px(x + 1, ay - 10, "#a85a3a"); }
  return { buf, ax: Math.floor(buf.w / 2), ay };
}

export function growStump(seed, pal) {
  const buf = new ArtBuffer(18, 14), ay = 13;
  limb(buf, 9, ay, 9, ay - 7, 10, 9, pal.bark, seed, pal.moss);
  buf.ellipse(9, ay - 8, 4.5, 1.6, "#7a5a3c"); buf.px(9, ay - 8, "#5a4028"); buf.px(7, ay - 8, "#8e6c48");
  return { buf, ax: 9, ay };
}

export function growMushrooms(seed, kind = "brown") {
  const rng = new Rng(seed), buf = new ArtBuffer(12, 8), ay = 7;
  const cap = kind === "glow" ? ["#2a6a6a", "#5ac0b0", "#b0f4e4"] : kind === "red" ? ["#6a2020", "#a83a30", "#d07058"] : ["#4a3022", "#7a5236", "#a8805a"];
  const n = rng.int(2, 3);
  for (let i = 0; i < n; i++) {
    const x = 2 + i * 3 + rng.int(0, 1), hh = rng.int(2, 4);
    for (let y = 0; y < hh; y++) buf.px(x, ay - y, "#d0c4ac");
    buf.px(x - 1, ay - hh, cap[1]); buf.px(x, ay - hh, cap[1]); buf.px(x + 1, ay - hh, cap[0]); buf.px(x, ay - hh - 1, cap[2]); buf.px(x - 1, ay - hh - 1, cap[1]);
  }
  return { buf, ax: 6, ay };
}

/** grass tuft sway frames (3): frame index by wind phase */
export function grassTuft(seed, pal, tall = 7) {
  const rng = new Rng(seed), frames = [];
  const blades = [];
  const nb = rng.int(4, 8);
  for (let i = 0; i < nb; i++) blades.push({ x: rng.range(1, 9), h: rng.range(tall * 0.4, tall), c: pal.grass[rng.int(1, 4)], lean: rng.range(-0.25, 0.25) });
  const flower = rng.chance(0.25) && pal.flowers.length ? rng.pick(pal.flowers) : null;
  for (let f = 0; f < 3; f++) {
    const buf = new ArtBuffer(12, tall + 2), wind = (f - 1) * 0.35;
    for (const b of blades) {
      for (let k = 0; k < b.h; k++) { const t = k / b.h; buf.px(b.x + (b.lean + wind) * t * t * b.h, tall + 1 - k, t > 0.7 ? b.c : shade(b.c, 0.8)); }
    }
    if (flower) { const b = blades[0]; const x = b.x + (b.lean + wind) * b.h, y = tall + 1 - b.h; buf.px(x, y, flower); buf.px(x + 1, y, shade(flower, 0.8)); }
    frames.push(buf);
  }
  return { frames, ax: 6, ay: tall + 1 };
}

export function flowerPatch(seed, pal) {
  const rng = new Rng(seed), buf = new ArtBuffer(14, 8), ay = 7;
  const col = rng.pick(pal.flowers);
  for (let i = 0; i < rng.int(3, 5); i++) {
    const x = rng.int(1, 12), h = rng.int(2, 5);
    for (let y = 0; y < h; y++) buf.px(x, ay - y, pal.grass[2]);
    buf.px(x, ay - h, col); if (rng.chance(0.5)) buf.px(x + 1, ay - h, shade(col, 0.8)); buf.px(x - 1, ay - h + 1, pal.grass[3]);
  }
  return { buf, ax: 7, ay };
}
