// ELENDIR character rig v2 — skeleton + material painters.
//
// A character is drawn from a pose (joint targets from src/sprites/anims.js) and a design (src/sprites/designs.js).
// - Legs: 2-bone IK toward foot targets, so planted feet never slide.  Arms: forward kinematics (swing angles).
// - Every part is a shaped volume, not a flat fill: limbs are tapered capsules shaded by their surface normal,
//   the torso is a profile (back line / front line along the spine), heads and hair are hand-authored masks
//   that get light from the same direction.  Light always comes from the screen's upper left, so a character
//   facing left is not a mirrored copy: each facing is painted on its own.
// - Hair locks, scarf tails, coat hems and tails are chains simulated by src/sprites/sheet.js and passed in.
// - Outline: "sel-out" — each edge pixel is a darker, cooler version of the color it borders, never flat black;
//   edges that face the light get a lighter rim instead.

import { hex, mix, shade, clamp, R, G, B, rgba } from "../core/util.js";

export const CELL = 64, FX = 32, FY = 58;
const LX = -0.55, LY = -0.83;                // direction toward the light, screen space (upper left)
const INK = hex("#140d18");

/** a 5-step hue-shifted ramp from one base color: deep, dark, mid, light, highlight */
export function ramp(base) {
  const c = hex(base);
  return [
    mix(shade(c, 0.42), "#140c28", 0.38),
    mix(shade(c, 0.68), "#251a44", 0.18),
    c,
    mix(shade(c, 1.2), "#fff0c8", 0.16),
    mix(shade(c, 1.42), "#fff6dc", 0.38),
  ];
}
const rampCache = new Map();
export const RAMP = (base) => { let r = rampCache.get(base); if (!r) rampCache.set(base, (r = ramp(base))); return r; };

// ------------------------------------------------------------------ canvas with facing-aware transforms
export class Canvas {
  constructor(facing = 1) {
    this.w = CELL; this.h = CELL; this.f = facing;
    this.d = new Uint32Array(CELL * CELL);
  }
  // model space: x forward (toward the face), y down, origin at the feet
  sx(mx) { return FX + mx * this.f; }
  sy(my) { return FY + my; }
  put(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (c && x >= 0 && y >= 0 && x < CELL && y < CELL) this.d[y * CELL + x] = hex(c); }
  get(x, y) { return x >= 0 && y >= 0 && x < CELL && y < CELL ? this.d[y * CELL + x] : 0; }
  /** light amount for a model-space normal */
  lit(nx, ny) { const l = Math.hypot(nx, ny) || 1; return ((nx / l) * this.f * LX + (ny / l) * LY); }
  tone(R5, lit, bias = 0) {
    const v = lit + bias;
    return v > 0.62 ? R5[4] : v > 0.24 ? R5[3] : v > -0.3 ? R5[2] : v > -0.7 ? R5[1] : R5[0];
  }
  /**
   * tapered capsule between model points a and b, radii ra, rb. fill(t, side, lit) may return a color to override
   * (bands, cuffs, boots); otherwise the ramp is toned by the cylinder normal.
   */
  limb(a, b, ra, rb, R5, opts = {}) {
    const x0 = this.sx(a[0]), y0 = this.sy(a[1]), x1 = this.sx(b[0]), y1 = this.sy(b[1]);
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
    const r = Math.max(ra, rb) + 1;
    const bias = opts.bias || 0;
    for (let py = Math.floor(Math.min(y0, y1) - r); py <= Math.max(y0, y1) + r; py++)
      for (let px = Math.floor(Math.min(x0, x1) - r); px <= Math.max(x0, x1) + r; px++) {
        const cx = px + 0.5, cy = py + 0.5;
        const t = clamp(((cx - x0) * dx + (cy - y0) * dy) / L2);
        const qx = x0 + dx * t, qy = y0 + dy * t, ex = cx - qx, ey = cy - qy;
        const d = Math.hypot(ex, ey), rr = ra + (rb - ra) * t;
        if (d > rr) continue;
        // screen-space normal of the cylinder at this pixel; back to model x for lit()
        const nx = (ex / (rr || 1)) * this.f, ny = ey / (rr || 1);
        let lv = this.lit(nx, ny);
        if (d < rr * 0.35) lv *= 0.4;                       // the core of a limb stays mid-tone
        const over = opts.fill && opts.fill(t, lv, d / rr);
        this.put(px, py, over || this.tone(R5, lv, bias));
      }
  }
  /** fill a model-space polygon with a toner(mx, my) -> color */
  poly(pts, toner) {
    const sp = pts.map(([x, y]) => [this.sx(x), this.sy(y)]);
    let y0 = Infinity, y1 = -Infinity;
    for (const p of sp) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let py = Math.floor(y0); py <= y1; py++) {
      const cy = py + 0.5, xs = [];
      for (let i = 0; i < sp.length; i++) {
        const [ax, ay] = sp[i], [bx, by] = sp[(i + 1) % sp.length];
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let px = Math.round(xs[k]); px < Math.round(xs[k + 1]); px++) {
          const mx = (px + 0.5 - FX) * this.f, my = py + 0.5 - FY;
          this.put(px, py, toner(mx, my));
        }
    }
  }
  /** a chain (hair lock, scarf tail, coat tail): strip of varying radius along points (model space) */
  strip(pts, r0, r1, R5, opts = {}) {
    for (let i = 0; i < pts.length - 1; i++) {
      const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
      this.limb(pts[i], pts[i + 1], r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1, R5, { ...opts, fill: opts.fill ? (t, lv, e) => opts.fill(t0 + (t1 - t0) * t, lv, e, i) : null });
    }
  }
  /** stamp an authored mask (rows of chars) at model point (ax, ay) = mask cell (ox, oy). map: char -> (lit, mx, my) => color */
  mask(rows, ox, oy, ax, ay, map, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const ch = rows[j][i];
      if (ch === "." || ch === " ") continue;
      const fn = map[ch];
      if (!fn) continue;
      const lx = i - ox, ly = j - oy;
      const mx = ax + lx * c - ly * s, my = ay + lx * s + ly * c;
      // normal of a round mass: from the mask's center outward
      const col = fn(this, lx, ly, i, j);
      if (col) this.put(this.sx(mx) - (this.f < 0 ? 1 : 0), this.sy(my), col);
    }
  }
  /** colored outline + rim: dark, hue-shifted edge outside; a lit rim inside on edges facing the light */
  finish(opts = {}) {
    const src = new Uint32Array(this.d), W = CELL;
    const op = (x, y) => x >= 0 && y >= 0 && x < W && y < W && src[y * W + x] >>> 24;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (src[i] >>> 24) continue;
      // pick the neighbor this edge belongs to (prefer the one below/behind for a grounded look)
      let n = 0;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (op(x + dx, y + dy)) { n = src[(y + dy) * W + x + dx]; break; }
      if (!n) continue;
      const k = opts.soft ? 0.5 : 0.62;
      this.d[i] = mix(mix(n, INK, k), "#2a1040", 0.12);
    }
    // rim light: opaque pixels whose upper-left neighbor is empty catch light
    if (opts.rim !== false) for (let y = 1; y < W; y++) for (let x = 1; x < W; x++) {
      const i = y * W + x;
      if (!(src[i] >>> 24)) continue;
      if (!op(x - 1, y - 1) && !op(x, y - 1) && op(x + 1, y) && op(x, y + 1)) this.d[i] = mix(src[i], "#fff2d0", 0.22);
    }
  }
}

// ------------------------------------------------------------------ geometry
/** two-bone IK: from root to target with bone lengths a, b; bend = +1 knee forward, -1 elbow back (model x). */
export function ik(root, target, a, b, bend) {
  let dx = target[0] - root[0], dy = target[1] - root[1];
  let d = Math.hypot(dx, dy);
  const max = a + b - 0.01;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  if (d < Math.abs(a - b) + 0.01) d = Math.abs(a - b) + 0.01;
  const ang = Math.atan2(dy, dx);
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const off = Math.acos(cosA) * -bend;
  const jx = root[0] + Math.cos(ang + off) * a, jy = root[1] + Math.sin(ang + off) * a;
  return [[jx, jy], [root[0] + dx, root[1] + dy]];
}
/** forward kinematics for an arm: angles from straight down, positive = swung forward */
export function fk(root, a1, len1, a2, len2) {
  const j = [root[0] + Math.sin(a1) * len1, root[1] + Math.cos(a1) * len1];
  const e = [j[0] + Math.sin(a1 + a2) * len2, j[1] + Math.cos(a1 + a2) * len2];
  return [j, e];
}
export const rot = (p, o, a) => { const c = Math.cos(a), s = Math.sin(a), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * c - y * s, o[1] + x * s + y * c]; };
export const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
