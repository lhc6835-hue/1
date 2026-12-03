// MapBuilder: a small authoring DSL for side-scrolling areas. Areas are data + code (src/data/maps/),
// the builder turns ground profiles, carves, platforms and props into a TileMap plus entity lists.

import { TileMap, T } from "./tiles.js";
import { TILE } from "../core/util.js";

export const M = { SOIL: 1, CAVE: 2, WOOD: 3, BRICK: 4, MOSSSTONE: 5, PATH: 6, FLOOR: 7, CLIFF: 9, SAND: 10 };
export const BG = { NONE: 0, CAVE: 1, WOOD: 2, PLASTER: 3, RUIN: 4, EARTH: 5 };

export class MapBuilder {
  constructor(id, w, h, opts = {}) {
    this.id = id; this.w = w; this.h = h;
    this.map = new TileMap(w, h);
    this.map.bg = new Uint8Array(w * h);
    this.ground = new Int16Array(w).fill(h);
    this.data = {
      id, w, h, name: opts.name || id, region: opts.region || "emerald", biome: opts.biome || "forest", music: opts.music, ambience: opts.ambience || [],
      interior: !!opts.interior, props: [], back: [], front: [], exits: [], doors: [], gathers: [], spawns: [], spots: {}, lights: [], triggers: [],
      waterBodies: [], ladders: [], bridges: [], movers: [], secrets: [], echoes: [], feathers: [], glyphs: [], seats: [], camera: opts.camera || {},
      fishing: [], cooking: [], crafting: [], beds: [], boards: [], decor: [], landmarks: [], palette: opts.palette,
    };
  }
  // ---- terrain
  /** ground profile: [[tx, ty], ...] surface heights (tile rows). Slopes where |dy| == dx (45°) or 2|dy| == dx (22.5°). */
  profile(points, mat = M.SOIL) {
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i], [x1, y1] = points[i + 1], dx = x1 - x0, dy = y1 - y0;
      for (let x = x0; x < x1; x++) {
        let top, slope = null;
        const k = x - x0;
        if (dy === 0) top = y0;
        else if (Math.abs(dy) === dx) {               // 45°
          if (dy < 0) { top = y0 - k - 1; slope = T.SLOPE_R; } else { top = y0 + k; slope = T.SLOPE_L; }
        } else if (Math.abs(dy) * 2 === dx) {         // 22.5°: two tiles per step
          const s = Math.floor(k / 2), half = k % 2;
          if (dy < 0) { top = y0 - s - 1; slope = half ? T.SLOPE_R2 : T.SLOPE_R1; } else { top = y0 + s; slope = half ? T.SLOPE_L1 : T.SLOPE_L2; }
        } else top = k === 0 ? y0 : y1;               // cliff/step
        this.column(x, top, slope, mat);
      }
    }
    const [lx, ly] = points[points.length - 1];
    if (lx < this.w) this.column(lx, ly, null, mat);
    return this;
  }
  column(x, top, slope, mat) {
    if (x < 0 || x >= this.w) return;
    for (let y = 0; y < this.h; y++) {
      if (y < top) continue;
      if (y === top && slope) this.map.set(x, y, slope, mat);
      else this.map.set(x, y, T.SOLID, mat);
    }
    this.ground[x] = top;
  }
  /** surface y (px) at tile column tx (top of the highest solid/slope, mid-slope) */
  gy(tx) {
    tx = Math.max(0, Math.min(this.w - 1, Math.floor(tx)));
    for (let y = 0; y < this.h; y++) {
      const t = this.map.get(tx, y);
      if (t === T.SOLID) return y * TILE;
      if (t >= 2 && t <= 7) return y * TILE + 4;
    }
    return this.h * TILE;
  }
  rect(x0, y0, x1, y1, type = T.SOLID, mat = M.SOIL) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.map.set(x, y, type, mat); return this; }
  carve(x0, y0, x1, y1, bg = BG.NONE) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { this.map.set(x, y, T.AIR, 0); if (bg) this.map.bg[y * this.w + x] = bg; } return this; }
  /** carve an organic cave blob */
  blob(cx, cy, rx, ry, bg = BG.CAVE) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
      if (d <= 1) { this.map.set(x, y, T.AIR, 0); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.map.bg[y * this.w + x] = bg; }
    }
    return this;
  }
  bgRect(x0, y0, x1, y1, bg) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.map.bg[y * this.w + x] = bg; return this; }
  slope(x, y, type, mat = M.SOIL) { this.map.set(x, y, type, mat); return this; }
  platform(x0, x1, y, mat = M.WOOD) { for (let x = x0; x <= x1; x++) this.map.set(x, y, T.PLATFORM, mat); return this; }
  ladder(x, y0, y1) {
    for (let y = y0; y <= y1; y++) this.map.set(x, y, y === y0 ? T.LADDER_TOP : T.LADDER, M.WOOD);
    this.data.ladders.push({ x, y0, y1 });
    return this;
  }
  vine(x, y0, y1) { for (let y = y0; y <= y1; y++) this.map.set(x, y, T.VINE, 0); this.data.props.push({ kind: "vine", x: x * TILE + 4, y: y0 * TILE, len: (y1 - y0 + 1) * TILE }); return this; }
  water(x0, y0, x1, y1, kind = "pond") {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (this.map.get(x, y) === T.AIR) this.map.set(x, y, T.WATER, 0);
    this.data.waterBodies.push({ x0: x0 * TILE, y0: y0 * TILE, x1: (x1 + 1) * TILE, y1: (y1 + 1) * TILE, kind });
    return this;
  }
  bridge(x0, x1, y, style = "rope") {
    for (let x = x0; x <= x1; x++) this.map.set(x, y, T.PLATFORM, M.WOOD);
    this.data.bridges.push({ x0: x0 * TILE, x1: (x1 + 1) * TILE, y: y * TILE, style });
    return this;
  }
  secret(x0, y0, x1, y1, id) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.map.set(x, y, T.SECRET, this.map.mat(x, y) || M.SOIL);
    this.data.secrets.push({ id, x0: x0 * TILE, y0: y0 * TILE, x1: (x1 + 1) * TILE, y1: (y1 + 1) * TILE });
    return this;
  }
  memory(x0, x1, y) { for (let x = x0; x <= x1; x++) this.map.set(x, y, T.MEMORY, 0); this.data.props.push({ kind: "memorybridge", x: x0 * TILE, y: y * TILE, w: (x1 - x0 + 1) * TILE }); return this; }
  thorn(x0, x1, y) { for (let x = x0; x <= x1; x++) this.map.set(x, y, T.THORN, 0); this.data.props.push({ kind: "thorns", x: x0 * TILE, y: (y + 1) * TILE, w: (x1 - x0 + 1) * TILE }); return this; }
  mover(x, y, w, dx, dy, period) { this.data.movers.push({ x: x * TILE, y: y * TILE, w: w * TILE, dx: dx * TILE, dy: dy * TILE, period }); return this; }

  // ---- placement helpers (x in tiles; y defaults to the ground there)
  _y(x, y) { return y === undefined ? this.gy(x) : y * TILE; }
  prop(kind, x, opts = {}) { this.data.props.push({ ...opts, kind, x: Math.round(x * TILE), y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  backProp(kind, x, opts = {}) { this.data.back.push({ ...opts, kind, x: Math.round(x * TILE), y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  frontProp(kind, x, opts = {}) { this.data.front.push({ ...opts, kind, x: Math.round(x * TILE), y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  exit(side, to, toX, opts = {}) { this.data.exits.push({ ...opts, side, to, toX }); return this; }
  door(id, x, to, toDoor, opts = {}) { this.data.doors.push({ ...opts, id, x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x), to, toDoor }); return this; }
  gather(kind, x, opts = {}) { this.data.gathers.push({ ...opts, kind, x: Math.round(x * TILE), y: opts.y !== undefined ? opts.y * TILE : this.gy(x), id: `${this.id}:${kind}:${Math.round(x * 10)}` }); return this; }
  spawn(kind, x, opts = {}) { this.data.spawns.push({ ...opts, kind, x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  spot(name, x, opts = {}) { this.data.spots[name] = { x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x), ...opts }; return this; }
  light(x, y, r, color, k = 1, opts = {}) { this.data.lights.push({ x: x * TILE, y: y * TILE, r, color, k, ...opts }); return this; }
  trigger(id, x0, x1, opts = {}) { this.data.triggers.push({ ...opts, id, x0: x0 * TILE, x1: x1 * TILE }); return this; }
  echo(id, x, opts = {}) { this.data.echoes.push({ ...opts, id, x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  feather(id, x, y) { this.data.feathers.push({ id, x: x * TILE, y: y * TILE }); return this; }
  glyph(id, x, opts = {}) { this.data.glyphs.push({ ...opts, id, x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  seat(id, x, opts = {}) { this.data.seats.push({ ...opts, id, x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x) }); return this; }
  station(kind, x, opts = {}) { this.data[kind].push({ x: x * TILE, y: opts.y !== undefined ? opts.y * TILE : this.gy(x), ...opts }); return this; }
  landmark(id, x, name) { this.data.landmarks.push({ id, x: x * TILE, name }); return this; }
  build() {
    this.data.tiles = this.map;
    return this.data;
  }
}
