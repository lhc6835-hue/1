// Tile grid + collision geometry for side-scrolling terrain.
// Collision lives here, separate from the player controller (player/ decides intent, this decides where bodies can be).

import { TILE } from "../core/util.js";

export const T = {
  AIR: 0, SOLID: 1,
  SLOPE_R: 2, SLOPE_L: 3,          // 45°: "/" rises to the right, "\" rises to the left
  SLOPE_R1: 4, SLOPE_R2: 5,        // 22.5° rising right: low half, high half
  SLOPE_L2: 6, SLOPE_L1: 7,        // 22.5° rising left: high half, low half
  PLATFORM: 8, LADDER: 9, LADDER_TOP: 10, WATER: 11,
  SECRET: 12,                      // looks like rock, but you can walk through (a hidden passage)
  VINE: 13,                        // climbable with vine gloves
  MEMORY: 14,                      // a memory bridge: solid one-way only while the Memory Lantern is lit
  THORN: 15,                       // bramble: hurts
};

// surface top inside a tile (0 = tile top, 8 = tile bottom) at local x (0..8)
export function surfaceTop(type, lx) {
  switch (type) {
    case T.SLOPE_R: return TILE - lx;
    case T.SLOPE_L: return lx;
    case T.SLOPE_R1: return TILE - lx / 2;
    case T.SLOPE_R2: return TILE / 2 - lx / 2;
    case T.SLOPE_L2: return lx / 2;
    case T.SLOPE_L1: return TILE / 2 + lx / 2;
    default: return 0;
  }
}
export const isSlope = (t) => t >= 2 && t <= 7;
export const isOneWay = (t) => t === T.PLATFORM || t === T.LADDER_TOP || t === T.MEMORY;

export class TileMap {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.t = new Uint8Array(w * h);
    this.m = new Uint8Array(w * h);   // material (art): see world/terrain-art.js
    this.platforms = [];              // moving platforms: { x, y, w, dx, dy } (top-left, world px)
    this.memoryOn = false;
  }
  idx(tx, ty) { return ty * this.w + tx; }
  get(tx, ty) {
    if (tx < 0 || tx >= this.w) return T.SOLID;    // map sides are walls unless an exit opens them
    if (ty < 0) return T.AIR;
    if (ty >= this.h) return T.SOLID;
    return this.t[ty * this.w + tx];
  }
  mat(tx, ty) { return tx < 0 || ty < 0 || tx >= this.w || ty >= this.h ? 0 : this.m[ty * this.w + tx]; }
  set(tx, ty, type, mat) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return;
    this.t[ty * this.w + tx] = type;
    if (mat !== undefined) this.m[ty * this.w + tx] = mat;
  }
  at(x, y) { return this.get(Math.floor(x / TILE), Math.floor(y / TILE)); }
  solidAt(x, y) { return this.at(x, y) === T.SOLID; }

  /** box overlaps a full solid tile? (x0,y0)-(x1,y1) world px */
  boxSolid(x0, y0, x1, y1) {
    const a = Math.floor(x0 / TILE), b = Math.floor((x1 - 0.001) / TILE), c = Math.floor(y0 / TILE), d = Math.floor((y1 - 0.001) / TILE);
    for (let ty = c; ty <= d; ty++) for (let tx = a; tx <= b; tx++) if (this.get(tx, ty) === T.SOLID) return { tx, ty };
    return null;
  }
  boxHas(x0, y0, x1, y1, type) {
    const a = Math.floor(x0 / TILE), b = Math.floor((x1 - 0.001) / TILE), c = Math.floor(y0 / TILE), d = Math.floor((y1 - 0.001) / TILE);
    for (let ty = c; ty <= d; ty++) for (let tx = a; tx <= b; tx++) if (this.get(tx, ty) === type) return { tx, ty };
    return null;
  }

  /**
   * Highest floor surface (smallest y) at x within [yTop, yBot]. kinds: "center" counts slopes, "edge" only
   * flat tops. prevFoot: where the feet were (one-way surfaces only count if we came from above).
   */
  floorAt(x, yTop, yBot, kind, prevFoot, drop) {
    const tx = Math.floor(x / TILE);
    const r0 = Math.floor(yTop / TILE) - 1, r1 = Math.floor(yBot / TILE);
    let best = null;
    for (let ty = Math.max(0, r0); ty <= Math.min(this.h - 1, r1); ty++) {
      const t = this.get(tx, ty);
      if (t === T.AIR || t === T.WATER || t === T.LADDER || t === T.SECRET || t === T.VINE || t === T.THORN) continue;
      let sy;
      if (t === T.SOLID) {
        const above = this.get(tx, ty - 1);
        if (above === T.SOLID) continue;
        if (isSlope(above) && kind === "center") continue; // the slope above is the real surface
        sy = ty * TILE;
      } else if (isSlope(t)) {
        if (kind !== "center") continue;
        sy = ty * TILE + surfaceTop(t, x - tx * TILE);
      } else if (isOneWay(t)) {
        if (drop) continue;
        if (t === T.MEMORY && !this.memoryOn) continue;
        sy = ty * TILE;
        if (prevFoot > sy + 0.5) continue;
      } else continue;
      if (sy >= yTop && sy <= yBot && (best === null || sy < best)) best = sy;
    }
    return best;
  }
}

/**
 * Move a body ({x, y: feet, w, h, vx, vy}) through the map. Returns contact info.
 * Feet-centered bodies: x is the center, y the bottom.
 */
export function moveBody(b, map, dt, opt = {}) {
  const res = { wall: 0, ceiling: false, landed: false, platform: null };
  const hw = b.w / 2;
  // ---- horizontal
  if (b.vx) {
    const nx = b.x + b.vx * dt;
    const stepH = b.onGround ? 6 : 2;
    const hit = map.boxSolid(nx - hw, b.y - b.h, nx + hw, b.y - stepH);
    if (hit) {
      if (b.vx > 0) b.x = hit.tx * TILE - hw - 0.01; else b.x = (hit.tx + 1) * TILE + hw + 0.01;
      // never jump back by more than the attempted move (no teleports)
      res.wall = Math.sign(b.vx);
      b.vx = 0;
    } else b.x = nx;
  }
  // ---- vertical
  const prevFoot = b.y;
  const ny = b.y + b.vy * dt;
  if (b.vy < 0) {
    const hit = map.boxSolid(b.x - hw + 1, ny - b.h, b.x + hw - 1, ny - b.h + 1);
    if (hit) { b.y = (hit.ty + 1) * TILE + b.h; b.vy = 0; res.ceiling = true; }
    else b.y = ny;
    b.onGround = false;
  } else {
    const up = b.onGround ? 6 : 1, snap = b.onGround && !opt.noSnap ? 7 : 0;
    const top = Math.min(prevFoot, ny) - up, bot = Math.max(prevFoot, ny) + snap;
    let f = map.floorAt(b.x, top, bot, "center", prevFoot, opt.drop);
    for (const ex of [b.x - hw + 1, b.x + hw - 1]) {
      const e = map.floorAt(ex, Math.min(prevFoot, ny) - (b.onGround ? 4 : 0.5), bot, "edge", prevFoot, opt.drop);
      if (e !== null && (f === null || e < f)) f = e;
    }
    // moving platforms (one-way)
    for (const p of map.platforms) {
      if (b.x + hw - 1 < p.x || b.x - hw + 1 > p.x + p.w) continue;
      if (prevFoot <= p.y + 1.5 && Math.max(ny, prevFoot) + snap >= p.y - (b.onGround ? 3 : 0) && !opt.drop) {
        if (f === null || p.y < f) { f = p.y; res.platform = p; }
      }
    }
    if (f !== null) {
      if (!b.onGround) res.landed = true;
      b.y = f; b.vy = 0; b.onGround = true;
    } else { b.y = ny; b.onGround = false; }
  }
  // un-stick: if somehow inside rock, push up (never more than a tile, so no visible teleport)
  if (map.boxSolid(b.x - hw + 1, b.y - b.h + 1, b.x + hw - 1, b.y - 2)) {
    for (let k = 1; k <= TILE; k++) if (!map.boxSolid(b.x - hw + 1, b.y - k - b.h + 1, b.x + hw - 1, b.y - k - 2)) { b.y -= k; break; }
  }
  return res;
}
