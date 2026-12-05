// Small shared helpers: math, seeded randomness, color numbers for procedural pixel art.

export const W = 480, H = 270, TILE = 8;
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => (b === a ? 0 : (x - a) / (b - a));
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
export const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
export const wrap = (x, m) => ((x % m) + m) % m;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

// ---- deterministic randomness
export function hash(...ns) {
  let h = 2166136261 >>> 0;
  for (const n of ns) {
    let v = typeof n === "string" ? [...n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) : Math.floor(n * 1000003) | 0;
    h ^= v; h = Math.imul(h, 16777619);
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  }
  return h >>> 0;
}
export const rand = (...ns) => hash(...ns) / 4294967296;
export class Rng {
  constructor(seed = 1) { this.s = (hash(seed) || 1) >>> 0; }
  next() { let x = this.s; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; this.s = x; return x / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
  weighted(list) { // [[item, weight], ...]
    const tot = list.reduce((a, [, w]) => a + w, 0); let r = this.next() * tot;
    for (const [it, w] of list) { if ((r -= w) <= 0) return it; }
    return list[list.length - 1][0];
  }
}
// value noise
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(rand(i, seed), rand(i + 1, seed), u);
}
export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = rand(ix, iy, seed), b = rand(ix + 1, iy, seed), c = rand(ix, iy + 1, seed), d = rand(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
export function fbm(x, y, seed = 0, oct = 3) {
  let v = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += a * noise2(x * f, y * f, seed + i * 17); n += a; a *= 0.5; f *= 2; }
  return v / n;
}

// ---- colors: 32-bit numbers laid out like ImageData bytes (same as pixelfx)
export const rgba = (r, g, b, a = 255) => ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
export const R = (c) => c & 255, G = (c) => (c >>> 8) & 255, B = (c) => (c >>> 16) & 255, A = (c) => (c >>> 24) & 255;
const hexCache = new Map();
export function hex(h) {
  if (typeof h === "number") return h;
  let v = hexCache.get(h);
  if (v !== undefined) return v;
  let s = h.replace("#", "");
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  const n = parseInt(s.slice(0, 6), 16);
  v = rgba((n >> 16) & 255, (n >> 8) & 255, n & 255, s.length === 8 ? parseInt(s.slice(6), 16) : 255);
  hexCache.set(h, v);
  return v;
}
export const css = (c) => `rgb(${R(c)},${G(c)},${B(c)})`;
export const cssA = (c, a) => `rgba(${R(c)},${G(c)},${B(c)},${a})`;
export function mix(a, b, t) {
  a = hex(a); b = hex(b); t = clamp(t);
  return rgba(R(a) + (R(b) - R(a)) * t, G(a) + (G(b) - G(a)) * t, B(a) + (B(b) - B(a)) * t, A(a) + (A(b) - A(a)) * t);
}
export const shade = (c, k) => { c = hex(c); return rgba(Math.min(255, R(c) * k), Math.min(255, G(c) * k), Math.min(255, B(c) * k), A(c)); };
export const toHex = (c) => "#" + [R(c), G(c), B(c)].map((v) => v.toString(16).padStart(2, "0")).join("");
/** pick a ramp step (no blending — pixel art picks a color) */
export const step = (ramp, t) => ramp[clamp(Math.floor(t * ramp.length), 0, ramp.length - 1)];

// 4x4 Bayer for ordered dither
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const dither = (x, y, a) => a > BAYER[((y & 3) << 2) | (x & 3)];

export function makeCanvas(w, h) {
  const c = typeof OffscreenCanvas !== "undefined" && !globalThis.__noOffscreen ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}
