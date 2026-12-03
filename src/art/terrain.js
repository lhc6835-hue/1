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
      b.d[y * w + x] = hex(solidPixel(m, wx, wy, 30, 30, s, W, H, pal, data));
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
      // dirt: strata, pebbles, rootlets, darker with depth, edges lit on the left
      let k = 4 - Math.floor(deep * 3.2) - (d < 6 ? 0 : 0) + (n > 0.62 ? -1 : 0);
      if (airL) k += 1; if (airR) k -= 1;
      if (up <= 1) k -= 2;
      const peb = noise2(x * 0.42, y * 0.42, 5);
      if (peb > 0.86 && d > 4 && d < 40) return mix(pal.dirt[clamp(k + 1, 0, 5)], pal.rock[2 + (noise2(x * 0.42 - 0.6, y * 0.42 - 0.6, 5) < peb - 0.04 ? 1 : 0)], 0.45);
      if (d > 3 && d < 22 && Math.abs(noise2(x * 0.08, y * 0.25, 13) - 0.5) < 0.018) return pal.bark[3];
      return pal.dirt[clamp(k, 0, 5)];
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
