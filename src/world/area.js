// Area runtime: builds and caches all art for one map (terrain, backdrop, props), then draws its layers.
// Static art is baked into chunk canvases; living things (grass, water, falls, light, fog) are drawn per frame.

import { W, H, TILE, Rng, rand, noise1, noise2, clamp, mix, shade, hex, css, cssA, makeCanvas, lerp } from "../core/util.js";
import { ArtBuffer, lightSprite } from "../engine/art.js";
import { seasonPal, biomePal } from "../art/palette.js";
import { renderTerrain, CHUNK } from "../art/terrain.js";
import { makeBackdrop, makeClouds } from "../art/backdrop.js";
import { growTree, growGiant, growBush, growFern, growRock, growLog, growStump, growMushrooms, grassTuft, flowerPatch } from "../art/flora.js";
import { building, smallProp } from "../art/props.js";
import { growTree2, growBough } from "../art/trees.js";
import { grassClump, fernPlant, flowerPlant, FLOWER_KINDS, mushroomCluster, litter, shrub } from "../art/groundcover.js";
import { buildSunlight, Motes } from "./sunlight.js";
import { Atmosphere, tintCrop } from "./atmosphere.js";
import { gustAt } from "../time/clock.js";
import { Ambient } from "./ambient.js";
import { T } from "./tiles.js";
import { M } from "./builder.js";

const FLORA = new Set(["tree", "giant", "bush", "berrybush", "fern", "rock", "log", "stump", "mushrooms", "flowers"]);

export class Area {
  constructor(data, season, seed = 1) {
    this.data = data;
    this.map = data.tiles;
    this.season = season;
    this.pal = biomePal(seasonPal(season), data.biome);
    this.Wpx = data.w * TILE; this.Hpx = data.h * TILE;
    const t0 = performance.now();
    this.terrain = renderTerrain(data, this.pal);
    this.backdrop = makeBackdrop(data, this.pal, seed + data.w);
    this.clouds = data.biome === "cave" || data.interior ? [] : makeClouds(seed);
    this.lights = [...data.lights];
    this.buildings = [];
    this.bakeDecor();
    this.makeFront();
    this.makeRays();
    this.sun = null;
    if (!data.interior && data.biome !== "cave") { const t1 = performance.now(); this.sun = buildSunlight(this); this.motes = new Motes(this.sun); this.ambient = new Ambient(this); this.atmos = new Atmosphere(this); this.sunTime = performance.now() - t1; }
    this.autoDecorate();
    this.buildTime = performance.now() - t0;
  }

  // ---- static decor: back (behind terrain) and mid (on the ground, behind characters)
  sprite(p) {
    const pal = this.pal, s = (p.seed ?? Math.round(p.x * 7.3)) | 0;
    switch (p.kind) {
      case "tree": return growTree({ species: p.species || "oak", h: p.h, seed: s, pal, blossom: this.season === "spring" && p.blossom !== false && rand(s) > 0.6, thick: p.thick });
      case "giant": return growGiant({ seed: s, pal, h: p.h || p.y + 40, w: p.w || 44 });
      case "bush": return shrub(s, pal, p.w || 18, false);
      case "berrybush": return shrub(s, pal, p.w || 18, true);
      case "fern": { const f = fernPlant(s, pal, 1); return { buf: f.frames[1], ax: f.ax, ay: f.ay }; }
      case "rock": return growRock(s, pal, p.w || 14, p.h || 9, p.mossy !== false);
      case "log": return growLog(s, pal, p.len || 40);
      case "stump": return growStump(s, pal);
      case "mushrooms": { if (p.variant === "glow") return growMushrooms(s, "glow"); const m = mushroomCluster(s, p.variant === "red" ? "red" : "brown"); return { buf: m.frames[0], ax: m.ax, ay: m.ay }; }
      case "flowers": { const f = flowerPlant(s, pal, FLOWER_KINDS[s % FLOWER_KINDS.length]); return { buf: f.frames[1], ax: f.ax, ay: f.ay }; }
      case "building": return building(p.type, s, pal);
      default: return smallProp(p.kind, s, pal);
    }
  }
  bakeDecor() {
    const d = this.data, nC = Math.ceil(this.Wpx / CHUNK);
    const mk = () => Array.from({ length: nC }, (_, i) => new ArtBuffer(Math.min(CHUNK, this.Wpx - i * CHUNK), this.Hpx));
    const back = mk(), mid = mk();
    const stamp = (bufs, r, x, y, flip) => {
      const x0 = Math.round(x - (flip ? r.buf.w - r.ax : r.ax)), y0 = Math.round(y - r.ay);
      const c0 = Math.max(0, Math.floor(x0 / CHUNK)), c1 = Math.min(nC - 1, Math.floor((x0 + r.buf.w) / CHUNK));
      for (let c = c0; c <= c1; c++) bufs[c].stamp(r.buf, x0 - c * CHUNK, y0, flip);
    };
    this.anim = []; // animated props drawn live
    this.trees = []; // v2 trees: drawn live so their crowns can sway over a still trunk
    for (const p of d.back) {
      if (p.kind === "tree" || p.kind === "giant") { this.addTree(p); continue; }
      const r = this.sprite(p);
      if (p.dark) r.buf.tint((c) => shade(c, p.dark));
      stamp(back, r, p.x, p.y + (p.sink || 0), p.flip);
      this.collectLights(p, r);
    }
    this.bushes = [];
    for (const p of d.props) {
      if (["vine", "memorybridge", "thorns", "waterfall", "glowcrystal", "fireflyjar"].includes(p.kind)) { this.anim.push(p); continue; }
      if ((p.kind === "bush" || p.kind === "berrybush") && p.layer !== "back") {
        // bushes stay alive: drawn every frame so their tops can sway and part when someone pushes through
        const r = this.sprite(p);
        this.bushes.push({ x: p.x, y: p.y + (p.sink || 0), ax: r.ax, ay: r.ay, w: r.buf.w, h: r.buf.h, img: r.buf.toCanvas(), flip: !!p.flip, ph: rand(p.x, 9) * 6.28 });
        this.collectLights(p, r);
        continue;
      }
      const r = this.sprite(p);
      stamp(p.layer === "back" ? back : mid, r, p.x, p.y + (p.sink || 0), p.flip);
      this.collectLights(p, r);
      if (p.kind === "building") this.buildings.push({ ...p, door: r.door, windows: r.windows, w: r.w });
    }
    // ladders, bridges and platform planks
    for (const l of d.ladders) for (let y = l.y0 * TILE; y < (l.y1 + 1) * TILE; y++) {
      const x = l.x * TILE, c = Math.floor(x / CHUNK), b = mid[c], lx = x - c * CHUNK;
      b.px(lx + 1, y, "#4a3222"); b.px(lx + 6, y, "#3a2618");
      if (y % 4 === 0) b.hline(lx + 1, lx + 6, y, "#7e5a3e");
    }
    for (let ty = 0; ty < this.map.h; ty++) for (let tx = 0; tx < this.map.w; tx++) {
      const t = this.map.get(tx, ty);
      if (t !== T.PLATFORM) continue;
      const inBridge = d.bridges.some((br) => tx * TILE >= br.x0 && tx * TILE < br.x1 && ty * TILE === br.y);
      const x = tx * TILE, y = ty * TILE, c = Math.floor(x / CHUNK), b = mid[c], lx = x - c * CHUNK;
      const branch = this.map.mat(tx, ty) === M.SOIL;
      for (let i = 0; i < TILE; i++) {
        if (branch) continue; // drawn below as whole boughs
        const seam = (x + i) % 6 === 0;
        b.px(lx + i, y, seam ? "#3a2618" : "#9a7450"); b.px(lx + i, y + 1, seam ? "#2a1a10" : "#6e4e34"); b.px(lx + i, y + 2, "#3a2618");
      }
      if (!inBridge && !branch && this.map.get(tx - 1, ty) !== T.PLATFORM) { b.vline(lx + 1, y + 3, y + 7, "#3a2618"); }
    }
    // branch walks: each run of branch tiles becomes one bough — thick where it leaves the trunk, tapering to the
    // tip, flat on top (that is where you stand), rounded and shaded underneath, mossy, with leaves at the end
    const P = this.pal, put = (x, y, c) => { const ci = Math.floor(x / CHUNK); if (ci >= 0 && ci < nC) mid[ci].px(x - ci * CHUNK, y, c); };
    for (let ty = 0; ty < this.map.h; ty++) for (let tx = 0; tx < this.map.w; tx++) {
      const isB = (x) => this.map.get(x, ty) === T.PLATFORM && this.map.mat(x, ty) === M.SOIL;
      if (!isB(tx) || isB(tx - 1)) continue;
      let tx1 = tx; while (isB(tx1 + 1)) tx1++;
      const x0 = tx * TILE, x1 = (tx1 + 1) * TILE, y = ty * TILE, L = x1 - x0;
      const near = this.trees.reduce((a, t) => (Math.abs(t.x - (x0 + x1) / 2) < Math.abs(a - (x0 + x1) / 2) ? t.x : a), 1e9);
      const fromLeft = Math.abs(near - x0) < Math.abs(near - x1);
      for (let x = x0 - 2; x < x1 + 2; x++) {
        const u = clamp(fromLeft ? (x - x0) / L : (x1 - x) / L), th = Math.round(3 + 5 * (1 - u) ** 1.4 + noise1(x * 0.2, 5) * 1.2);
        for (let k = 0; k < th; k++) {
          const v = k / th, ridge = noise2(x * 0.08, k * 0.9, 7) > 0.62;
          let c = v < 0.2 ? P.bark[4] : v < 0.55 ? P.bark[ridge ? 2 : 3] : v < 0.85 ? P.bark[ridge ? 1 : 2] : P.bark[1];
          if (k === 0 && noise1(x * 0.3, 9) > 0.35) c = P.moss[noise1(x * 0.7, 3) > 0.6 ? 4 : 3];
          put(x, y + k, c);
        }
        // moss hanging off the underside here and there
        if (noise1(x * 0.4, 11) > 0.72) { const hl = 1 + Math.round(noise1(x, 12) * 4); for (let k = 0; k < hl; k++) put(x, y + th + k, P.moss[k === hl - 1 ? 2 : 1]); }
      }
      // leaves at the tip: drooping strokes in the canopy greens
      const tipX = fromLeft ? x1 : x0, rng = new Rng(x0 + ty);
      for (let j = 0; j < 26; j++) {
        const lx = tipX + rng.range(-12, 12) * (fromLeft ? 1 : 1), ly = y + rng.range(-6, 4), dl = rng.int(2, 5);
        for (let i = 0; i < dl; i++) put(Math.round(lx + (fromLeft ? i * 0.4 : -i * 0.4)), Math.round(ly + i * 0.8), P.leaf[i === 0 ? 4 : rng.chance(0.4) ? 2 : 3]);
      }
    }
    for (const br of d.bridges) if (br.style === "rope") {
      // sagging rope rails
      for (let x = br.x0; x < br.x1; x++) {
        const t = (x - br.x0) / (br.x1 - br.x0), sag = Math.sin(t * Math.PI) * 4;
        const c = Math.floor(x / CHUNK), b = mid[c], lx = x - c * CHUNK;
        b.px(lx, br.y - 9 + sag, "#8a7a5a");
        if ((x - br.x0) % 12 === 0) b.vline(lx, br.y - 9 + sag, br.y, "#6a5a40");
      }
    }
    this.backChunks = back.map((b) => b.toCanvas());
    this.midChunks = mid.map((b) => b.toCanvas());
  }
  addTree(p) {
    const MAP = { oak: ["spread", "rooted", "vined", "spread"], birch: ["slender", "sunleaf"], pine: ["conifer"], willow: ["vined"], dead: ["broken"] };
    const s = (p.seed ?? Math.round(p.x * 7.3)) | 0;
    const opts = MAP[p.species || "oak"] || ["spread"];
    let type = p.type || (p.kind === "giant" ? "ancient" : opts[s % opts.length]);
    if (type === "spread" && this.season === "spring" && rand(s, 2) > 0.7) type = "blossom";
    const h = p.kind === "giant" ? Math.min(p.h || 300, 320) : p.type ? p.h || 140 : (p.h || 130) * 1.15;
    const t = growTree2({ type, h, seed: s, pal: this.pal });
    const toC = (b) => b.toCanvas();
    this.trees.push({ x: p.x, y: p.y + (p.sink || 0), ax: t.ax, ay: t.ay, w: t.w, h: t.h, back: toC(t.back), wood: toC(t.wood), front: toC(t.front), mask: t.mask, ph: rand(s, 5) * 6.28, flip: !!p.flip, type });
  }
  /** a crown drawn in 3px strips, each nudged by the wind: the top moves most, the trunk not at all */
  drawSway(ctx, img, t, sx, sy, time, wind, env) {
    // the crown leans downwind and rocks; a passing gust (read at this tree's x) bends it further, so gusts roll
    // through the forest tree by tree. The trunk never moves; the top moves most.
    const amp = 0.6 + wind * 1.6, top = t.ay;
    const g = env ? gustAt(t.x, env) : 0, dir = env?.windDir ?? 1;
    const lean = dir * (wind * 0.8 + g * 3.2);
    for (let y = 0; y < t.h; y += 3) {
      const k = Math.max(0, (top - y) / top) ** 1.4;
      const off = Math.round(((Math.sin(time * 1.1 + t.ph + y * 0.018) + 0.5 * Math.sin(time * 2.3 + t.ph * 2 + y * 0.05)) * amp * (1 + g * 0.6) + lean) * k);
      ctx.drawImage(img, 0, y, t.w, 3, sx + off, sy + y, t.w, 3);
    }
  }
  drawTrees(ctx, cam, env) {
    const time = env?.t || 0, wind = env?.wind ?? 0.3, snow = env?.cover > 0.02 && this.atmos;
    for (const t of this.trees) {
      const sx = Math.round(t.x - t.ax - cam.x), sy = Math.round(t.y - t.ay - cam.y);
      if (sx > W || sx + t.w < 0) continue;
      this.drawSway(ctx, t.back, t, sx, sy, time * 0.9, wind, env);
      ctx.drawImage(t.wood, sx, sy);
      this.drawSway(ctx, t.front, t, sx, sy, time, wind, env);
      if (snow) {
        const c = this.atmos.treeSnow(t);
        ctx.save(); ctx.globalAlpha = clamp(env.cover * 1.6);
        ctx.drawImage(c.wood, sx, sy);
        this.drawSway(ctx, c.leaf, t, sx, sy, time, wind, env);
        ctx.restore();
      }
    }
  }
  collectLights(p, r) {
    for (const l of r.lights || []) this.lights.push({ x: p.x + l.x, y: p.y + l.y, r: l.r, color: l.color, k: l.k, flicker: l.flicker, night: l.night, fire: l.fire });
    if (r.windows) for (const w of r.windows) this.lights.push({ x: p.x + w.x, y: p.y + w.y, r: 26, color: "#ffb060", k: 0.55, night: true, window: { x: p.x + w.x - w.w / 2, y: p.y + w.y - w.h / 2, w: w.w, h: w.h } });
  }
  // ground cover, placed by ecology rather than by a dice roll per pixel: grass thickens in meadow patches and in
  // light, flowers grow in sunny drifts of one species, ferns and mushrooms keep to shade and tree roots, litter
  // gathers under crowns. Deterministic per map.
  autoDecorate() {
    this.tufts = [];
    if (this.data.interior || this.data.biome === "cave") return;
    const pal = this.pal, toC = (sp) => ({ ax: sp.ax, ay: sp.ay, frames: sp.frames.map((f) => f.toCanvas()) });
    const pool = {
      grass: [0, 1, 2, 3].map((tl) => Array.from({ length: 5 }, (_, i) => toC(grassClump(100 + tl * 10 + i, pal, 5 + tl * 3, 0.3 + tl * 0.2)))),
      fern: Array.from({ length: 6 }, (_, i) => toC(fernPlant(200 + i, pal, i < 3 ? 0.8 : 1.1))),
      flower: FLOWER_KINDS.map((k, j) => Array.from({ length: 3 }, (_, i) => toC(flowerPlant(300 + j * 10 + i, pal, k)))),
      mush: ["brown", "brown", "red", "pale"].map((k, i) => toC(mushroomCluster(400 + i, k))),
      litter: Array.from({ length: 8 }, (_, i) => toC(litter(500 + i, pal))),
    };
    const light = (x, y) => { const S = this.sun; if (!S) return 0.5; const xi = Math.round(x), yi = Math.round(y); return xi < 0 || yi < 0 || xi >= S.Wm || yi >= S.Hm ? 0.5 : S.T[yi * S.Wm + xi]; };
    const trunks = this.trees.map((t) => t.x);
    const wet = (x, y) => this.data.waterBodies.some((w) => x > w.x0 - 3 && x < w.x1 + 3 && y > w.y0 - 4 && y < w.y1 + 4);
    let lastFern = -99, lastMush = -99;
    const flowers = FLOWER_KINDS.length;
    for (let x = 3; x < this.Wpx - 3; x += 2) {
      const tx = Math.floor(x / TILE);
      let sy = null;
      for (let ty = 1; ty < this.map.h; ty++) {
        const t = this.map.get(tx, ty), m = this.map.mat(tx, ty);
        if (t === T.SOLID || (t >= 2 && t <= 7)) { if (m === M.SOIL || m === M.MOSSSTONE) sy = this.surfaceY(x, ty); break; }
        if (t === T.WATER) break;
      }
      if (sy === null || wet(x, sy)) continue;
      const L = (light(x, sy - 3) + light(x - 4, sy - 8)) / 2;
      const meadow = noise1(x * 0.018, 7), near = trunks.reduce((m, tx2) => Math.min(m, Math.abs(tx2 - x)), 999);
      const r = (k) => rand(x, k);
      const add = (sp, layer, kind) => this.tufts.push({ x: x + Math.round(r(91) * 2 - 1), y: sy + 1, sp, ph: r(4) * 6, layer, kind });
      // ferns and mushrooms: shade, tree roots; never crowded
      if (x - lastFern > 16 && r(11) < (L < 0.45 ? 0.07 : 0.015) + (near < 26 ? 0.06 : 0)) { add(pool.fern[Math.floor(r(12) * 6)], "back", "fern"); lastFern = x; continue; }
      if (x - lastMush > 40 && near < 30 && L < 0.6 && r(13) < 0.05) { add(pool.mush[Math.floor(r(14) * 4)], "back", "still"); lastMush = x; }
      // flowers: in drifts of one species, where light reaches the floor
      const drift = noise1(x * 0.035, 21);
      if (L > 0.25 && drift > 0.5 && r(15) < 0.7 * (drift - 0.4)) {
        const kind = Math.floor(noise1(x * 0.008, 23) * flowers * 1.6) % flowers;
        add(pool.flower[kind][Math.floor(r(16) * 3)], kind === 3 ? "back" : "front", "plant");
      }
      // grass: thick in meadows and light, thin under the crowns and on the path's worn line
      const gp = 0.08 + meadow * 0.55 + L * 0.25 - (near < 14 ? 0.15 : 0);
      if (r(17) < gp) { const tall = clamp(Math.floor(meadow * 1.6 + L * 1.2 + noise1(x * 0.07, 24) * 1.6 + r(18) * 1.2 - 0.6), 0, 3); add(pool.grass[tall][Math.floor(r(19) * 5)], tall >= 2 && r(20) < 0.5 ? "back" : "front", "grass"); }
      // litter: under crowns and near trunks
      if (r(21) < (near < 60 ? 0.07 : 0.025) + (1 - L) * 0.03) add(pool.litter[Math.floor(r(22) * 8)], "back", "still");
    }
  }
  surfaceY(x, ty) {
    const t = this.map.get(Math.floor(x / TILE), ty);
    if (t >= 2 && t <= 7) { const lx = x - Math.floor(x / TILE) * TILE; const st = { 2: TILE - lx, 3: lx, 4: TILE - lx / 2, 5: TILE / 2 - lx / 2, 6: lx / 2, 7: TILE / 2 + lx / 2 }[t]; return ty * TILE + st; }
    return ty * TILE;
  }
  // foreground: dark leaves hanging from the top and plants at the bottom, parallax 1.25
  makeFront() {
    // the closest layer (parallax 1.3): boughs hanging into the top of the frame and fern/grass silhouettes along
    // the bottom, placed in irregular clusters with long empty stretches so they frame the view instead of hiding it
    this.front = null;
    if (this.data.interior || this.data.biome === "village") return;
    // screen-anchored vertically (boughs hang from the top edge, plants grow from the bottom edge), parallax in x only
    const f = 1.3, lw = Math.ceil(Math.max(0, this.Wpx - W) * f) + W, lh = H;
    const b = new ArtBuffer(lw, lh), rng = new Rng(this.data.w * 13);
    if (this.data.biome === "cave") {
      const dark = ["#06060a", "#0c0b12", "#13111a"];
      for (let x = rng.range(40, 200); x < lw; x += rng.range(220, 420)) { const L = rng.range(30, 80), w0 = rng.range(8, 16); for (let y = 0; y < L; y++) { const ww = w0 * (1 - y / L); for (let k = -ww; k <= ww; k++) b.px(x + k, y, dark[k < 0 ? 1 : 0]); } }
      this.front = { f, canvas: b.toCanvas(), w: lw, h: lh };
      return;
    }
    // framing trunks: rare, leaning, tapering silhouettes with bark ridges and a cool rim where the sky catches
    // the edge — they read as trees right in front of the camera, not as bars across the view
    const FG = ["#050909", "#0a1311", "#121f1a", "#1d3027", "#2c4040"];
    for (let x = rng.range(700, 1000); x < lw; x += rng.range(1100, 1700)) {
      const w0 = rng.range(12, 20), lean = rng.range(0.08, 0.2) * (rng.chance(0.5) ? 1 : -1), ph = rng.range(0, 9);
      for (let y = 0; y < lh; y++) {
        const w = w0 * (0.8 + 0.25 * (y / lh)) + Math.sin(y * 0.07 + ph) * 0.8, cx = x + lean * (y - lh) + Math.sin(y * 0.025 + ph) * 3;
        for (let k = -w / 2; k <= w / 2; k++) {
          const u = k / (w / 2), ridge = noise2((k + ph) * 0.7, y * 0.04, 3);
          b.px(cx + k, y, FG[u < -0.86 ? 4 : u < -0.6 ? 3 : u < -0.2 ? (ridge > 0.6 ? 1 : 2) : ridge > 0.55 ? 0 : 1]);
        }
      }
      // one broken branch stub with a few drooping leaf strokes catching the rim light
      const sy = rng.range(30, 90), dir = lean > 0 ? -1 : 1, L = rng.range(14, 26), cx0 = x + lean * (sy - lh);
      for (let t = 0; t < L; t++) for (let q = -1; q <= 0; q++) b.px(cx0 + dir * (w0 / 2 + t), sy + t * 0.4 + q, FG[q < 0 ? 3 : 1]);
      for (let j = 0; j < 9; j++) { const lx = cx0 + dir * (w0 / 2 + L - rng.range(0, 10)), ly = sy + L * 0.4; const dl = rng.range(3, 8); for (let i = 0; i < dl; i++) b.px(lx + Math.sin(i * 0.5) * 1.2 + rng.range(-3, 3) * 0, ly + i, FG[i < 2 ? 3 : 2]); }
    }
    // a thin curtain of vines from the top edge here and there
    for (let x = rng.range(60, 200); x < lw; x += rng.range(240, 480)) {
      const n = rng.int(3, 7);
      for (let k = 0; k < n; k++) {
        const vx = x + k * rng.range(3, 9), L = rng.range(20, 70);
        for (let y = 0; y < L; y++) { const sx = vx + Math.sin(y * 0.12 + k) * 1.2; b.px(sx, y, FG[1]); if (y % 4 === 1) b.px(sx + (y % 8 < 4 ? 1 : -1), y, FG[2]); }
        b.px(vx, L, FG[3]);
      }
    }
    // ground plants along the bottom of every screen band: fronds that arc up and fall over, grass blades between
    const dark = ["#070d0c", "#0c1614", "#14221e"];
    for (let x = rng.range(0, 120); x < lw; x += rng.range(200, 420)) {
      {
        const base = H + 2, n = rng.int(7, 12);
        for (let k = 0; k < n; k++) {
          const a0 = -Math.PI / 2 + rng.range(-1.1, 1.1), L = rng.range(26, 60), curl = rng.range(0.6, 1.6) * Math.sign(Math.cos(a0) + 0.01);
          let px = x + rng.range(-6, 6), py = base, a = a0;
          for (let i = 0; i < L; i++) {
            a += curl * 0.035 * (i / L);
            px += Math.cos(a); py += Math.sin(a);
            const wdt = i < L * 0.7 ? 2 : 1;
            for (let q = 0; q < wdt; q++) b.px(px + q, py, dark[i > L * 0.6 ? 2 : 1]);
            if (i % 3 === 0 && i > 4) { const lx = Math.cos(a + 1.3) * 3, ly = Math.sin(a + 1.3) * 3; b.line(px, py, px + lx, py + ly + 1, dark[1]); b.line(px, py, px - lx, py - ly + 1, dark[0]); }
          }
        }
        for (let g = 0; g < 14; g++) { const gx = x + rng.range(-20, 40), gh = rng.range(6, 18), lean = rng.range(-0.4, 0.4); for (let i = 0; i < gh; i++) b.px(gx + lean * i, base - i, dark[i > gh * 0.7 ? 2 : 0]); }
      }
    }
    this.front = { f, canvas: b.toCanvas(), w: lw, h: lh };
  }
  makeRays() {
    this.rays = [];
    if (this.data.interior || this.data.biome === "cave") return;
    const rng = new Rng(this.data.w * 5 + 1);
    for (let x = rng.range(20, 120); x < this.Wpx; x += rng.range(70, 190)) this.rays.push({ x, w: rng.range(10, 34), ph: rng.range(0, 6), k: rng.range(0.5, 1) });
  }

  // ---------------------------------------------------------------- drawing
  drawSky(ctx, env, cam) {
    const [top, mid, hor] = env.sky;
    // stepped bands with dither between them (no smooth vector gradient)
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1), c = t < 0.6 ? mix(top, mid, t / 0.6) : mix(mid, hor, (t - 0.6) / 0.4);
      ctx.fillStyle = css(c);
      ctx.fillRect(0, Math.floor((i * H) / steps), W, Math.ceil(H / steps) + 1);
    }
    // stars
    if (env.stars > 0) {
      for (let i = 0; i < 90; i++) {
        const x = (rand(i, 1) * W * 1.3 - cam.x * 0.01) % W, y = rand(i, 2) * H * 0.6;
        const tw = 0.5 + 0.5 * Math.sin(env.t * (1 + rand(i, 3) * 3) + i);
        ctx.fillStyle = cssA(hex(rand(i, 5) > 0.8 ? "#ffe8c8" : "#dfe8ff"), env.stars * tw * (0.4 + rand(i, 4) * 0.6));
        ctx.fillRect(Math.floor((x + W) % W), Math.floor(y), 1, 1);
        if (rand(i, 6) > 0.93) { ctx.fillRect(Math.floor((x + W) % W) - 1, Math.floor(y), 3, 1); ctx.fillRect(Math.floor((x + W) % W), Math.floor(y) - 1, 1, 3); }
      }
    }
    // sun / moon
    const ang = ((env.hour - 6) / 12) * Math.PI;
    if (env.hour > 5 && env.hour < 19.5) {
      const sx = W * 0.5 - Math.cos(ang) * W * 0.42, sy = H * 0.72 - Math.sin(ang) * H * 0.6;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35 * (1 - env.cloud * 0.8);
      ctx.drawImage(lightSprite(30, mix("#fff0c0", "#ff9a5a", 1 - Math.sin(ang)), 6), sx - 31, sy - 31); ctx.restore();
      ctx.fillStyle = css(mix("#fffbe8", "#ffc080", 1 - Math.sin(ang)));
      ctx.beginPath(); ctx.arc(Math.round(sx), Math.round(sy), 5, 0, 7); ctx.fill();
    } else {
      const h2 = env.hour < 6 ? env.hour + 24 : env.hour, a2 = ((h2 - 19) / 11) * Math.PI;
      const mx = W * 0.5 - Math.cos(a2) * W * 0.4, my = H * 0.7 - Math.sin(a2) * H * 0.55;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4; ctx.drawImage(lightSprite(20, "#3a4a7a", 5), mx - 21, my - 21); ctx.restore();
      ctx.fillStyle = "#e8ecf4"; ctx.beginPath(); ctx.arc(Math.round(mx), Math.round(my), 4, 0, 7); ctx.fill();
      ctx.fillStyle = "#c4cad8"; ctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 2, 1); ctx.fillRect(Math.round(mx) + 1, Math.round(my) + 1, 1, 1);
    }
    // clouds
    const cov = env.cloud;
    for (let i = 0; i < 9; i++) {
      const c = this.clouds[i % this.clouds.length];
      if (!c || rand(i, 11) > 0.35 + cov * 0.65) continue;
      const span = W + 300, x = ((rand(i, 7) * span + env.t * (3 + rand(i, 8) * 4) - cam.x * 0.03) % span + span) % span - 150;
      const y = 10 + rand(i, 9) * 70 - cam.y * 0.02;
      ctx.globalAlpha = 0.5 + cov * 0.4;
      ctx.drawImage(c, Math.round(x), Math.round(y));
    }
    ctx.globalAlpha = 1;
  }
  drawBackdrop(ctx, cam, env) {
    if (this.atmos) { this.backdrop.forEach((L, i) => this.atmos.drawLayer(ctx, L, i, this.backdrop.length, cam, env)); return; }
    for (const L of this.backdrop) ctx.drawImage(L.canvas, -Math.round(cam.x * L.f), -Math.round(cam.y * L.f));
  }
  chunkRange(cam) { return [Math.max(0, Math.floor(cam.x / CHUNK)), Math.min(this.terrain.chunks.length - 1, Math.floor((cam.x + W) / CHUNK))]; }
  drawWorldBack(ctx, cam, env) {
    const [a, b] = this.chunkRange(cam);
    for (let i = a; i <= b; i++) { const ch = this.terrain.chunks[i]; if (ch.bg) ctx.drawImage(ch.bg, ch.x - cam.x, -cam.y); }
    this.drawTrees(ctx, cam, env);
    for (let i = a; i <= b; i++) ctx.drawImage(this.backChunks[i], i * CHUNK - cam.x, -cam.y);
  }
  /** canopy light: ground shade/warmth (behind actors), coloured by the sun (gold at noon, amber/rose when low)
   *  and at night by the moon, so the same canopy gaps glow cold and faint */
  drawSunGround(ctx, cam, env) {
    if (!this.sun) return;
    const k = clamp(env.sun * (1 - env.cloud * 0.7), 0, 1), km = env.moon * 0.55 * (1 - env.cloud);
    ctx.save(); ctx.globalCompositeOperation = "source-atop";
    if (k >= 0.05) { ctx.globalAlpha = k; ctx.drawImage(tintCrop(this.sun.ground, cam.x, cam.y, mix(env.rayColor, "#ffffff", 0.35)), 0, 0); }
    if (km >= 0.05) { ctx.globalAlpha = km; ctx.drawImage(tintCrop(this.sun.ground, cam.x, cam.y, "#7a90c8"), 0, 0); }
    ctx.restore();
  }
  /** canopy light: shafts and motes (in front of actors, additive) */
  drawSunAir(ctx, cam, env, dt = 1 / 60) {
    if (!this.sun) return;
    const k = clamp(env.sun * (1 - env.cloud * 0.8), 0, 1) * (0.75 + env.fog * 0.8);
    const km = env.moon * 0.3 * (0.6 + env.fog);
    if (k < 0.03 && km < 0.03) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    // the light breathes: two copies a pixel apart, fading against each other as leaves shift
    const b = 0.5 + 0.5 * Math.sin(env.t * 0.45);
    const shaft = tintCrop(this.sun.shaft, cam.x, cam.y, k >= km ? mix(env.rayColor, "#ffffff", 0.25) : "#8aa4e0");
    const kk = Math.max(k, km);
    ctx.globalAlpha = Math.min(1, kk * (0.6 + 0.4 * b));
    ctx.drawImage(shaft, 0, 0);
    ctx.globalAlpha = Math.min(1, kk * 0.4 * (1 - b));
    ctx.drawImage(shaft, 1, 0);
    ctx.restore();
    if (k >= 0.03) this.motes.draw(ctx, cam, env, dt);
  }
  drawRays(ctx, cam, env) {
    if (this.sun) return;
    if (!this.rays.length || env.sun < 0.05) return;
    const k0 = env.sun * (1 - env.cloud * 0.8) * (this.data.biome === "village" ? 0.6 : 1);
    if (k0 < 0.03) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const slant = clamp((env.hour - 12) / 7, -1, 1) * 0.6 + 0.25;
    const col = env.rayColor;
    for (const r of this.rays) {
      const sx = r.x - cam.x * 0.92;
      if (sx < -200 || sx > W + 200) continue;
      const a = k0 * r.k * (0.05 + 0.035 * Math.sin(env.t * 0.35 + r.ph) + 0.02 * Math.sin(env.t * 1.3 + r.ph * 2));
      if (a <= 0.005) continue;
      const len = H + 60;
      for (let s = 0; s < 3; s++) {
        const w = r.w * (1 - s * 0.3);
        ctx.fillStyle = cssA(hex(col), a * (0.5 + s * 0.35));
        ctx.beginPath();
        ctx.moveTo(sx - w / 2, -10); ctx.lineTo(sx + w / 2, -10);
        ctx.lineTo(sx + w / 2 + len * slant + w * 0.8, len); ctx.lineTo(sx - w / 2 + len * slant - w * 0.2, len);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  drawTerrain(ctx, cam) {
    const [a, b] = this.chunkRange(cam);
    for (let i = a; i <= b; i++) { const ch = this.terrain.chunks[i]; ctx.drawImage(ch.canvas, ch.x - cam.x, -cam.y); }
    for (let i = a; i <= b; i++) ctx.drawImage(this.midChunks[i], i * CHUNK - cam.x, -cam.y);
  }
  /** dappled sun on surfaces under the rays */
  drawDapples(ctx, cam, env) {
    if (this.sun) return;
    if (!this.rays.length || env.sun < 0.2) return;
    const k = env.sun * (1 - env.cloud) * 0.5;
    if (k < 0.05) return;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const r of this.rays) {
      for (let i = 0; i < 7; i++) {
        const x = r.x + (i - 3) * 9 + Math.sin(env.t * 0.6 + i + r.ph) * 3 + 60;
        const tx = Math.floor(x / TILE);
        let y = null;
        for (let ty = 0; ty < this.map.h; ty++) { const t = this.map.get(tx, ty); if (t === T.SOLID || (t >= 2 && t <= 7)) { y = this.surfaceY(x, ty); break; } }
        if (y === null) continue;
        const a = k * (0.5 + 0.5 * Math.sin(env.t * 0.9 + i * 1.7 + r.ph));
        ctx.fillStyle = cssA(hex(env.rayColor), a * 0.35);
        const w = 3 + (i % 3) * 2;
        ctx.fillRect(Math.round(x - cam.x - w / 2), Math.round(y - cam.y), w, 1);
        ctx.fillRect(Math.round(x - cam.x - w / 2 + 1), Math.round(y - cam.y + 1), w - 2, 1);
      }
    }
    ctx.restore();
  }
  drawAnimated(ctx, cam, env, game) {
    const t = env.t;
    for (const p of this.anim) {
      if (p.x - cam.x < -200 || p.x - cam.x > W + 200) continue;
      if (p.kind === "vine") {
        for (let y = 0; y < p.len; y++) {
          const sway = Math.round(Math.sin(t * 1.2 + y * 0.08) * (y / p.len) * 1.5);
          ctx.fillStyle = y % 5 === 0 ? css(hex(this.pal.leaf[4])) : css(hex(this.pal.leaf[2]));
          ctx.fillRect(p.x - cam.x + sway, p.y + y - cam.y, 1, 1);
          if (y % 4 === 0) ctx.fillRect(p.x - cam.x + sway + (y % 8 ? 1 : -1), p.y + y - cam.y, 1, 1);
        }
      } else if (p.kind === "thorns") {
        ctx.fillStyle = "#2a1c1e";
        for (let x = 0; x < p.w; x += 2) { const h = 3 + Math.floor(rand(p.x + x) * 6); ctx.fillRect(p.x + x - cam.x, p.y - h - cam.y, 1, h); if (x % 4 === 0) { ctx.fillStyle = "#4a2a2e"; ctx.fillRect(p.x + x - cam.x - 1, p.y - h + 1 - cam.y, 1, 1); ctx.fillStyle = "#2a1c1e"; } }
      } else if (p.kind === "memorybridge") {
        const on = this.map.memoryOn, a = on ? 0.85 : 0.12 + 0.08 * Math.sin(t * 2);
        for (let x = 0; x < p.w; x += 1) {
          const shimmer = Math.sin(t * 3 + x * 0.3) > 0.6;
          ctx.fillStyle = cssA(hex(shimmer ? "#e8fcff" : "#7ad0e8"), a * (x % 6 === 0 ? 0.6 : 1));
          ctx.fillRect(p.x + x - cam.x, p.y - cam.y, 1, 1);
          if (on) { ctx.fillStyle = cssA(hex("#4a90b0"), 0.5); ctx.fillRect(p.x + x - cam.x, p.y + 1 - cam.y, 1, 1); }
        }
      } else if (p.kind === "waterfall") this.drawFall(ctx, cam, p, t);
      else if (p.kind === "glowcrystal") {
        const g = 0.6 + 0.4 * Math.sin(t * 1.5 + p.x);
        ctx.fillStyle = "#3a72aa"; ctx.fillRect(p.x - cam.x - 2, p.y - cam.y - 7, 3, 7); ctx.fillStyle = "#9ad8f4"; ctx.fillRect(p.x - cam.x - 1, p.y - cam.y - 9, 2, 6); ctx.fillStyle = cssA(hex("#e8fcff"), g); ctx.fillRect(p.x - cam.x - 1, p.y - cam.y - 8, 1, 2);
        ctx.fillStyle = "#2a4a7a"; ctx.fillRect(p.x - cam.x + 1, p.y - cam.y - 5, 3, 5); ctx.fillStyle = "#5aa4d8"; ctx.fillRect(p.x - cam.x + 2, p.y - cam.y - 6, 1, 4);
      }
    }
  }
  drawFall(ctx, cam, p, t) {
    // a waterfall: flow lanes falling at different speeds, a lip at the top, churning foam at the bottom
    const x0 = Math.round(p.x - cam.x), y0 = Math.round(p.y - cam.y), w = p.w, h = p.h;
    for (let x = 0; x < w; x++) {
      const lane = rand(p.x + x, 2), speed = 90 + lane * 70;
      for (let y = 0; y < h; y++) {
        const v = (y - t * speed + lane * 400) % 22;
        const streak = (v + 22) % 22 < 6 + lane * 6;
        let c = x === 0 || x === w - 1 ? "#1c3e48" : streak ? (lane > 0.7 ? "#dcece6" : "#8ab8b2") : lane > 0.5 ? "#4e8a8a" : "#2e5e66";
        if (y < 3) c = y === 0 ? "#c8e0d8" : "#8ab8b2";
        ctx.fillStyle = c; ctx.fillRect(x0 + x, y0 + y, 1, 1);
      }
    }
    // spray: a soft cloud of droplets rising off the plunge and drifting out, each on its own loop
    for (let i = 0; i < 46; i++) {
      const life = ((t * (0.35 + rand(i, 3) * 0.3) + rand(i, 4)) % 1), dir = rand(i, 5) < 0.5 ? -1 : 1;
      const sx = x0 + w / 2 + dir * (w * 0.3 + life * (10 + rand(i, 6) * 22)), sy = y0 + h - 2 - life * (8 + rand(i, 7) * 18) + life * life * 6;
      ctx.fillStyle = `rgba(220,236,232,${(1 - life) * 0.55})`;
      ctx.fillRect(Math.round(sx), Math.round(sy), rand(i, 8) > 0.7 ? 2 : 1, 1);
    }
    ctx.fillStyle = "rgba(210,228,224,0.10)"; ctx.fillRect(x0 - 10, y0 + h - 14, w + 20, 12);
    ctx.fillStyle = "rgba(210,228,224,0.08)"; ctx.fillRect(x0 - 16, y0 + h - 22, w + 32, 8);
    // foam
    for (let i = 0; i < w + 10; i++) {
      const x = x0 - 5 + i, ph = Math.sin(t * 9 + i * 1.7) + Math.sin(t * 5.3 + i * 0.6);
      const hh = 2 + Math.max(0, Math.round(ph * 1.5));
      ctx.fillStyle = ph > 0.5 ? "#eef6f2" : "#b8d4ce";
      ctx.fillRect(x, y0 + h - hh, 1, hh);
    }
  }
  drawWater(ctx, cam, env) {
    for (const wb of this.data.waterBodies) {
      const x0 = Math.round(wb.x0 - cam.x), x1 = Math.round(wb.x1 - cam.x), y0 = Math.round(wb.y0 - cam.y), y1 = Math.round(wb.y1 - cam.y);
      if (x1 < 0 || x0 > W) continue;
      const deep = env.water;
      // reflection: the bank, trees and sky above, mirrored row by row and broken up by the ripples
      const cx0 = Math.max(0, x0), cw = Math.min(W, x1) - cx0;
      if (cw > 0) for (let r = 0; r < y1 - y0 - 1; r++) {
        const sy = y0 - 1 - Math.round(r * 1.6), dy = y0 + 1 + r;
        if (sy < 0 || dy >= H) continue;
        const wob = Math.round(Math.sin(r * 0.9 + env.t * 2.4) * (0.6 + r * 0.12));
        ctx.globalAlpha = 0.5 * (1 - r / (y1 - y0));
        ctx.drawImage(ctx.canvas, cx0, sy, cw, 1, cx0 + wob, dy, cw, 1);
      }
      ctx.globalAlpha = 1;
      // translucent body tinted by the forest it runs through, darker with depth
      for (let y = y0 + 1; y < y1; y++) {
        const d = (y - y0) / Math.max(1, y1 - y0);
        ctx.fillStyle = cssA(hex(mix(mix(deep[3], "#2c4a3c", 0.45), mix(deep[0], "#0e1a18", 0.4), d)), 0.42 + d * 0.4);
        ctx.fillRect(x0, y, x1 - x0, 1);
      }
      // underwater light shafts / caustics
      ctx.fillStyle = cssA(hex(deep[5]), 0.12 * env.sun);
      for (let x = x0; x < x1; x += 1) if (Math.sin(x * 0.4 + env.t * 1.5) + Math.sin(x * 0.17 - env.t) > 1.3) ctx.fillRect(x, y0 + 2 + ((x * 7) % Math.max(1, y1 - y0 - 3)), 1, 1);
      // surface: ripples, sun glints, flow direction for streams
      const flow = wb.kind === "stream" ? 1 : 0;
      for (let x = x0; x < x1; x++) {
        const wx = x + cam.x, r = Math.sin(wx * 0.35 - env.t * (2 + flow * 3)) + Math.sin(wx * 0.11 + env.t * 1.1);
        ctx.fillStyle = r > 1.2 ? css(hex(deep[6])) : css(hex(deep[4]));
        ctx.fillRect(x, y0 + (r > 1.6 ? -1 : 0), 1, 1);
        if (env.sun > 0.3 && r > 1.75 && rand(Math.floor(wx), Math.floor(env.t * 4)) > 0.7) { ctx.fillStyle = "#ffffff"; ctx.fillRect(x, y0 + 1, 1, 1); }
      }
      // rain rings
      if (env.rain > 0) for (let i = 0; i < (x1 - x0) * 0.02 * env.rain; i++) {
        const rx = x0 + Math.floor(rand(i, Math.floor(env.t * 3)) * (x1 - x0)), ph = (env.t * 3) % 1;
        ctx.fillStyle = cssA(hex("#c4ecec"), 1 - ph); ctx.fillRect(rx - Math.floor(ph * 3), y0, 1 + Math.floor(ph * 6), 1);
      }
    }
  }
  /** bushes: 2px strips that rock slower than grass, lean with gusts, and part around anyone walking through */
  drawBushes(ctx, cam, env, actors = []) {
    if (!this.bushes?.length) return;
    const t = env.t;
    for (const b of this.bushes) {
      const sx = Math.round(b.x - b.ax - cam.x), sy = Math.round(b.y - b.ay - cam.y);
      if (sx > W || sx + b.w < 0) continue;
      const g = gustAt(b.x, env);
      let push = 0;
      for (const a of actors) { const dx = a.x - b.x; if (Math.abs(dx) < b.w * 0.6 && Math.abs(a.y - b.y) < 10) push = dx < 0 ? 1.5 : -1.5; }
      for (let y = 0; y < b.h; y += 2) {
        const k = Math.max(0, 1 - y / b.ay) ** 1.2;
        const off = Math.round((Math.sin(t * 0.8 + b.ph + y * 0.07) * (0.5 + env.wind * 0.7) + env.windDir * g * 2 + push) * k);
        ctx.drawImage(b.img, 0, y, b.w, 2, sx + off, sy + y, b.w, 2);
      }
    }
  }
  drawTufts(ctx, cam, env, actors, layer = "front") {
    if (!this.tufts.length) return;
    const t = env.t, wind = env.wind;
    for (const g of this.tufts) {
      if (g.layer !== layer) continue;
      const sx = g.x - cam.x, s = g.sp;
      if (sx < -20 || sx > W + 20) continue;
      let f = 0;
      if (s.frames.length === 3) {
        // each kind has its own rhythm: grass flickers, flowers nod, ferns heave slowly
        const sp = g.kind === "fern" ? 0.6 : g.kind === "plant" ? 0.9 : 1.3;
        f = 1 + Math.round(Math.sin(t * (sp + wind * 0.8) + g.x * 0.05 + g.ph) * Math.min(1, 0.35 + wind * 0.8));
        // a gust passing over lays the plant down downwind (ferns are stiffer and need a stronger one)
        const gu = gustAt(g.x, env);
        if (gu > (g.kind === "fern" ? 0.55 : 0.3) && Math.sin(t * 7 + g.ph * 3) > -0.6) f = env.windDir > 0 ? 2 : 0;
        for (const a of actors) if (Math.abs(a.x - g.x) < (g.kind === "fern" ? 12 : 6) && Math.abs(a.y - g.y) < 8) f = a.x < g.x ? 2 : 0;
        f = clamp(f, 0, 2);
      }
      ctx.drawImage(s.frames[f], Math.round(sx - s.ax), Math.round(g.y - cam.y - s.ay));
    }
  }
  drawFront(ctx, cam, player) {
    if (!this.front) return;
    const f = this.front, x = Math.round(cam.x * f.f), y = 0;
    // fade where the player is behind it
    const px = player.x - cam.x, py = player.y - cam.y;
    ctx.save();
    ctx.drawImage(f.canvas, -x, -y);
    ctx.restore();
    this.frontCover = { px, py };
  }
  /** secret passages: opaque until the player is inside, then they fade to show the way */
  drawSecrets(ctx, cam, player, dt) {
    for (const s of this.terrain.secrets) {
      const inside = player.x > s.x0 - 6 && player.x < s.x1 + 6 && player.y > s.y0 && player.y - 20 < s.y1;
      s.a = clamp((s.a ?? 1) + (inside ? -dt * 3 : dt * 2), 0.25, 1);
      if (inside && !s.found) { s.found = true; s.onFind && s.onFind(); }
      ctx.globalAlpha = s.a;
      ctx.drawImage(s.canvas, s.x0 - cam.x, s.y0 - cam.y);
      ctx.globalAlpha = 1;
    }
  }
}
