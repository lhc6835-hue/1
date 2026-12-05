// Terrain art: the tile map rendered pixel by pixel in world coordinates, so nothing repeats per tile.
// Each pixel knows how deep it is below open air, whether air is beside or below it, and its material.

import { ArtBuffer } from "../engine/art.js";
import { TILE, noise2, noise1, fbm, rand, clamp, mix, shade, hex } from "../core/util.js";
import { T, surfaceTop, isSlope } from "../world/tiles.js";
import { M, BG } from "../world/builder.js";

export const CHUNK = 256;

/** pixel solidity for rendering (secret tiles render separately) */
function solidMask(map) {
  const W = map.w * TILE, H = map.h * TILE, s = new Uint8Array(W * H), mat = new Uint8Array(W * H);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const t = map.t[ty * map.w + tx], m = map.m[ty * map.w + tx];
    if (t !== T.SOLID && !isSlope(t)) continue;
    for (let ly = 0; ly < TILE; ly++) for (let lx = 0; lx < TILE; lx++) {
      if (isSlope(t) && ly + 0.5 < surfaceTop(t, lx + 0.5)) continue;
      const i = (ty * TILE + ly) * W + tx * TILE + lx;
      s[i] = 1; mat[i] = m || M.SOIL;
    }
  }
  return { s, mat, W, H };
}

export function renderTerrain(data, pal) {
  const map = data.tiles;
  const { s, mat, W, H } = solidMask(map);
  // depth below air (down-scan) and height above air (up-scan), capped
  const depth = new Uint8Array(W * H), above = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) {
    let d = 0;
    for (let y = 0; y < H; y++) { const i = y * W + x; d = s[i] ? Math.min(255, d + 1) : 0; depth[i] = d; }
    let u = 0;
    for (let y = H - 1; y >= 0; y--) { const i = y * W + x; u = s[i] ? Math.min(255, u + 1) : 0; above[i] = u; }
  }
  // band depth: the depth used for soil layers, relaxed sideways through solid ground so the layers under a step
  // in the surface bend diagonally instead of breaking along a vertical seam
  BAND = new Float32Array(W * H); BW = W;
  for (let y = 0; y < H; y++) {
    let r = 1e9;
    for (let x = 0; x < W; x++) { const i = y * W + x; r = s[i] ? Math.min(depth[i], r + 1.1) : 1e9; BAND[i] = r; }
    r = 1e9;
    for (let x = W - 1; x >= 0; x--) { const i = y * W + x; r = s[i] ? Math.min(BAND[i], r + 1.1) : 1e9; BAND[i] = r; }
  }
  // pits: air between two steep walls (each wall continuing upward from that row) and no wider than PIT_W gets a
  // dark earth back wall, so a dug hollow reads as a hole in the ground instead of a window onto the sky
  const PIT_W = 140, pit = new Uint8Array(W * H); PIT = pit;
  for (let y = 0; y < H; y++) {
    let x = 0;
    while (x < W) {
      if (s[y * W + x]) { x++; continue; }
      let x1 = x; while (x1 < W && !s[y * W + x1]) x1++;
      const wl = x - 1, wr = x1;
      if (wl >= 0 && wr < W && x1 - x <= PIT_W && depth[y * W + wl] >= 1 && depth[y * W + wr] >= 1) for (let k = x; k < x1; k++) pit[y * W + k] = Math.min(255, Math.min(depth[y * W + wl], depth[y * W + wr]));
      x = x1;
    }
  }
  const chunks = [];
  for (let cx = 0; cx < W; cx += CHUNK) {
    const cw = Math.min(CHUNK, W - cx);
    const buf = new ArtBuffer(cw, H), bgb = new ArtBuffer(cw, H);
    let anyBg = false;
    for (let y = 0; y < H; y++) for (let lx = 0; lx < cw; lx++) {
      const x = cx + lx, i = y * W + x;
      // background wall
      const bgk = map.bg[Math.floor(y / TILE) * map.w + Math.floor(x / TILE)];
      if (bgk && !s[i]) { bgb.d[y * cw + lx] = hex(bgPixel(bgk, x, y, pal, s, W, H)); anyBg = true; }
      else if (pit[i]) {
        bgb.d[y * cw + lx] = hex(pitWall(x, y, pit[i], s, W)); anyBg = true;
        // grass and moss spilling over the rim and trailing down the side walls (in front, in the terrain layer)
        const dl = s[i - 1] ? 1 : s[i - 2] ? 2 : s[i - 3] ? 3 : 0, dr = s[i + 1] ? 1 : s[i + 2] ? 2 : s[i + 3] ? 3 : 0, dw = dl || dr;
        if (dw) {
          // strands of different lengths per column; the outer strands are shorter
          const len = (8 + noise1(x * 0.9, 64) * 34) * (dw === 1 ? 1 : dw === 2 ? 0.6 : 0.3);
          if (pit[i] < len && noise2(x * 0.8, y * 0.25, 65) > 0.15) {
            const t = pit[i] / Math.max(1, len);
            buf.d[y * cw + lx] = hex(pit[i] < 3 ? pal.grass[4 - (dw > 1 ? 1 : 0)] : t > 0.8 ? pal.moss[2] : pal.grass[clamp(4 - Math.round(t * 2) - (dw === 3 ? 1 : 0), 1, 4)]);
          }
        }
      }
      if (s[i]) { buf.d[y * cw + lx] = hex(solidPixel(mat[i], x, y, depth[i], above[i], s, W, H, pal, data)); continue; }
      // decorations in air: grass blades above soil surfaces, roots/moss under overhangs
      const below = y + 1 < H ? i + W : -1;
      for (let k = 1; k <= 4; k++) {
        const j = i + k * W;
        if (y + k >= H || !s[j]) continue;
        const m = mat[j];
        if (k <= 3 && (m === M.SOIL || m === M.CLIFF || m === M.MOSSSTONE) && depth[j] === 1) {
          const bh = Math.floor(noise2(x * 0.9, 3.1, 11) * 3.2 + noise2(x * 0.13, 1, 5) * 2);
          if (k <= bh && rand(x, 77) > 0.3) {
            buf.d[y * cw + lx] = hex(pal.snow ? (k === 1 ? "#dfe6ee" : 0) || 0 : pal.grass[clamp(4 - k + (noise2(x * 0.3, 0, 2) > 0.5 ? 0 : -1), 1, 4)]);
          }
        }
        break;
      }
      // hanging roots/moss under overhangs
      for (let k = 1; k <= 7; k++) {
        const j = i - k * W;
        if (y - k < 0) break;
        if (!s[j]) continue;
        const m = mat[j];
        const len = Math.floor(noise2(x * 0.7, 9, 3) * 9) - 2;
        if (k <= len && rand(x, 31) > 0.55 && (m === M.SOIL || m === M.CAVE || m === M.MOSSSTONE)) {
          buf.d[y * cw + lx] = hex(m === M.CAVE ? (k === len ? "#4a6a5a" : "#24302c") : k === len ? pal.moss[2] : pal.bark[2]);
        }
        break;
      }
    }
    chunks.push({ x: cx, w: cw, canvas: buf.toCanvas(), bg: anyBg ? bgb.toCanvas() : null });
  }
  // secret passages render as their own fadeable overlays (they look like the rock around them)
  const secrets = data.secrets.map((sc) => {
    const w = sc.x1 - sc.x0, h = sc.y1 - sc.y0, b = new ArtBuffer(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wx = sc.x0 + x, wy = sc.y0 + y, m = map.mat(Math.floor(wx / TILE), Math.floor(wy / TILE)) || M.SOIL;
      b.d[y * w + x] = hex(solidPixel(m, wx, wy, Math.max(6, wy - sc.y0 + 24), 30, s, W, H, pal, data));
    }
    return { ...sc, canvas: b.toCanvas() };
  });
  return { chunks, secrets, W, H };
}

function solidPixel(m, x, y, d, up, s, W, H, pal, data) {
  const airL = x > 0 && !s[y * W + x - 1], airR = x < W - 1 && !s[y * W + x + 1];
  const n = noise2(x * 0.15, y * 0.15, 1), n2 = noise2(x * 0.5, y * 0.5, 2);
  const deep = clamp(d / 46);
  let c;
  switch (m) {
    case M.SOIL: case M.CLIFF: case M.MOSSSTONE: case M.PATH: {
      const grassD = m === M.PATH ? 1 + Math.floor(noise2(x * 0.2, 0, 8) * 2) : 2 + Math.floor(noise2(x * 0.25, 1, 7) * 4);
      if (d <= grassD && m !== M.CLIFF) {
        if (pal.snow) return d <= 2 ? (d === 1 ? "#eef2f6" : "#c8d2dc") : pal.dirt[3];
        if (m === M.PATH) return d === 1 ? "#6e5a40" : "#584630";
        const k = clamp(4 - d + (n2 > 0.6 ? 1 : 0) - (airR ? 1 : 0), 0, 4);
        return pal.grass[k];
      }
      if ((m === M.CLIFF || m === M.MOSSSTONE) && !pal.snow) {
        // cliff bodies are bedrock all the way through: the same uneven beds as an exposed cut, the face edge lit
        let hl = 0, hr = 0;
        while (hl < 6 && x - hl - 1 >= 0 && s[y * W + x - hl - 1]) hl++;
        while (hr < 6 && x + hr + 1 < W && s[y * W + x + hr + 1]) hr++;
        const c = rockFace(x, y, Math.min(hl, hr, 4), hl <= hr ? -1 : 1, Math.min(d, 60), pal, data, true);
        if (d <= 2 && m === M.CLIFF) return pal.moss[3 - (d - 1)];
        if (m === M.MOSSSTONE && noise2(x * 0.2, y * 0.2, 9) > 0.6) return pal.moss[clamp(2 + (noise2(x * 0.5, y * 0.5, 2) > 0.5 ? 1 : 0), 0, 4)];
        return c;
      }
      if (m === M.CLIFF || m === M.MOSSSTONE) {
        const strata = Math.floor(y / 6 + noise2(x * 0.05, y * 0.02, 4) * 3);
        let k = 3 - Math.floor(deep * 2) + (strata % 3 === 0 ? -1 : 0) + (airL ? 1 : 0) - (airR ? 1 : 0);
        const crack = Math.abs(noise2(x * 0.09, y * 0.03, 6) - 0.5) < 0.025;
        if (crack) k -= 2;
        c = pal.rock[clamp(k, 0, 5)];
        if (pal.snow && d <= 3) return d === 1 ? "#eef2f6" : "#c8d2dc";
        if ((m === M.MOSSSTONE || d < 6) && noise2(x * 0.2, y * 0.2, 9) > 0.62) c = pal.moss[clamp(k, 0, 4)];
        if (d <= 2 && m === M.CLIFF) c = pal.moss[3];
        return c;
      }
      // a steep cut (deep below the top edge but close to open air at the side) exposes the bedrock under the soil
      if (d > grassD + 5) {
        let hl = 0, hr = 0;
        while (hl < 22 && x - hl - 1 >= 0 && s[y * W + x - hl - 1]) hl++;
        while (hr < 22 && x + hr + 1 < W && s[y * W + x + hr + 1]) hr++;
        const hd = Math.min(hl, hr), side = hl <= hr ? -1 : 1;
        // only cuts that open to the sky (not the walls of an enclosed pocket)
        const ax = x + side * (hd + 2);
        let open = !(PIT && PIT[y * W + ax]); if (open) for (let yy = y - 1; yy > y - 40 && yy >= 0; yy -= 2) if (s[yy * W + ax]) { open = false; break; }
        if (open && hd < 22 && d > hd * 1.6 + 6) { const r = rockFace(x, y, hd, side, d, pal, data); if (r) return r; }
      }
      return soilPixel(x, y, d, up, airL, airR, pal, data, grassD);
    }
    case M.CAVE: {
      let k = 3 - Math.floor(deep * 2.5) + (n > 0.6 ? 1 : 0) + (airL ? 1 : 0) - (airR ? 1 : 0) - (up <= 1 ? 1 : 0);
      if (Math.abs(noise2(x * 0.07, y * 0.07, 3) - 0.5) < 0.02) k -= 2;
      if (d <= 1) return n2 > 0.55 ? "#3e5a4e" : pal.cave[5];
      if (d <= 3 && noise2(x * 0.3, y, 4) > 0.7) return "#2e4a40";
      return pal.cave[clamp(k, 0, 5)];
    }
    case M.BRICK: {
      const row = Math.floor(y / 5), off = (row % 2) * 6, bx = Math.floor((x + off) / 12);
      const mortar = y % 5 === 0 || (x + off) % 12 === 0;
      const h = rand(bx, row, 3);
      let k = mortar ? 1 : 3 + (h > 0.7 ? 1 : h < 0.25 ? -1 : 0);
      if (!mortar && noise2(x * 0.4, y * 0.4, 8) > 0.74) k -= 1;  // chips
      if (airL) k += 1; if (airR) k -= 1;
      k -= Math.floor(deep * 2);
      c = pal.ruin[clamp(k, 0, 5)];
      if (d <= 2) return pal.snow ? "#e2e8ee" : pal.moss[d === 1 ? 3 : 2];
      if (d < 10 && noise2(x * 0.18, y * 0.3, 2) > 0.66) c = pal.moss[clamp(k, 0, 4)];
      return c;
    }
    case M.WOOD: case M.FLOOR: {
      if (m === M.FLOOR && d > 5) return d > 7 ? "#18120e" : "#2a1e16";
      const board = Math.floor(y / 4), seam = y % 4 === 0 || (x + board * 13) % 23 === 0;
      let k = seam ? 1 : 3 + (rand(Math.floor((x + board * 13) / 23), board) > 0.6 ? 1 : 0);
      if (d === 1) k = 5;
      return pal.wood[clamp(k, 0, 5)];
    }
    case M.SAND: return ["#8a7a5a", "#a89470", "#c4ae86"][clamp(2 - Math.floor(deep * 3), 0, 2)];
  }
  return pal.dirt[2];
}

function bgPixel(k, x, y, pal) {
  const n = noise2(x * 0.08, y * 0.08, 21), n2 = noise2(x * 0.3, y * 0.3, 22);
  switch (k) {
    case BG.CAVE: { let c = n > 0.55 ? 2 : 1; if (Math.abs(n2 - 0.5) < 0.04) c = 0; return pal.cave[c]; }
    case BG.EARTH: return pal.dirt[n > 0.5 ? 1 : 0];
    case BG.RUIN: {
      const row = Math.floor(y / 10), off = (row % 2) * 9, bx = Math.floor((x + off) / 18);
      const mortar = y % 10 === 0 || (x + off) % 18 === 0;
      return mortar ? "#14181c" : mix(pal.ruin[1], pal.ruin[2], rand(bx, row) * 0.6 + (n2 > 0.7 ? 0.3 : 0));
    }
    case BG.WOOD: {
      const plank = Math.floor(x / 7), seam = x % 7 === 0;
      return seam ? "#24180f" : mix("#4a3220", "#5a3e28", rand(plank) * 0.8 + (n2 > 0.75 ? 0.2 : 0));
    }
    case BG.PLASTER: {
      // timber-framed plaster: beams every 48px, a wainscot near the floor handled by props
      if (x % 48 < 3 || y % 64 < 3) return x % 48 === 1 || y % 64 === 1 ? "#5a3e28" : "#3e2a1a";
      return mix("#8a7c66", "#a4947a", n * 0.7 + (n2 > 0.8 ? 0.2 : 0));
    }
  }
  return "#101010";
}

// ------------------------------------------------------------------ soil v2
// A cut through forest ground, top to bottom: grass cap -> dark humus threaded with roots -> warm loam with
// embedded stones of every size -> cooler, darker subsoil where detail thins out into shadow. Band boundaries
// follow the surface but wander; stones are placed by jittered cells (few large, many small), each one a lit
// rounded shape with its own outline, not a noise speck.
const SOIL = {
  humus: ["#1a1214", "#261a18", "#33231d", "#412d22"],
  loam: ["#1e1618", "#2c201c", "#3c2b22", "#4e3828", "#62462f", "#78583a"],
  deep: ["#0f0c12", "#151118", "#1c161c", "#241c20"],
  root: ["#3a2618", "#5a3c26", "#7a5434"],
  stone: ["#1e1a1e", "#2e2a2c", "#433d3a", "#5c5650", "#787068", "#968e84"],
};
function stoneAt(x, y) {
  // jittered cells at two scales: big boulders (rare) and pebbles (common)
  let best = null;
  for (const [cell, rMin, rMax, p0] of [[34, 4, 10, 0.3], [9, 1.2, 3.2, 0.32]]) {
    const p = p0 * clamp(noise2(x * 0.012, y * 0.02, 31) * 2.2 - 0.55, 0, 1.4);   // stones gather in patches
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      if (rand(gx, gy, cell) > p) continue;
      const sx = (gx + 0.2 + rand(gx, gy, cell + 1) * 0.6) * cell, sy = (gy + 0.2 + rand(gx, gy, cell + 2) * 0.6) * cell;
      const r = rMin + rand(gx, gy, cell + 3) * (rMax - rMin), ry = r * (0.55 + rand(gx, gy, cell + 4) * 0.3);
      const dx = (x + 0.5 - sx) / r, dy = (y + 0.5 - sy) / ry;
      const wob = 1 + (noise2(x * 0.5, y * 0.5, gx * 7 + gy) - 0.5) * 0.35;
      const d2 = dx * dx + dy * dy;
      if (d2 < wob && (!best || d2 < best.d2)) best = { d2, dx, dy, wob, big: cell === 30 };
    }
  }
  return best;
}
// exposed bedrock on a cut: stacked sandstone/shale beds of uneven thickness, each one jutting out or eroded back a
// little, lit on its upper edge and its sun-facing side, split by vertical joints, with moss and drips under the lip
function rockFace(x, y, hd, side, d, pal, data, always = false) {
  const bed = y + noise1(x * 0.03, 31) * 9 + noise1(x * 0.11, 30) * 2;      // beds dip, wander and pinch
  // bed thickness varies: a warped coordinate makes some beds 3px shale, others 9px sandstone
  const bw = bed / 6 + noise1(bed * 0.05, 32) * 1.6 + noise1(x * 0.02 + bed * 0.01, 29) * 0.6;
  const bi = Math.floor(bw), bt = bw - bi;
  const jut = rand(bi, 33) * 7 - 2 + noise1(y * 0.12 + bi, 34) * 2;         // how far this bed reaches toward the air
  const reach = 6 + jut + noise1(y * 0.05, 35) * 5;                          // depth of the exposed band
  if (hd > reach && !always) return null;
  const sun = side < 0 ? 1 : -1;                                             // face open to the left catches the morning sun
  let k = 2 + (rand(bi, 36) > 0.55 ? 1 : 0);
  if (bt < 0.18) k += 1;                                                     // upper edge of each bed catches light
  if (bt > 0.85) k -= 2;                                                     // undercut shadow beneath the next bed
  if (hd < 2) k += sun;                                                      // the face itself
  if (hd > reach - 1.5) k -= 1;                                              // where rock meets soil
  // joints: rare, slanted fractures that cross a bed or two, not a brick pattern
  const joint = Math.abs(noise2((x + y * 0.35) * 0.05, Math.floor(bi / 2) * 0.9, 37) - 0.5) < 0.018 && rand(Math.floor(bi / 2), 38) > 0.45;
  if (joint) k -= 2;
  if (noise2(x * 0.5, y * 0.7, 39) > 0.78) k -= 1;                           // grain
  k -= Math.floor(clamp((d - 70) / 60) * 2);
  let c = SOIL.stone[clamp(k, 0, SOIL.stone.length - 1)];
  // moss and wet streaks run down from the top of the cut and from each ledge
  if (bt < 0.3 && hd < 3 && noise2(x * 0.3, bi, 40) > 0.55 && d < 60) c = pal.moss[clamp(k, 1, 4)];
  if (hd < 2 && noise2(x * 0.7, y * 0.04, 41) > 0.72) c = mix(c, "#1c2a28", 0.35);
  const wet = data.waterBodies && data.waterBodies.some((w) => x > w.x0 - 14 && x < w.x1 + 14 && y > w.y0 - 10);
  return wet ? mix(c, "#24404a", 0.3) : c;
}
// the back wall of a pit: dark loam, darker with depth and toward the side walls, roots and stones in low relief
function pitWall(x, y, d, s, W) {
  let side = 99; for (let k = 1; k < 10; k++) if (s[y * W + x - k] || s[y * W + x + k]) { side = k; break; }
  const n = noise2(x * 0.18, y * 0.22, 61), deep = clamp((d - 3) / 50);
  let k = 2 - Math.round(deep * 1.5) - (side < 3 ? 1 : 0) + (n > 0.68 ? 1 : n < 0.25 ? -1 : 0);
  if (d < 5) k -= 1;                                                       // shadow just under the rim
  if (Math.abs(noise2(x * 0.06 + noise1(y * 0.1, 62) * 1.5, y * 0.12, 63) - 0.5) < 0.025 && d < 30) k += 1; // roots
  const ramp = ["#120e0c", "#1c1612", "#2a201a", "#382a20"];
  return ramp[clamp(k, 0, 3)];
}
let BAND = null, BW = 0, PIT = null;
function soilPixel(x, y, d0, up, airL, airR, pal, data, cap) {
  // layers follow the relaxed band depth; the grass lip still uses the true depth
  const bd = BAND && d0 > cap + 2 ? BAND[y * BW + x] : 1e9;
  const d = bd < 1e8 ? Math.max(cap + 3, bd) : d0;
  // boundaries wander along x
  const w1 = noise1(x * 0.045, 3) * 5 + noise1(x * 0.2, 4) * 1.5, w2 = noise1(x * 0.02, 5) * 16 + noise1(x * 0.09, 6) * 4;
  const dH = d - w1, dD = d - w2;
  // edge light: faces cut to the left catch the sun, faces to the right sit in shadow
  const edge = (airL ? 1 : 0) - (airR ? 1 : 0) - (up <= 1 ? 1 : 0);
  // a shadow under the grass lip
  if (d0 <= cap + 2) return SOIL.humus[d0 === cap + 1 ? 0 : 1];
  if (up <= 1) return SOIL.deep[1];
  const wet = data.waterBodies && data.waterBodies.some((w) => x > w.x0 - 14 && x < w.x1 + 14 && y > w.y0 - 6 && y < w.y1 + 26);
  // stones (not in the humus, thinning out with depth)
  if (dH > 8 && dD < 90) {
    const st = stoneAt(x, y);
    if (st) {
      const nz = Math.sqrt(Math.max(0, 1 - st.d2 / st.wob));
      const lit = -st.dx * -0.55 * -1 * 0 + (-st.dx * 0.55 - st.dy * 0.83) * 0.6 + nz * 0.5 - 0.1 - Math.min(0.5, dD / 140);
      if (st.d2 > st.wob * 0.72) return SOIL.stone[clamp(Math.round(1 + lit * 1.2), 0, 2)];          // its outline / contact shadow
      let k = clamp(Math.round(2 + lit * 3), 1, 5);
      if (st.big && noise2(x * 0.35, y * 0.6, 4) > 0.68) k -= 1;                                     // cracks in boulders
      if (st.big && st.dy < -0.4 && noise2(x * 0.3, y * 0.3, 9) > 0.55 && dH < 30) return pal.moss[1];
      return wet ? mix(SOIL.stone[k], "#2a4a54", 0.25) : SOIL.stone[k];
    }
  }
  // roots: wandering threads from the surface, thick near the top, fading with depth
  if (dH > cap && dH < 34) {
    // threads wander mostly sideways and only where a root system is (patchy), so they never form a row of ticks
    const rn = noise2(x * 0.045 + noise1(y * 0.08, 8) * 1.5, y * 0.11 + noise1(x * 0.03, 9) * 2, 21);
    const thick = (0.03 * (1 - dH / 34) + 0.006) * (noise1(x * 0.012, 22) > 0.45 ? 1 : 0);
    if (Math.abs(rn - 0.5) < thick) return SOIL.root[clamp(Math.round(2 - dH / 14 + edge * 0.5), 0, 2)];
  }
  // bands
  let col, k;
  if (dH < 12) { k = 2 + Math.round(noise2(x * 0.2, y * 0.25, 6) * 1.4 - 0.5) + (edge > 0 ? 1 : 0); col = SOIL.humus[clamp(k, 0, 3)]; }
  else if (dD < 46 - (BAYER4(x, y) < clamp((dD - 36) / 10) ? 99 : 0)) {
    const t = (dD - 12) / 34;
    k = 4 - Math.round(t * 2.2) + edge;
    const grain = noise2(x * 0.4, y * 0.9, 12);
    if (grain > 0.72) k -= 1; else if (grain < 0.12) k += 1;
    // broken darker seams between loam layers (they pinch out, they don't run forever)
    if (Math.abs(noise1(x * 0.03, 15) * 10 + 26 - dD) < 0.7 && noise1(x * 0.05, 16) > 0.45) k -= 1;
    col = SOIL.loam[clamp(k, 0, 5)];
  } else {
    const t = clamp((dD - 46) / 50);
    k = 3 - Math.round(t * 3) + (edge > 0 ? 1 : 0) + (noise2(x * 0.12, y * 0.12, 13) > 0.7 ? 1 : 0);
    col = SOIL.deep[clamp(k, 0, 3)];
  }
  if (wet) col = mix(col, "#14262c", 0.3);
  return col;
}
const BAYER4 = (x, y) => [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][((y & 3) << 2) | (x & 3)] / 16;
