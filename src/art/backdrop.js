// Parallax backdrops: several depth layers per biome, each pre-rendered for the whole area.
// Distant layers are pulled toward the haze color (aerial perspective); near layers stay dark and detailed.

import { ArtBuffer } from "../engine/art.js";
import { W, H, TILE, Rng, noise1, noise2, fbm, clamp, mix, shade, hex, rand } from "../core/util.js";
import { growTree, growGiant } from "./flora.js";

const HAZE = {
  forest: "#8aa4a4", village: "#a4b0a4", ravine: "#93acb4", ruins: "#9aa0a4", glade: "#8cb4b0", cave: "#141320", interior: "#000000",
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
  // 1. mountains
  add(0.06, (b, lw, lh, hz) => {
    ridge(b, hz - 40, 70, 0.006, seed, mix("#5e7684", haze, 0.45), mix("#8aa0aa", haze, 0.4), pal.snow || biome === "ravine");
    ridge(b, hz - 10, 50, 0.01, seed + 5, mix("#4e6670", haze, 0.3), mix("#76909a", haze, 0.3), pal.snow);
  });
  // 2. far forest / cliffs / towers
  add(0.16, (b, lw, lh, hz) => {
    if (biome === "ravine") ridge(b, hz + 10, 90, 0.008, seed + 9, mix("#3c5058", haze, 0.35), mix("#60767c", haze, 0.3), pal.snow);
    if (biome === "ruins") {
      const rng = new Rng(seed + 3);
      for (let i = 0; i < lw / 120; i++) { const x = rng.range(0, lw), tw = rng.range(14, 26), th = rng.range(60, 130); b.rect(x, hz - th, tw, th + 40, mix("#4a5258", haze, 0.45)); for (let k = 0; k < tw; k += 4) b.rect(x + k, hz - th - 4, 2, 4, mix("#4a5258", haze, 0.45)); if (rng.chance(0.6)) b.poly([[x + tw * 0.4, hz - th], [x + tw, hz - th - rng.range(5, 30)], [x + tw, hz - th]], 0); }
    }
    treeline(b, hz + 6, seed + 11, mix(pal.leaf[1], haze, 0.55), mix(pal.leaf[3], haze, 0.5), 1, biome === "ravine" ? 0.7 : 0.35);
  });
  // 3. mid trees
  add(0.34, (b, lw, lh, hz) => {
    const rng = new Rng(seed + 21);
    const gnd = hz + 34;
    for (let x = rng.range(0, 30); x < lw + 40; x += rng.range(28, 60)) {
      const sp = biome === "ravine" ? rng.pick(["pine", "pine", "oak", "birch"]) : rng.pick(["oak", "oak", "pine", "birch"]);
      const t = growTree({ species: sp, h: rng.range(70, 110), seed: rng.int(1, 1e5), pal });
      tintBuf(t.buf, haze, 0.38);
      b.stamp(t.buf, Math.round(x - t.ax), Math.round(gnd - t.ay));
    }
    for (let y = gnd; y < lh; y++) for (let x = 0; x < lw; x++) b.px(x, y, mix(pal.leaf[1], haze, 0.4));
    for (let x = 0; x < lw; x++) { const h = Math.floor(noise1(x * 0.15, 4) * 5); for (let y = 0; y < h; y++) b.px(x, gnd - y, mix(pal.grass[1], haze, 0.4)); }
  });
  // 4. near trees (big dark trunks, part of the forest around you)
  if (biome !== "village" || true) add(0.62, (b, lw, lh, hz) => {
    const rng = new Rng(seed + 31);
    const gnd = hz + 70;
    for (let x = rng.range(0, 60); x < lw + 60; x += rng.range(biome === "village" ? 120 : 70, biome === "village" ? 220 : 140)) {
      if (rng.chance(0.25) && biome !== "village") {
        const g = growGiant({ seed: rng.int(1, 1e5), pal, h: gnd + 20, w: rng.range(26, 40) });
        tintBuf(g.buf, haze, 0.2, 0.75);
        b.stamp(g.buf, Math.round(x - g.ax), Math.round(gnd - g.ay));
      } else {
        const t = growTree({ species: rng.pick(["oak", "oak", "pine", "willow"]), h: rng.range(130, 190), seed: rng.int(1, 1e5), pal });
        tintBuf(t.buf, haze, 0.2, 0.72);
        b.stamp(t.buf, Math.round(x - t.ax), Math.round(gnd - t.ay));
      }
    }
    for (let y = gnd; y < lh; y++) for (let x = 0; x < lw; x++) b.px(x, y, shade(mix(pal.leaf[0], haze, 0.15), 0.8));
  }, { fogAfter: true });
  return layers;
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
