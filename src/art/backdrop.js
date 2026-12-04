// Parallax backdrops: several depth layers per biome, each pre-rendered for the whole area.
// Distant layers are pulled toward the haze color (aerial perspective); near layers stay dark and detailed.

import { ArtBuffer } from "../engine/art.js";
import { W, H, TILE, Rng, noise1, noise2, fbm, clamp, mix, shade, hex, rand } from "../core/util.js";
import { growTree, growGiant } from "./flora.js";
import { growTree2, flattenTree } from "./trees.js";

const HAZE = {
  forest: "#9fb8b0", village: "#a4b0a4", ravine: "#93acb4", ruins: "#9aa0a4", glade: "#9cc0b4", cave: "#141320", interior: "#000000",
};

function layerSize(data, f) {
  const mw = data.w * TILE, mh = data.h * TILE;
  return [Math.ceil(Math.max(0, mw - W) * f) + W, Math.ceil(Math.max(0, mh - H) * f) + H];
}

/** baseline: where this layer's "ground" sits, so it lines up with the playfield horizon */
function horizon(data, f, lh) {
  // average playfield ground in screen space when the camera is centered vertically on it
  return lh - Math.round(H * 0.28) - Math.round((1 - f) * 18);
}

function ridge(buf, base, amp, freq, seed, col, lit, snow) {
  for (let x = 0; x < buf.w; x++) {
    const h = fbm(x * freq, 0.5, seed, 4) * amp + noise1(x * freq * 6, seed + 3) * amp * 0.08;
    const top = Math.round(base - h);
    const slope = fbm((x + 1) * freq, 0.5, seed, 4) - fbm((x - 1) * freq, 0.5, seed, 4);
    for (let y = Math.max(0, top); y < buf.h; y++) {
      let c = y - top < 2 ? lit : col;
      if (slope > 0 && y - top < 40 && noise2(x * 0.05, y * 0.08, seed) > 0.45) c = mix(col, lit, 0.35);
      if (snow && y - top < 6 + noise1(x * 0.2, seed) * 6 && h > amp * 0.55) c = mix("#e8eef4", col, 0.25);
      buf.px(x, y, c);
    }
  }
}

function treeline(buf, base, seed, col, light, density = 1, pines = 0.4) {
  const rng = new Rng(seed);
  for (let x = -10; x < buf.w + 10; x += Math.max(2, Math.round(rng.range(4, 9) / density))) {
    const pine = rng.chance(pines);
    const h = rng.range(14, 34);
    if (pine) {
      for (let y = 0; y < h; y++) { const wd = (y / h) * h * 0.28 + 1; for (let k = -wd; k <= wd; k++) buf.px(x + k, base - h + y, k < -wd * 0.4 && y < h * 0.7 ? light : col); }
    } else {
      const r = rng.range(5, 11);
      buf.disc(x, base - h + r, r, (dx, dy) => (dx < -0.2 && dy < -0.1 ? light : col));
    }
  }
  for (let y = base; y < buf.h; y++) for (let x = 0; x < buf.w; x++) buf.px(x, y, col);
}

function tintBuf(b, haze, k, dark = 1) {
  const hz = hex(haze);
  b.tint((c) => shade(mix(c, hz, k), dark));
}

const BAYER2 = [0, 0.5, 0.75, 0.25];
export function makeBackdrop(data, pal, seed = 7) {
  const biome = data.biome;
  if (biome === "interior") return [];
  const haze = HAZE[biome] || HAZE.forest;
  const layers = [];
  const add = (f, build, opts = {}) => {
    const [lw, lh] = layerSize(data, f);
    const b = new ArtBuffer(lw, lh);
    build(b, lw, lh, horizon(data, f, lh));
    layers.push({ f, canvas: b.toCanvas(), w: lw, h: lh, ...opts });
  };
  const sky = biome !== "cave";
  if (biome === "cave") {
    // stalactite curtains and pillars at two depths
    for (const [f, col, lit, n] of [[0.25, "#16141f", "#211e2c", 14], [0.55, "#0f0e16", "#1a1824", 9]]) add(f, (b, lw, lh) => {
      const rng = new Rng(seed + f * 100);
      for (let x = 0; x < lw; x++) { const h = 20 + fbm(x * 0.02, f, seed, 3) * 70; for (let y = 0; y < h; y++) b.px(x, y, y > h - 2 ? lit : col); const g = 14 + fbm(x * 0.03, f + 3, seed, 3) * 60; for (let y = lh - g; y < lh; y++) b.px(x, y, y < lh - g + 2 ? lit : col); }
      for (let i = 0; i < n * lw / 480; i++) { const x = rng.range(0, lw), L = rng.range(20, 90), wd = rng.range(2, 6); for (let y = 0; y < L; y++) { const ww = wd * (1 - y / L); for (let k = -ww; k <= ww; k++) b.px(x + k, 40 + y, k < 0 ? lit : col); } }
      for (let i = 0; i < n * lw / 900; i++) { const x = rng.range(0, lw), ww = rng.range(6, 16); for (let y = 0; y < lh; y++) { const k2 = ww * (0.7 + 0.3 * Math.sin(y * 0.05 + i)); for (let k = -k2; k <= k2; k++) b.px(x + k, y, k < -k2 * 0.5 ? lit : col); } }
    });
    return layers;
  }
  // ---- v2: atmospheric layers. Each step toward the viewer: less haze, more contrast, more detail.
  const hz0 = mix(haze, "#e8eee0", 0.25);                 // the bright haze near the horizon
  // 1. far ranges: ridged peaks, sunlit left faces, mist pooling in the valleys between ranges
  add(0.04, (b, lw, lh, hz) => {
    range(b, hz - 92, 78, 0.0045, seed, mix("#5c7486", hz0, 0.72), mix("#c8d4d4", hz0, 0.55), 0.85, pal.snow);
    mistBand(b, hz - 40, 26, hz0, 0.55, seed);
    range(b, hz - 52, 60, 0.0075, seed + 5, mix("#4c6878", hz0, 0.58), mix("#a8bcbc", hz0, 0.45), 0.7, pal.snow);
    mistBand(b, hz - 8, 30, hz0, 0.6, seed + 1);
  });
  // 2. the valley: rolling hills furred with tiny crowns, conifer spires poking out
  add(0.1, (b, lw, lh, hz) => {
    hillForest(b, hz - 4, 34, 0.006, seed + 9, mix(pal.leaf[2], hz0, 0.62), mix(pal.leaf[4], hz0, 0.5), mix(pal.leaf[1], hz0, 0.66), 3, 0.5);
    mistBand(b, hz + 18, 24, hz0, 0.55, seed + 2);
    hillForest(b, hz + 22, 26, 0.009, seed + 13, mix(pal.leaf[2], hz0, 0.48), mix(pal.leaf[4], hz0, 0.38), mix(pal.leaf[1], hz0, 0.54), 4, 0.35);
    mistBand(b, hz + 40, 30, hz0, 0.5, seed + 3);
  });
  // 3. far forest: real (small) trees, trunks readable, crowns simplified by distance
  add(0.2, (b, lw, lh, hz) => {
    const rng = new Rng(seed + 21), gnd = hz + 46;
    const types = biome === "ravine" ? ["conifer", "conifer", "slender", "spread"] : ["spread", "conifer", "slender", "spread", "vined", "conifer"];
    for (let x = rng.range(-20, 20); x < lw + 40; x += rng.range(16, 44)) {
      const t = growTree2({ type: rng.pick(types), h: rng.range(70, 120), seed: rng.int(1, 1e5), pal });
      const fb = flattenTree(t);
      tintBuf(fb, hz0, 0.5, 0.97);
      b.stamp(fb, Math.round(x - t.ax), Math.round(gnd - t.ay + rng.range(0, 8)));
    }
    groundBand(b, gnd, mix(pal.leaf[1], hz0, 0.5), mix(pal.grass[2], hz0, 0.45), seed);
    mistBand(b, gnd - 6, 22, hz0, 0.4, seed + 4);
  });
  // 4. mid forest: big trees close enough to see bark, darker and cooler than the playfield
  add(0.42, (b, lw, lh, hz) => {
    const rng = new Rng(seed + 31), gnd = hz + 74;
    const types = biome === "village" ? ["spread", "blossom", "slender"] : ["ancient", "spread", "conifer", "vined", "rooted", "slender", "spread", "conifer"];
    for (let x = rng.range(0, 60); x < lw + 60; x += rng.range(biome === "village" ? 110 : 54, biome === "village" ? 200 : 120)) {
      const type = rng.pick(types);
      // the opening frame of the forest leaves the right side open so the valley can be seen past the path
      if (data.opening && x > data.opening[0] && x < data.opening[1]) continue;
      const t = growTree2({ type, h: type === "ancient" ? rng.range(220, 280) : rng.range(140, 200), seed: rng.int(1, 1e5), pal });
      const fb = flattenTree(t);
      tintBuf(fb, mix(hz0, "#4a6a6a", 0.35), 0.46, 0.86);
      b.stamp(fb, Math.round(x - t.ax), Math.round(gnd - t.ay));
    }
    groundBand(b, gnd, shade(mix(pal.leaf[1], hz0, 0.22), 0.78), shade(mix(pal.grass[3], hz0, 0.2), 0.8), seed + 7);
  }, { fogAfter: true });
  return layers;
}

// ridged mountain range: sharp crests, the face toward the sun lit, the other side in haze-blue shadow
function range(buf, base, amp, freq, seed, col, lit, sharp, snow) {
  const hAt = (x) => { const r = 1 - Math.abs(fbm(x * freq, 0.3, seed, 4) * 2 - 1); return (r ** (1 + sharp)) * amp + fbm(x * freq * 0.4, 0.8, seed + 1, 2) * amp * 0.6; };
  const Wb = buf.w, h = new Float32Array(Wb);
  for (let x = 0; x < Wb; x++) h[x] = hAt(x);
  // peaks and the valleys between them
  const peaks = [], vals = [0];
  for (let x = 3; x < Wb - 3; x++) {
    if (h[x] >= h[x - 1] && h[x] > h[x + 1] && h[x] >= h[x - 3] && h[x] >= h[x + 3]) peaks.push(x);
    if (h[x] <= h[x - 1] && h[x] < h[x + 1] && h[x] <= h[x - 3] && h[x] <= h[x + 3]) vals.push(x);
  }
  vals.push(Wb - 1);
  // each peak owns the slope between its valleys: the sun side (left) is lit down to a spur line that runs from the
  // summit down and outward; the far side is in shade. Valley seams slant too, so no edge is vertical.
  const spurAt = (p, y) => p + (y - (base - h[p])) * (0.3 + rand(p, seed) * 0.35) + noise1(y * 0.07 + p, seed + 2) * 5;
  const seamAt = (v, y) => v + (y - (base - h[v])) * (0.35 + rand(v, seed + 1) * 0.3) + noise1(y * 0.05 + v, seed + 3) * 4;
  for (let x = 0; x < Wb; x++) {
    const top = Math.round(base - h[x]);
    for (let y = Math.max(0, top); y < buf.h; y++) {
      const dy = y - top;
      // which peak's slope is this pixel on (valley seams lean, so look them up per row)
      let vi = 0; while (vi < vals.length - 1 && x >= seamAt(vals[vi + 1], y)) vi++;
      const p = peaks.find((q) => q > vals[vi] - 2 && q < (vals[vi + 1] ?? Wb) + 2);
      let sunny = p !== undefined ? x < spurAt(p, y) : h[Math.min(Wb - 1, x + 2)] > h[Math.max(0, x - 2)];
      // light and shade are strongest under the crest and dissolve into haze lower down (dithered, so no hard line)
      const fade = clamp((dy - 4) / (34 + noise1(x * 0.03, seed + 6) * 30)), fd = fade + (BAYER2[(y & 1) * 2 + (x & 1)] - 0.5) * 0.25;
      let c = fd > 0.85 ? mix(col, lit, 0.2) : sunny ? mix(col, lit, fd > 0.5 ? 0.42 : 0.62) : mix(col, "#3e5468", fd > 0.5 ? 0.05 : 0.12);
      if (dy < 1) c = mix(c, lit, 0.5);
      if (snow && dy < 4 + noise1(x * 0.3, seed) * 5 && h[x] > amp * 0.6) c = mix("#eef2f6", c, 0.3);
      buf.px(x, y, c);
    }
  }
}
// soft horizontal mist: dithered alpha falloff top and bottom, drifting thickness
function mistBand(buf, y0, thick, col, a, seed) {
  for (let x = 0; x < buf.w; x++) {
    const th = thick * (0.6 + 0.6 * noise1(x * 0.012, seed));
    for (let y = Math.floor(y0 - th); y < y0 + th; y++) {
      const t = 1 - Math.abs(y - y0) / th;
      if (t <= 0) continue;
      buf.blend(x, y, col, a * t * t);
    }
  }
}
// hills covered in a carpet of tiny crowns, each lit on its upper left; conifer spires break the line
function hillForest(buf, base, amp, freq, seed, col, lit, dark, crownR, pines) {
  const rng = new Rng(seed);
  const hAt = (x) => fbm(x * freq, 0.1, seed, 3) * amp;
  // body
  for (let x = 0; x < buf.w; x++) { const top = Math.round(base - hAt(x)); for (let y = top; y < buf.h; y++) buf.px(x, y, y - top > 10 ? dark : col); }
  // crowns along and inside the top
  for (let x = -6; x < buf.w + 6; x += rng.range(1.5, crownR * 1.6)) {
    const top = base - hAt(x);
    for (let layer = 0; layer < 3; layer++) {
      const cy = top + layer * crownR * 1.4 + rng.range(-1, 2), r = crownR * rng.range(0.7, 1.3) * (1 - layer * 0.15);
      if (rng.chance(pines) && layer === 0) {
        const h = r * rng.range(2.5, 4.2);
        for (let k = 0; k < h; k++) { const w = (k / h) * r * 0.9; for (let i = -w; i <= w; i++) buf.px(x + i, cy - h + k + r * 0.6, i < -w * 0.3 ? lit : layer ? dark : col); }
        continue;
      }
      buf.disc(x, cy, r, (dx, dy) => (dx + dy < -0.6 ? lit : dx + dy > 0.7 ? dark : layer ? mix(col, dark, 0.5) : col));
    }
  }
}
function groundBand(buf, gnd, col, grass, seed) {
  for (let x = 0; x < buf.w; x++) {
    const bump = Math.floor(noise1(x * 0.05, seed) * 4 + noise1(x * 0.4, seed + 1) * 2);
    for (let y = gnd - bump; y < buf.h; y++) buf.px(x, y, y - (gnd - bump) < 2 ? grass : col);
  }
}

/** soft cloud sprites (several shapes), drifted live */
export function makeClouds(seed = 3) {
  const out = [];
  const rng = new Rng(seed);
  for (let i = 0; i < 6; i++) {
    const w = Math.round(rng.range(60, 140)), h = Math.round(w * rng.range(0.22, 0.32)), b = new ArtBuffer(w, h + 4);
    for (let k = 0; k < 7; k++) {
      const cx = rng.range(w * 0.15, w * 0.85), r = rng.range(h * 0.35, h * 0.6), cy = h - r * 0.7;
      b.disc(cx, cy, r, (dx, dy) => (dy < -0.3 && dx < 0.3 ? "#ffffff" : dy > 0.4 ? "#c8d0dc" : "#e8ecf2"));
    }
    for (let x = 0; x < w; x++) for (let y = h - 1; y < h + 4; y++) b.erase(x, y);
    out.push(b.toCanvas());
  }
  return out;
}
