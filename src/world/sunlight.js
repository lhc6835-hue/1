// Sunlight through the canopy, computed from the actual trees instead of painted on top.
//
// 1. occupancy: every leaf pixel of every playfield tree (and the terrain) is written into a world-size map.
// 2. transmittance T: light enters at the top of the map and travels along the sun direction row by row;
//    each leaf it crosses lets ~half through, terrain stops it. T(x,y) = T(prev row, shifted by the sun slant) * att.
// 3. what we draw from T:
//    - ground light & shadow: the surface band (soil top, grass, props, feet) is darkened where T is low and warmed
//      where T is high, so the shade under a crown and the bright patches between crowns come from real gaps;
//    - shafts: air that sunlight reached *through* foliage, brighter than its surroundings (beam contrast), drawn
//      additively and faded toward the ground; they move as the light breathes;
//    - motes: dust and pollen that only show up inside shafts.
// The sun is upper-left, like every other light in ELENDIR.

import { W, H, clamp, mix, hex, R, G, B, rgba, makeCanvas, rand } from "../core/util.js";

const SX = -0.42;               // sun slant: x moved per row of descent (light travels down and to the right)
const LEAF_ATT = 0.96;            // per leaf pixel crossed: a full crown blocks most light, its holes don't

export function buildSunlight(area) {
  const Wm = area.Wpx, Hm = area.Hpx, N = Wm * Hm;
  const occ = new Uint8Array(N);          // 1 leaf, 2 solid
  // terrain
  const map = area.map;
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const t = map.get(tx, ty);
    if (t === 1 || (t >= 2 && t <= 7)) for (let y = ty * 8; y < ty * 8 + 8; y++) for (let x = tx * 8; x < tx * 8 + 8; x++) occ[y * Wm + x] = 2;
  }
  // foliage
  for (const t of area.trees) {
    const x0 = Math.round(t.x - t.ax), y0 = Math.round(t.y - t.ay);
    for (let y = 0; y < t.h; y++) {
      const wy = y0 + y; if (wy < 0 || wy >= Hm) continue;
      for (let x = 0; x < t.w; x++) {
        if (!t.mask[y * t.w + x]) continue;
        const wx = x0 + x; if (wx < 0 || wx >= Wm) continue;
        const j = wy * Wm + wx; if (!occ[j]) occ[j] = 1;
      }
    }
  }
  // leaves within a few px on the same row: light passing here is threading a gap in the canopy
  const near = new Uint8Array(N), NR = 7;
  for (let y = 0; y < Hm; y++) {
    let last = -999;
    for (let x = 0; x < Wm; x++) { if (occ[y * Wm + x] === 1) last = x; if (x - last <= NR) near[y * Wm + x] = 1; }
    last = 1e9;
    for (let x = Wm - 1; x >= 0; x--) { if (occ[y * Wm + x] === 1) last = x; if (last - x <= NR) near[y * Wm + x] = 1; }
  }
  // transmittance + "came through leaves" flag, row by row
  const T = new Float32Array(N), via = new Float32Array(N);
  for (let x = 0; x < Wm; x++) { T[x] = occ[x] === 2 ? 0 : occ[x] ? LEAF_ATT : 1; via[x] = occ[x] === 1 ? 1 : 0; }
  for (let y = 1; y < Hm; y++) {
    for (let x = 0; x < Wm; x++) {
      // the light arriving here came from the previous row, a little to the left (sun is upper-left)
      const sx = x + SX, i0 = Math.floor(sx), f = sx - i0;
      const a = i0 < 0 ? 1 : T[(y - 1) * Wm + i0], b = i0 + 1 < 0 ? 1 : i0 + 1 >= Wm ? 1 : T[(y - 1) * Wm + i0 + 1];
      const va = i0 < 0 ? 0 : via[(y - 1) * Wm + i0], vb = i0 + 1 < 0 || i0 + 1 >= Wm ? 0 : via[(y - 1) * Wm + i0 + 1];
      let t = a * (1 - f) + b * f, v = va * (1 - f) + vb * f;
      const o = occ[y * Wm + x];
      if (o === 2) t = 0; else if (o === 1) { t *= LEAF_ATT; v = 1; } else if (near[y * Wm + x]) v = 1;
      T[y * Wm + x] = t; via[y * Wm + x] = Math.min(1, v * 0.997 + (o === 1 ? 0.02 : 0));
    }
  }
  let leaves = 0, lit = 0; for (let i = 0; i < N; i++) { if (occ[i] === 1) leaves++; if (!occ[i] && T[i] * via[i] > 0.5) lit++; }
  return { T, via, occ, Wm, Hm, shaft: bakeShafts(area, T, via, occ, Wm, Hm), ground: bakeGround(area, T, occ, Wm, Hm) };
}

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

/**
 * shafts: find the gaps. Under each column, take the light just below its lowest leaf (Tu). A gap is a short run of
 * columns that had foliage above, yet let light through, flanked by shade. Each gap emits one beam along the sun
 * direction down to the ground, as wide as the gap and spreading a little as it falls.
 */
function bakeShafts(area, T, via, occ, Wm, Hm) {
  const Tu = new Float32Array(Wm), ys = new Int32Array(Wm), had = new Uint8Array(Wm);
  for (let x = 0; x < Wm; x++) {
    let lastLeaf = -1, ground = Hm - 1;
    for (let y = 0; y < Hm; y++) { const o = occ[y * Wm + x]; if (o === 2) { ground = y; break; } if (o === 1) lastLeaf = y; }
    if (lastLeaf < 0 || ground - lastLeaf < 12) { Tu[x] = 0; continue; }
    had[x] = 1; ys[x] = lastLeaf + 1; Tu[x] = T[(lastLeaf + 2) * Wm + x];
  }
  // gaps: runs of bright under-canopy columns, between darker ones
  const beams = [];
  let x = 0;
  while (x < Wm) {
    if (!(had[x] && Tu[x] > 0.3)) { x++; continue; }
    let x1 = x; while (x1 + 1 < Wm && had[x1 + 1] && Tu[x1 + 1] > 0.3) x1++;
    const w = x1 - x + 1;
    if (w >= 2 && w <= 44) {
      let m = 0, yTop = 1e9; for (let i = x; i <= x1; i++) { m += Tu[i]; yTop = Math.min(yTop, ys[i]); }
      const side = ((x > 3 ? Tu[x - 3] : 0) + (x1 + 3 < Wm ? Tu[x1 + 3] : 0)) / 2;
      const contrast = m / w - side;
      if (contrast > 0.08) beams.push({ x0: x, x1, y: yTop, k: Math.min(1, (m / w) * (0.5 + contrast)) });
    }
    x = x1 + 1;
  }
  const [cv, ctx] = makeCanvas(Wm, Hm);
  const img = ctx.createImageData(Wm, Hm), d = new Uint32Array(img.data.buffer);
  const col = hex("#ffe0a0");
  const acc = new Float32Array(Wm * Hm);
  // ground line per column, so a beam softens as it nears the ground instead of ending in a hard cut
  const gY = new Int32Array(Wm).fill(Hm);
  for (let x = 0; x < Wm; x++) for (let y = 0; y < Hm; y++) if (occ[y * Wm + x] === 2) { gY[x] = y; break; }
  for (const b of beams) {
    const cx0 = (b.x0 + b.x1) / 2, w0 = (b.x1 - b.x0 + 1) / 2;
    for (let y = b.y; y < Hm; y++) {
      const dy = y - b.y;
      const xc = cx0 - SX * dy;                          // follows the slant (down and to the right)
      const ww = w0 + dy * 0.06;                         // spreads as it falls
      const gx = Math.max(0, Math.min(Wm - 1, Math.round(xc)));
      const fadeTop = Math.min(1, dy / 10), fadeLen = Math.max(0, 1 - dy / 320) * Math.min(1, Math.max(0.2, (gY[gx] - y) / 40));
      let hitGround = false;
      for (let xx = Math.floor(xc - ww - 2); xx <= Math.ceil(xc + ww + 2); xx++) {
        if (xx < 0 || xx >= Wm) continue;
        const i = y * Wm + xx;
        if (occ[i] === 2) { hitGround = true; continue; }
        const u = Math.abs(xx + 0.5 - xc) / (ww + 1);
        if (u >= 1) continue;
        acc[i] += b.k * fadeTop * fadeLen * (1 - u * u) * (occ[i] === 1 ? 0.3 : 1);
      }
      if (hitGround && dy > 6) break;
    }
  }
  for (let i = 0; i < acc.length; i++) {
    const k = Math.min(1, acc[i]);
    if (k < 0.04) continue;
    const x = i % Wm, y = (i / Wm) | 0;
    const q = Math.floor(k * 5) / 5 + (BAY[((y & 3) << 2) | (x & 3)] < (k * 5) % 1 ? 0.2 : 0);
    const a = q * 0.7;
    d[i] = rgba(R(col) * a, G(col) * a, B(col) * a, 255);
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

/**
 * the light map for the playfield layer (applied with source-atop, so it only touches things that are actually
 * there: trunks, soil top, grass, props, characters). Shade where the canopy blocks the sun, warm where it gets
 * through; the soil is affected only near its surface.
 */
function bakeGround(area, T, occ, Wm, Hm) {
  const [cv, ctx] = makeCanvas(Wm, Hm);
  const img = ctx.createImageData(Wm, Hm), d = new Uint32Array(img.data.buffer);
  const shadow = hex("#0e1824"), warm = hex("#ffd890");
  for (let x = 0; x < Wm; x++) {
    let inSolid = 0, tAbove = 1;
    for (let y = 0; y < Hm; y++) {
      const i = y * Wm + x, o = occ[i];
      let t;
      if (o === 2) { inSolid++; if (inSolid > 7) continue; t = tAbove; }
      else { inSolid = 0; t = T[i]; tAbove = t; }
      const fade = o === 2 ? 1 - inSolid / 8 : 1;
      const lit = clamp((t - 0.5) / 0.5), sh = clamp(1 - t * 1.3);
      if (lit > 0.05) {
        const a = Math.round(lit * 3) / 3 * 0.16 * fade;      // stepped, not dithered: no speckle on bark
        if (a > 0.01) d[i] = rgba(R(warm), G(warm), B(warm), Math.round(a * 255));
      } else if (sh > 0.02) {
        const a = sh * 0.5 * fade;
        d[i] = rgba(R(shadow), G(shadow), B(shadow), Math.round(a * 255));
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// ------------------------------------------------------------------ runtime
/** motes: specks of dust and pollen that glint only while they cross a shaft */
export class Motes {
  constructor(sun, n = 90) {
    this.sun = sun; this.p = [];
    for (let i = 0; i < n; i++) this.p.push({ x: rand(i, 1) * W, y: rand(i, 2) * H, vx: (rand(i, 3) - 0.3) * 3, vy: (rand(i, 4) - 0.6) * 2, ph: rand(i, 5) * 6.28, pollen: rand(i, 6) > 0.75 });
  }
  draw(ctx, cam, env, dt) {
    const s = this.sun; if (!s || env.sun < 0.15) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const m of this.p) {
      m.x += (m.vx + Math.sin(env.t * 0.7 + m.ph) * 2 + env.wind * 6) * dt; m.y += (m.vy + Math.cos(env.t * 0.5 + m.ph) * 1.5) * dt;
      if (m.x < -4) m.x += W + 8; if (m.x > W + 4) m.x -= W + 8; if (m.y < -4) m.y += H + 8; if (m.y > H + 4) m.y -= H + 8;
      const wx = Math.round(m.x + cam.x), wy = Math.round(m.y + cam.y);
      if (wx < 0 || wy < 0 || wx >= s.Wm || wy >= s.Hm) continue;
      const i = wy * s.Wm + wx;
      if (s.occ[i]) continue;
      const b = s.T[i] * s.via[i];
      if (b < 0.35) continue;
      const tw = 0.5 + 0.5 * Math.sin(env.t * (2 + (m.ph % 1) * 3) + m.ph * 9);
      const a = b * tw * env.sun * (m.pollen ? 0.9 : 0.6);
      ctx.fillStyle = m.pollen ? `rgba(255,236,170,${a})` : `rgba(255,250,230,${a * 0.8})`;
      ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
    ctx.restore();
  }
}
