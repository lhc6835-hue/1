// Non-plant props and buildings, drawn in code. Each returns { buf, ax, ay, lights?, windows? }.
// Buildings are built like buildings: a stone footing, a timber frame, infill, eaves, a roof with real overhang.

import { ArtBuffer } from "../engine/art.js";
import { Rng, noise2, rand, clamp, mix, shade } from "../core/util.js";

const WOODR = ["#1e140e", "#33221a", "#4a3222", "#634430", "#7e5a3e", "#9a7450"];
const STONE = ["#22222a", "#34343e", "#4a4a54", "#62626c", "#7e7e88", "#9e9ea6"];

function plankWall(b, x0, y0, w, h, ramp, seed, vertical = true) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = vertical ? Math.floor(x / 4) : Math.floor(y / 4), seam = vertical ? x % 4 === 0 : y % 4 === 0;
    let k = seam ? 1 : 2 + (rand(p, seed) > 0.55 ? 1 : 0) + (noise2((x0 + x) * 0.4, (y0 + y) * 0.15, seed) > 0.7 ? -1 : 0);
    if (x === 0) k++; if (x === w - 1) k--;
    b.px(x0 + x, y0 + y, ramp[clamp(k, 0, ramp.length - 1)]);
  }
}
function plaster(b, x0, y0, w, h, base, seed) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = noise2((x0 + x) * 0.2, (y0 + y) * 0.2, seed);
    b.px(x0 + x, y0 + y, n > 0.7 ? shade(base, 0.9) : n < 0.2 ? mix(base, "#ffffff", 0.06) : base);
  }
}
function stoneFooting(b, x0, y0, w, h, seed) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const row = Math.floor(y / 4), off = row % 2 ? 3 : 0, bx = Math.floor((x + off) / 7);
    const mortar = y % 4 === 0 || (x + off) % 7 === 0;
    b.px(x0 + x, y0 + y, mortar ? STONE[0] : STONE[clamp(2 + (rand(bx, row, seed) > 0.6 ? 1 : 0) - (x > w - 3 ? 1 : 0), 0, 5)]);
  }
}
function roof(b, x0, x1, yEave, peak, ramp, style, seed) {
  // gable seen from the side: a sloped plane from eave to ridge; shingles or thatch texture
  const w = x1 - x0, cx = (x0 + x1) / 2;
  for (let x = x0; x <= x1; x++) {
    const t = Math.abs(x - cx) / (w / 2), top = Math.round(yEave - peak * (1 - t));
    for (let y = top; y <= yEave + 1; y++) {
      const v = y - top;
      let k;
      if (style === "thatch") k = 2 + (noise2(x * 0.9, y * 0.3, seed) > 0.55 ? 1 : 0) - (v > (yEave - top) - 2 ? 1 : 0);
      else { const row = Math.floor((y - top + (x > cx ? 0 : 0)) / 3), off = row % 2 ? 2 : 0; k = (y - top) % 3 === 0 || (x + off) % 5 === 0 ? 1 : 2 + (rand(Math.floor((x + off) / 5), row, seed) > 0.6 ? 1 : 0); }
      if (x < cx && v < 2) k += 1;           // lit ridge edge on the light side
      if (y >= yEave) k = 0;                 // eave shadow line
      b.px(x, y, ramp[clamp(k, 0, ramp.length - 1)]);
    }
  }
}
function window_(b, x, y, w, h, lit = false) {
  b.rect(x - 1, y - 1, w + 2, h + 2, WOODR[1]);
  b.rect(x, y, w, h, lit ? "#2a2418" : "#1a2026");
  for (let i = 0; i < w; i++) b.px(x + i, y + Math.floor(h / 2), WOODR[2]);
  b.vline(x + Math.floor(w / 2), y, y + h - 1, WOODR[2]);
  b.px(x, y, "#4a5a64"); b.hline(x - 1, x + w, y + h + 1, WOODR[4]);
  return { x: x + w / 2, y: y + h / 2, w, h };
}
function door(b, x, y, w, h, col = WOODR) {
  b.rect(x - 1, y - 1, w + 2, h + 1, col[1]);
  plankWall(b, x, y, w, h, col, 9);
  b.px(x + w - 2, y + Math.floor(h / 2), "#c8a44a");
  return { x: x + w / 2, y: y + h };
}

/** buildings. kind: house | inn | shop | smithy | herb | archive | cottage | hut */
export function building(kind, seed, pal) {
  const rng = new Rng(seed);
  const S = {
    house: { w: 64, h: 40, peak: 26, roof: "shingle", wall: "plaster" },
    cottage: { w: 54, h: 34, peak: 24, roof: "thatch", wall: "plaster" },
    inn: { w: 104, h: 66, peak: 32, roof: "shingle", wall: "plaster", floors: 2 },
    shop: { w: 72, h: 42, peak: 24, roof: "shingle", wall: "wood" },
    smithy: { w: 76, h: 38, peak: 20, roof: "shingle", wall: "stone" },
    herb: { w: 64, h: 40, peak: 26, roof: "thatch", wall: "wood" },
    archive: { w: 56, h: 84, peak: 30, roof: "shingle", wall: "stone" },
    hut: { w: 46, h: 30, peak: 20, roof: "thatch", wall: "wood" },
  }[kind];
  const W = S.w + 30, Hh = S.h + S.peak + 30;
  const b = new ArtBuffer(W, Hh);
  const x0 = 15, gy = Hh - 2, top = gy - S.h;
  const roofRamp = S.roof === "thatch" ? ["#2a2214", "#4a3c22", "#6a5630", "#8a7240", "#a88e54"] : kind === "smithy" ? ["#1c1c22", "#2c2c34", "#3e3e48", "#52525c", "#6a6a74"] : rng.chance(0.5) ? ["#2a1616", "#4a2420", "#66322a", "#824636", "#9a5a44"] : ["#1a2226", "#2a3a3e", "#3a5052", "#4e6866", "#64807a"];
  const lights = [], windows = [];
  // chimney behind roof
  if (kind !== "archive") { const cx = x0 + S.w * (rng.chance(0.5) ? 0.72 : 0.28); stoneFooting(b, cx, top - S.peak - 6, 7, S.peak + 4, seed + 3); b.rect(cx - 1, top - S.peak - 8, 9, 2, STONE[1]); }
  // walls
  stoneFooting(b, x0, gy - 6, S.w, 6, seed);
  const wallTop = top, wallH = S.h - 6;
  if (S.wall === "plaster") {
    plaster(b, x0, wallTop, S.w, wallH, rng.pick(["#a89878", "#b0a284", "#9c9080", "#a8987e"]), seed);
    // timber frame
    for (let x = x0; x < x0 + S.w; x += 16) b.rect(x, wallTop, 2, wallH, WOODR[2]);
    b.rect(x0, wallTop, S.w, 2, WOODR[2]); b.rect(x0, gy - 8, S.w, 2, WOODR[1]);
    if (S.floors === 2) b.rect(x0, wallTop + wallH / 2, S.w, 2, WOODR[2]);
    for (let x = x0; x + 16 < x0 + S.w; x += 32) b.line(x + 2, wallTop + 2, x + 16, wallTop + Math.min(14, wallH / 2 - 2), WOODR[2]);
  } else if (S.wall === "wood") plankWall(b, x0, wallTop, S.w, wallH, WOODR, seed);
  else stoneFooting(b, x0, wallTop, S.w, wallH, seed + 7);
  // shade the right side of the wall
  for (let y = wallTop; y < gy; y++) { b.over(x0 + S.w - 1, y, shade(b.get(x0 + S.w - 1, y), 0.7)); b.over(x0 + S.w - 2, y, shade(b.get(x0 + S.w - 2, y), 0.85)); }
  // roof
  if (kind === "archive") {
    roof(b, x0 - 6, x0 + S.w + 6, wallTop, S.peak, roofRamp, "shingle", seed);
    b.rect(x0 + S.w / 2 - 1, wallTop - S.peak - 8, 2, 8, "#5a5a64"); b.px(x0 + S.w / 2, wallTop - S.peak - 9, "#c8a44a");
  } else roof(b, x0 - 8, x0 + S.w + 8, wallTop, S.peak, roofRamp, S.roof, seed);
  // eave shadow on the wall
  for (let x = x0; x < x0 + S.w; x++) { b.over(x, wallTop + 2, shade(b.get(x, wallTop + 2), 0.65)); b.over(x, wallTop + 3, shade(b.get(x, wallTop + 3), 0.8)); }
  // door
  const dw = kind === "inn" ? 12 : 10, dh = 17, dx = Math.round(x0 + S.w * (kind === "smithy" ? 0.25 : 0.5) - dw / 2);
  const d = door(b, dx, gy - dh - 1, dw, dh);
  b.rect(dx - 2, gy - 1, dw + 4, 1, STONE[3]);
  // windows
  const wy = kind === "archive" ? [wallTop + 10, wallTop + 30, wallTop + 50] : S.floors === 2 ? [wallTop + 8, wallTop + wallH / 2 + 8] : [wallTop + 9];
  for (const y of wy) {
    for (let x = x0 + 6; x < x0 + S.w - 10; x += kind === "archive" ? 40 : 22) {
      if (Math.abs(x + 4 - (dx + dw / 2)) < 12 && y > gy - 26) continue;
      const wnd = window_(b, x, y, kind === "archive" ? 6 : 8, kind === "archive" ? 10 : 8, false);
      windows.push(wnd);
      if (kind === "herb") { b.rect(x - 1, y + 10, 10, 2, "#6a4a30"); b.px(x + 1, y + 9, "#5a8a40"); b.px(x + 4, y + 8, "#c86a88"); b.px(x + 6, y + 9, "#5a8a40"); }
    }
  }
  // kind details
  if (kind === "smithy") {
    // open forge on the right: an anvil, a glowing hearth
    const fx = x0 + S.w * 0.62;
    b.rect(fx, gy - 22, 22, 16, "#16110e");
    b.rect(fx + 2, gy - 12, 18, 6, STONE[1]); b.rect(fx + 4, gy - 14, 14, 3, "#e8783a"); b.hline(fx + 6, fx + 15, gy - 15, "#ffc070");
    lights.push({ x: fx + 11, y: gy - 14, r: 46, color: "#ff8a3a", k: 0.8, flicker: true });
    b.rect(fx - 14, gy - 8, 10, 3, "#3a3e46"); b.rect(fx - 11, gy - 5, 4, 5, "#2a2e34");
  }
  if (kind === "inn") { b.rect(dx + dw + 6, wallTop + wallH / 2 + 3, 16, 9, WOODR[3]); b.rect(dx + dw + 7, wallTop + wallH / 2 + 4, 14, 7, WOODR[4]); b.rect(dx + dw + 10, wallTop + wallH / 2 + 6, 8, 3, "#5a2a2a"); }
  if (kind === "shop") { for (let x = x0 + 4; x < x0 + S.w - 4; x++) for (let y = 0; y < 5; y++) b.px(x, wallTop + 4 + y, Math.floor(x / 5) % 2 ? "#7a3a3a" : "#c8bca4"); }
  return { buf: b, ax: x0 + S.w / 2, ay: gy + 1, door: { x: d.x - (x0 + S.w / 2), y: 0 }, lights, windows: windows.map((w) => ({ x: w.x - (x0 + S.w / 2), y: w.y - gy, w: w.w, h: w.h })), w: S.w };
}

export function smallProp(kind, seed, pal) {
  const rng = new Rng(seed);
  let b, ax, ay, lights = [];
  switch (kind) {
    case "bench": b = new ArtBuffer(22, 10); ax = 11; ay = 9;
      b.rect(1, 3, 20, 2, WOODR[4]); b.hline(1, 20, 3, WOODR[5]); b.rect(1, 5, 20, 1, WOODR[2]); b.rect(3, 6, 2, 4, WOODR[1]); b.rect(17, 6, 2, 4, WOODR[1]); b.rect(1, 0, 2, 3, WOODR[2]); b.rect(1, 0, 20, 1, WOODR[3]);
      break;
    case "lamp": b = new ArtBuffer(12, 34); ax = 6; ay = 33;
      b.rect(5, 6, 2, 28, "#2a2a30"); b.px(5, 6, "#4a4a54"); b.rect(3, 32, 6, 2, "#22222a"); b.rect(6, 4, 4, 2, "#2a2a30");
      b.rect(7, 6, 4, 6, "#3a3226"); b.rect(8, 7, 2, 4, "#f0c060"); b.px(8, 7, "#fff0c0");
      lights.push({ x: 3, y: -24, r: 52, color: "#ffb860", k: 0.9, night: true });
      break;
    case "sign": b = new ArtBuffer(18, 18); ax = 9; ay = 17;
      b.rect(8, 6, 2, 12, WOODR[2]); b.rect(1, 2, 16, 7, WOODR[3]); b.hline(1, 16, 2, WOODR[5]); b.hline(1, 16, 8, WOODR[1]);
      for (let i = 0; i < 4; i++) b.hline(3 + i * 3, 4 + i * 3, 5, WOODR[1]);
      break;
    case "board": b = new ArtBuffer(30, 26); ax = 15; ay = 25;
      b.rect(2, 4, 2, 22, WOODR[2]); b.rect(26, 4, 2, 22, WOODR[2]); b.rect(1, 2, 28, 16, WOODR[2]); b.rect(2, 3, 26, 14, "#6a5038");
      b.rect(0, 0, 30, 3, roofDark()); for (const [x, y, c] of [[4, 5, "#d8ccb0"], [12, 6, "#e8dcc0"], [19, 4, "#c8bca0"]]) { b.rect(x, y, 6, 8, c); b.px(x + 2, y, "#a83a3a"); b.hline(x + 1, x + 4, y + 3, "#8a8070"); b.hline(x + 1, x + 3, y + 5, "#8a8070"); }
      break;
    case "fence": b = new ArtBuffer(34, 14); ax = 17; ay = 13;
      for (let x = 2; x < 34; x += 10) b.rect(x, 2, 2, 12, WOODR[3]);
      b.rect(0, 5, 34, 2, WOODR[4]); b.rect(0, 9, 34, 2, WOODR[3]);
      break;
    case "well": b = new ArtBuffer(30, 34); ax = 15; ay = 33;
      stoneFooting(b, 4, 22, 22, 11, seed); b.rect(5, 4, 2, 18, WOODR[2]); b.rect(23, 4, 2, 18, WOODR[2]); b.rect(3, 2, 24, 3, WOODR[3]); b.hline(3, 26, 2, WOODR[5]); b.vline(15, 5, 14, "#6a5a40"); b.rect(13, 14, 4, 4, WOODR[3]);
      break;
    case "barrel": b = new ArtBuffer(12, 14); ax = 6; ay = 13;
      for (let y = 0; y < 13; y++) for (let x = 1; x < 11; x++) b.px(x, y, y === 2 || y === 10 ? "#3a3a40" : x < 4 ? WOODR[4] : x > 8 ? WOODR[2] : WOODR[3]);
      break;
    case "crate": b = new ArtBuffer(12, 12); ax = 6; ay = 11; b.rect(0, 1, 12, 11, WOODR[3]); b.rect(0, 1, 12, 1, WOODR[5]); b.line(1, 2, 10, 10, WOODR[2]); b.rect(0, 1, 1, 11, WOODR[4]); break;
    case "cart": b = new ArtBuffer(36, 20); ax = 18; ay = 19;
      b.rect(2, 6, 30, 8, WOODR[3]); b.hline(2, 31, 6, WOODR[5]); b.disc(9, 15, 4.5, WOODR[2]); b.disc(9, 15, 1.5, WOODR[4]); b.disc(26, 15, 4.5, WOODR[2]); b.disc(26, 15, 1.5, WOODR[4]); b.line(31, 9, 36, 12, WOODR[2]);
      for (let i = 0; i < 5; i++) b.disc(6 + i * 5, 5, 2.5, i % 2 ? "#a83a3a" : "#c8963a");
      break;
    case "hay": b = new ArtBuffer(18, 12); ax = 9; ay = 11; for (let y = 0; y < 11; y++) for (let x = 0; x < 18; x++) if ((x - 9) ** 2 / 81 + (y - 11) ** 2 / 121 < 1) b.px(x, y, noise2(x * 0.9, y * 0.3, 2) > 0.5 ? "#b0904a" : "#8a6e36"); break;
    case "campfire": b = new ArtBuffer(18, 8); ax = 9; ay = 7;
      for (let i = 0; i < 6; i++) b.disc(3 + i * 2.4, 6, 1.8, STONE[2 + (i % 2)]); b.line(4, 5, 14, 2, WOODR[2]); b.line(4, 2, 14, 5, WOODR[3]);
      lights.push({ x: 0, y: -6, r: 60, color: "#ff9a4a", k: 1, flicker: true, fire: true });
      break;
    case "tent": b = new ArtBuffer(40, 26); ax = 20; ay = 25;
      b.poly([[2, 25], [20, 2], [38, 25]], (x, y) => (x < 20 ? "#7a6a50" : "#5e5240")); b.poly([[14, 25], [20, 12], [26, 25]], "#1e1812"); b.line(20, 0, 20, 4, WOODR[2]);
      break;
    case "glyphstone": b = new ArtBuffer(16, 26); ax = 8; ay = 25;
      for (let y = 0; y < 25; y++) for (let x = 0; x < 16; x++) { const e = Math.abs(x - 7.5) > 6 - (y < 4 ? 4 - y : 0); if (!e) b.px(x, y, pal.ruin[clamp(3 + (x < 6 ? 1 : x > 11 ? -1 : 0) + (noise2(x * 0.5, y * 0.5, seed) > 0.7 ? -1 : 0), 0, 5)]); }
      for (const [x, y] of [[6, 7], [7, 8], [8, 7], [9, 8], [7, 10], [7, 11], [8, 12], [6, 14], [9, 14], [7, 16], [8, 16]]) b.px(x, y, "#2a3a3a");
      for (let i = 0; i < 6; i++) b.px(rng.int(1, 14), rng.int(16, 24), pal.moss[3]);
      break;
    case "pillar": { const h = 40 + (seed % 5) * 14; b = new ArtBuffer(20, h + 4); ax = 10; ay = h + 3;
      for (let y = 6; y < h; y++) for (let x = 3; x < 17; x++) { const fl = (x - 3) % 4 === 0; b.px(x, y, pal.ruin[clamp(3 + (x < 7 ? 1 : x > 13 ? -1 : 0) - (fl ? 1 : 0) + (noise2(x * 0.4, y * 0.2, seed) > 0.72 ? -1 : 0), 0, 5)]); }
      b.rect(1, h, 18, 4, pal.ruin[2]); b.hline(1, 18, h, pal.ruin[4]);
      // broken top
      for (let x = 3; x < 17; x++) { const t = Math.floor(noise2(x * 0.5, 0, seed) * 8); for (let y = 0; y < 6 + t; y++) b.erase(x, y); b.px(x, 6 + t, pal.ruin[4]); }
      for (let i = 0; i < 14; i++) { const x = rng.int(3, 16), y = rng.int(8, h - 2); b.px(x, y, pal.moss[rng.int(2, 3)]); }
      break; }
    case "arch": b = new ArtBuffer(80, 70); ax = 40; ay = 69;
      for (let y = 0; y < 70; y++) for (let x = 0; x < 80; x++) {
        const inner = (x - 40) ** 2 / 26 ** 2 + (y - 40) ** 2 / 32 ** 2 < 1 || (Math.abs(x - 40) < 26 && y > 40);
        const outer = Math.abs(x - 40) < 38 && y > 6;
        if (!outer || inner) continue;
        const row = Math.floor(y / 6), bx = Math.floor((x + (row % 2) * 5) / 10), mortar = y % 6 === 0 || (x + (row % 2) * 5) % 10 === 0;
        b.px(x, y, mortar ? pal.ruin[1] : pal.ruin[clamp(3 + (rand(bx, row) > 0.6 ? 1 : 0) - (x > 70 ? 1 : 0), 0, 5)]);
      }
      for (let x = 0; x < 80; x++) { const t = Math.floor(noise2(x * 0.15, 3, seed) * 12); for (let y = 0; y < 6 + t; y++) b.erase(x, y); }
      for (let i = 0; i < 40; i++) { const x = rng.int(2, 78), y = rng.int(6, 69); if (b.get(x, y) >>> 24) b.px(x, y, pal.moss[rng.int(1, 3)]); }
      break;
    case "statue": b = new ArtBuffer(26, 52); ax = 13; ay = 51;
      stoneFooting(b, 3, 42, 20, 9, seed);
      b.poly([[8, 42], [7, 20], [10, 12], [16, 12], [19, 20], [18, 42]], (x) => pal.ruin[x < 11 ? 4 : x > 15 ? 2 : 3]);
      b.disc(13, 8, 4, (dx) => pal.ruin[dx < 0 ? 4 : 3]); b.line(7, 20, 4, 30, pal.ruin[3]); b.line(19, 20, 22, 14, pal.ruin[2]);
      for (let x = 7; x < 19; x++) for (let y = 4; y < 42; y++) if (b.get(x, y) >>> 24 && noise2(x * 0.4, y * 0.3, seed) > 0.68) b.px(x, y, pal.moss[2]);
      break;
    case "waterwheel": b = new ArtBuffer(44, 44); ax = 22; ay = 43;
      b.ellipse(22, 22, 20, 20, (dx, dy) => (Math.abs(Math.hypot(dx, dy) - 0.9) < 0.1 || Math.abs(Math.atan2(dy, dx) % (Math.PI / 4)) < 0.08 ? WOODR[3] : 0)); b.disc(22, 22, 3, WOODR[2]);
      break;
    case "pot": b = new ArtBuffer(16, 14); ax = 8; ay = 13;
      b.line(2, 0, 2, 5, "#2a2a2a"); b.line(14, 0, 14, 5, "#2a2a2a"); b.hline(2, 14, 0, "#2a2a2a");
      b.ellipse(8, 8, 6, 5, (dx, dy) => (dx < -0.3 ? "#4a4a52" : "#2e2e34")); b.hline(3, 13, 4, "#6a6a72");
      lights.push({ x: 0, y: -2, r: 24, color: "#ff8a3a", k: 0.4, flicker: true });
      for (let i = 0; i < 4; i++) b.disc(3 + i * 3, 13, 1.5, "#e8783a");
      break;
    case "workbench": b = new ArtBuffer(30, 16); ax = 15; ay = 15;
      b.rect(0, 4, 30, 3, WOODR[4]); b.hline(0, 29, 4, WOODR[5]); b.rect(2, 7, 2, 9, WOODR[2]); b.rect(26, 7, 2, 9, WOODR[2]); b.rect(4, 11, 22, 1, WOODR[2]);
      b.rect(5, 2, 6, 2, "#6a7078"); b.line(14, 3, 20, 1, WOODR[3]); b.rect(22, 1, 4, 3, "#8a6a40");
      break;
    case "anvil": b = new ArtBuffer(16, 10); ax = 8; ay = 9; b.rect(1, 0, 14, 3, "#4a4e56"); b.hline(1, 14, 0, "#7a7e86"); b.rect(5, 3, 6, 3, "#3a3e46"); b.rect(3, 6, 10, 4, "#2e3238"); break;
    case "bed": b = new ArtBuffer(34, 14); ax = 17; ay = 13;
      b.rect(0, 2, 3, 12, WOODR[3]); b.rect(31, 5, 3, 9, WOODR[3]); b.rect(2, 6, 30, 4, "#d8d0c0"); b.rect(10, 5, 22, 5, "#6a3a4a"); b.hline(10, 31, 5, "#8a4a5a"); b.rect(3, 5, 6, 3, "#eee6d6"); b.rect(1, 10, 32, 2, WOODR[2]);
      break;
    case "shelf": b = new ArtBuffer(26, 32); ax = 13; ay = 31;
      b.rect(0, 0, 26, 32, WOODR[2]); b.rect(1, 1, 24, 30, "#1e140e");
      for (let s = 0; s < 4; s++) { b.rect(1, 8 + s * 8, 24, 1, WOODR[3]); for (let x = 2; x < 24; x += rng.int(2, 3)) { const h = rng.int(4, 6); b.rect(x, 8 + s * 8 - h, rng.int(1, 2), h, rng.pick(["#6a2a2a", "#2a3a5a", "#3a5a3a", "#8a6a3a", "#5a3a5a", "#a89a7a"])); } }
      break;
    case "table": b = new ArtBuffer(26, 12); ax = 13; ay = 11; b.rect(0, 2, 26, 2, WOODR[4]); b.hline(0, 25, 2, WOODR[5]); b.rect(2, 4, 2, 8, WOODR[2]); b.rect(22, 4, 2, 8, WOODR[2]); b.rect(9, 0, 3, 2, "#d0c8b8"); b.rect(15, 0, 4, 2, "#8a3a2a"); break;
    case "chair": b = new ArtBuffer(10, 16); ax = 5; ay = 15; b.rect(1, 0, 2, 16, WOODR[3]); b.rect(1, 8, 8, 2, WOODR[4]); b.rect(7, 10, 2, 6, WOODR[2]); break;
    case "counter": b = new ArtBuffer(44, 16); ax = 22; ay = 15; plankWall(b, 0, 3, 44, 13, WOODR, seed); b.rect(0, 1, 44, 3, WOODR[4]); b.hline(0, 43, 1, WOODR[5]); for (let i = 0; i < 5; i++) b.rect(4 + i * 8, -0 + 0, 3, 1, rng.pick(["#c8a44a", "#8a3a3a", "#5a8a5a"])); break;
    case "hearth": b = new ArtBuffer(34, 40); ax = 17; ay = 39;
      stoneFooting(b, 0, 0, 34, 40, seed); b.rect(7, 22, 20, 17, "#120c0a"); for (let i = 0; i < 4; i++) b.disc(11 + i * 4, 36, 2.5, i % 2 ? "#e8783a" : "#ffb050"); b.rect(-0, 18, 34, 3, WOODR[3]);
      lights.push({ x: 0, y: -8, r: 70, color: "#ff9040", k: 0.9, flicker: true, fire: true });
      break;
    case "rug": b = new ArtBuffer(40, 3); ax = 20; ay = 2; for (let x = 0; x < 40; x++) for (let y = 0; y < 3; y++) b.px(x, y, (x + y) % 6 < 3 ? "#7a3a3a" : "#a8863a"); break;
    case "plantpot": b = new ArtBuffer(12, 16); ax = 6; ay = 15; b.rect(2, 10, 8, 6, "#8a4a30"); b.hline(1, 10, 10, "#a85a3a"); for (let i = 0; i < 7; i++) b.line(6, 10, 6 + rng.int(-5, 5), rng.int(1, 6), pal.leaf[rng.int(3, 5)]); break;
    case "lanternpost": b = new ArtBuffer(8, 20); ax = 4; ay = 19; b.rect(3, 6, 2, 14, WOODR[2]); b.rect(1, 0, 6, 7, "#3a3226"); b.rect(2, 1, 4, 5, "#f0c060"); lights.push({ x: 0, y: -16, r: 40, color: "#ffb860", k: 0.8, night: true }); break;
    case "candle": b = new ArtBuffer(4, 8); ax = 2; ay = 7; b.rect(1, 3, 2, 5, "#e8e0c8"); b.px(1, 1, "#ffd070"); b.px(1, 2, "#ffb040"); lights.push({ x: 0, y: -6, r: 22, color: "#ffb860", k: 0.6, flicker: true }); break;
    case "trophy": b = new ArtBuffer(14, 12); ax = 7; ay = 11; b.rect(0, 0, 14, 10, WOODR[3]); b.rect(1, 1, 12, 8, "#2a2018"); b.ellipse(7, 5, 5, 2, "#8aa8b8"); b.px(3, 5, "#1a1a1a"); b.rect(5, 10, 4, 2, WOODR[2]); break;
    case "painting": b = new ArtBuffer(20, 14); ax = 10; ay = 13; b.rect(0, 0, 20, 14, "#8a6a3a"); b.rect(1, 1, 18, 12, "#4a6a7a"); b.rect(1, 8, 18, 5, "#3a5a3a"); b.disc(14, 4, 2, "#e8d8a0"); break;
    case "dresser": b = new ArtBuffer(22, 18); ax = 11; ay = 17; b.rect(0, 0, 22, 18, WOODR[3]); for (let i = 0; i < 3; i++) { b.rect(2, 2 + i * 5, 18, 4, WOODR[4]); b.px(10, 4 + i * 5, "#c8a44a"); } break;
    case "flowerbox": b = new ArtBuffer(18, 10); ax = 9; ay = 9; b.rect(0, 5, 18, 5, WOODR[3]); for (let i = 0; i < 6; i++) { b.px(2 + i * 3, 4, pal.leaf[4]); b.px(2 + i * 3, 3, rng.pick(["#c86a88", "#d8c060", "#e2ddd0", "#8a7ac0"])); } break;
    case "drying": b = new ArtBuffer(30, 24); ax = 15; ay = 23; b.rect(2, 0, 2, 24, WOODR[2]); b.rect(26, 0, 2, 24, WOODR[2]); b.hline(2, 27, 2, "#8a7a60"); for (let i = 0; i < 6; i++) { const x = 6 + i * 3.5; b.vline(x, 3, 8 + rng.int(0, 3), pal.leaf[rng.int(2, 4)]); b.px(x, 3, "#c8963a"); } break;
    default: b = new ArtBuffer(4, 4); ax = 2; ay = 3; b.rect(0, 0, 4, 4, "#ff00ff");
  }
  return { buf: b, ax, ay, lights };
}
function roofDark() { return "#3a2420"; }
