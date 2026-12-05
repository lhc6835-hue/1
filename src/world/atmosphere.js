// Atmosphere: what time and weather leave on the world, and the small living things in the air.
//
// Everything here reacts to the place it happens in, not to the screen:
//   - rain falls in two depths, splashes where it meets the real ground, darkens and glosses what is wet, fills
//     puddles in flat ground, and drips from the actual leaves for a while after it stops;
//   - snow falls in three depths and piles up on top-facing pixels of terrain, props, branches and crowns
//     (the crown caps sway with the crown);
//   - mist sits in the valleys between backdrop layers and drifts low over the ground, thicker at dawn and in fog;
//   - storms throw lightning behind the canopy and flash the scene;
//   - fireflies come out at dusk and night, seeds and petals ride the gusts by day.
// Expensive things are built lazily the first time they are needed (snow caps, gloss) and cached as canvases;
// per frame there are only drawImage/fillRect calls and capped particle lists.
import { W, H, rand, clamp, mix, hex, css, cssA, noise1, noise2, BAYER, makeCanvas } from "../core/util.js";
import { gustAt } from "../time/clock.js";
import { lightSprite } from "../engine/art.js";

const [sc, sctx] = makeCanvas(W, H);            // scratch for tinting a screen-sized crop
sctx.imageSmoothingEnabled = false;

/** draw `src` cropped at (sx, sy) multiplied by `color`, keeping its alpha; returns the scratch canvas */
export function tintCrop(src, sx, sy, color, w = W, h = H) {
  sctx.globalCompositeOperation = "copy"; sctx.globalAlpha = 1;
  sctx.drawImage(src, Math.round(sx), Math.round(sy), w, h, 0, 0, w, h);
  sctx.globalCompositeOperation = "multiply"; sctx.fillStyle = css(hex(color)); sctx.fillRect(0, 0, w, h);
  sctx.globalCompositeOperation = "destination-in"; sctx.drawImage(src, Math.round(sx), Math.round(sy), w, h, 0, 0, w, h);
  sctx.globalCompositeOperation = "source-over";
  return sc;
}
/** a layer (any size) recoloured toward `color` by `a` only where it has pixels (no rectangles in the sky) */
function hazeLayer(ctx, canvas, dx, dy, color, a) {
  sctx.globalCompositeOperation = "copy"; sctx.globalAlpha = 1;
  sctx.drawImage(canvas, dx, dy);
  if (a > 0.004) { sctx.globalCompositeOperation = "source-atop"; sctx.fillStyle = cssA(hex(color), clamp(a)); sctx.fillRect(0, 0, W, H); }
  sctx.globalCompositeOperation = "source-over";
  ctx.drawImage(sc, 0, 0);
}

export class Atmosphere {
  constructor(area) {
    this.area = area;
    this.t = 0;
    this.surface = this.findSurface();
    this.puddles = this.findPuddles();
    this.splash = []; this.drips = []; this.drift = []; this.flies = [];
    this.bolt = null; this.flash = 0; this.nextBolt = 6;
    this.mist = makeMist(W * 2, 70, 5);
    this.caps = null; this.treeCaps = new Map();
  }
  // ---------------------------------------------------------------- analysis (once)
  findSurface() {
    const a = this.area, s = new Int32Array(a.Wpx).fill(-1);
    for (let x = 0; x < a.Wpx; x++) for (let y = 0; y < a.Hpx; y++) { const t = a.map.at(x, y); if (t >= 1 && t <= 8) { s[x] = y; break; } }
    return s;
  }
  /** puddles collect in flat stretches of open ground (not under water, not on narrow ledges) */
  findPuddles() {
    const s = this.surface, out = [], wb = this.area.data.waterBodies || [];
    let x = 2;
    while (x < s.length - 2) {
      const y = s[x]; let x1 = x;
      while (x1 + 1 < s.length && s[x1 + 1] === y) x1++;
      const len = x1 - x + 1;
      if (y > 0 && len >= 18 && !wb.some((w) => x1 > w.x0 - 10 && x < w.x1 + 10)) {
        for (let px = x + 4; px < x1 - 12; px += 26 + Math.floor(rand(px, 3) * 40)) {
          if (noise1(px * 0.03, 41) < 0.45) continue;
          const w = 6 + Math.floor(rand(px, 4) * Math.min(22, x1 - px - 4));
          if (w >= 6) out.push({ x: px, y, w, ph: rand(px, 5) * 6 });
        }
      }
      x = x1 + 1;
    }
    return out;
  }
  groundAt(x) { x = Math.round(x); return x >= 0 && x < this.surface.length ? this.surface[x] : -1; }

  /** snow caps and wet gloss for the static world: top-facing edges of terrain and props, per 512px chunk */
  buildCaps() {
    const a = this.area, chunks = a.terrain.chunks, out = [];
    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i], cw = ch.canvas.width, chh = ch.canvas.height;
      const A = alphaOf(ch.canvas), M = a.midChunks[i] ? alphaOf(a.midChunks[i]) : null;
      const [dc, dctx] = makeCanvas(cw, chh), [fc, fctx] = makeCanvas(cw, chh), [gc, gctx] = makeCanvas(cw, chh);
      const di = dctx.createImageData(cw, chh), fi = fctx.createImageData(cw, chh), gi = gctx.createImageData(cw, chh);
      const D = new Uint32Array(di.data.buffer), F = new Uint32Array(fi.data.buffer), Gl = new Uint32Array(gi.data.buffer);
      const SN = [hex("#f2f6fa"), hex("#dce4ee"), hex("#b4c2d4")], GLOSS = hex("#c8dce8"), GLOSS2 = hex("#7e98a8");
      for (let x = 0; x < cw; x++) {
        const wx = ch.x + x;
        for (let y = 1; y < chh; y++) {
          const j = y * cw + x, on = A[j] > 128 || (M && M[j] > 128), above = A[j - cw] > 128 || (M && M[j - cw] > 128);
          if (!on || above) continue;
          // dusting: a broken 1px line; cover: 2-3px, thicker on flat ground, with a cool shadowed underside
          if (rand(wx, y, 7) > 0.35) D[j] = SN[0];
          const th = 2 + (noise1(wx * 0.08, 9) > 0.55 ? 1 : 0);
          for (let k = 0; k < th && y + k < chh; k++) F[j + k * cw] = SN[k === th - 1 ? 2 : k === 0 ? 0 : 1];
          // snow sits on the cap row too: one row above the surface, patchy
          if (noise1(wx * 0.11, 13) > 0.5 && y > 0) F[j - cw] = SN[1];
          // wet gloss: a light line where the surface catches the sky, a darker one just under it
          if (A[j] > 128) { Gl[j] = rand(wx, y, 8) > 0.25 ? GLOSS : GLOSS2; }
        }
      }
      dctx.putImageData(di, 0, 0); fctx.putImageData(fi, 0, 0); gctx.putImageData(gi, 0, 0);
      out.push({ x: ch.x, dust: dc, full: fc, gloss: gc });
    }
    return out;
  }
  /** snow on a tree: tops of leaves (swaying with the crown) and of branches (still) */
  capsFor(t) {
    if (this.treeCaps.has(t)) return this.treeCaps.get(t);
    const mk = (srcs) => {
      const As = srcs.map(alphaOf), [c, cx] = makeCanvas(t.w, t.h), im = cx.createImageData(t.w, t.h), d = new Uint32Array(im.data.buffer);
      const any = (j) => As.some((A) => A[j] > 128);
      const S0 = hex("#eef3f8"), S1 = hex("#c8d4e2");
      for (let y = 1; y < t.h - 1; y++) for (let x = 0; x < t.w; x++) {
        const j = y * t.w + x;
        if (!any(j) || any(j - t.w)) continue;
        if (rand(x, y, t.x) < 0.2 || (srcs.length > 1 && noise2(x * 0.15, y * 0.15, t.x) < 0.42)) continue;   // it settles in patches, not on every leaf
        d[j] = S0; if (any(j + t.w) && rand(x, y, 3) > 0.4) d[j + t.w] = S1;
      }
      cx.putImageData(im, 0, 0); return c;
    };
    const caps = { leaf: mk([t.front, t.back]), wood: mk([t.wood]) };
    this.treeCaps.set(t, caps);
    return caps;
  }

  // ---------------------------------------------------------------- update
  update(dt, cam, env, actors = []) {
    this.t += dt;
    const a = this.area;
    // rain splashes where drops meet the ground on screen
    if (env.rain > 0.02 && this.splash.length < 70) {
      const n = env.rain * (env.drizzle > 0.5 ? 18 : 70) * dt;
      for (let i = 0; i < n + (Math.random() < n % 1 ? 1 : 0); i++) {
        const x = cam.x + Math.random() * W, gy = this.groundAt(x);
        if (gy > cam.y && gy < cam.y + H) this.splash.push({ x, y: gy, life: 0, big: Math.random() < env.rain * 0.4 });
      }
    }
    for (const s of this.splash) s.life += dt;
    this.splash = this.splash.filter((s) => s.life < 0.22);
    // drips from real leaves: while it rains under the canopy, and for a while after it stops
    const dripRate = env.wet > 0.2 ? (env.rain > 0.05 ? 2.5 : 4 * env.wet) : 0;
    if (dripRate && this.drips.length < 14 && Math.random() < dt * dripRate && a.trees.length) {
      const vis = a.trees.filter((t) => t.x > cam.x - 40 && t.x < cam.x + W + 40);
      const t = vis[(Math.random() * vis.length) | 0];
      if (t) {
        const lx = Math.floor(Math.random() * t.w), low = lowestLeaf(t, lx);
        if (low >= 0) this.drips.push({ x: t.x - t.ax + lx, y: t.y - t.ay + low + 1, vy: 0, hang: 0.3 + Math.random() * 0.9 });
      }
    }
    for (const d of this.drips) {
      if (d.hang > 0) { d.hang -= dt; continue; }
      d.vy += 420 * dt; d.y += d.vy * dt;
      const gy = this.groundAt(d.x);
      if (gy >= 0 && d.y >= gy) { d.done = true; this.splash.push({ x: d.x, y: gy, life: 0.05, big: false }); }
    }
    this.drips = this.drips.filter((d) => !d.done && d.y < cam.y + H + 20);
    // lightning in storms: an irregular rhythm, never on a beat
    if (env.storm > 0.5) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 5 + Math.random() * 12;
        this.bolt = { x: 40 + Math.random() * (W - 80), seed: Math.random() * 1000, life: 0 };
        this.flashT = 0;
        a.onThunder?.(0.6 + Math.random() * 1.6);
      }
    }
    if (this.bolt) { this.bolt.life += dt; if (this.bolt.life > 0.45) this.bolt = null; }
    if (this.flashT !== undefined) {
      this.flashT += dt;
      const f = this.flashT;
      this.flash = f < 0.07 ? 1 : f < 0.16 ? 0.15 : f < 0.24 ? 0.7 : Math.max(0, 0.7 - (f - 0.24) * 2.2);
      if (f > 0.6) { this.flashT = undefined; this.flash = 0; }
    }
    // fireflies: dusk and night, near the ground, each on its own blink cycle
    const want = Math.round(16 * env.nightK * (1 - env.rain) * (env.snow > 0.2 || a.data.biome === "village" ? 0.3 : 1));
    while (this.flies.length < want) {
      const x = cam.x + Math.random() * W, gy = this.groundAt(x);
      if (gy < 0) break;
      this.flies.push({ x, y: gy - 6 - Math.random() * 34, hx: x, hy: gy - 10 - Math.random() * 26, ph: Math.random() * 9, on: Math.random() * 3, per: 2.2 + Math.random() * 3.5, sp: 0.4 + Math.random() * 0.6 });
    }
    if (this.flies.length > want) this.flies.length = want;
    for (const f of this.flies) {
      f.ph += dt * f.sp;
      f.x = f.hx + Math.sin(f.ph * 0.9) * 14 + Math.sin(f.ph * 2.3) * 4; f.y = f.hy + Math.sin(f.ph * 1.3 + 1) * 6;
      f.on = (f.on + dt) % f.per;
      if (f.x < cam.x - 30 || f.x > cam.x + W + 30) { f.hx = cam.x + (f.x < cam.x ? W + 10 : -10); }
    }
    // drifting seeds and petals by day, riding the gusts (spring: blossom petals; autumn: more leaves elsewhere)
    const dayK = clamp(env.sun * 2) * (1 - env.rain) * (1 - env.snow);
    const wantD = Math.round((a.season === "spring" ? 12 : 7) * dayK);
    if (this.drift.length < wantD && Math.random() < dt * 1.5) {
      const up = env.windDir > 0 ? cam.x - 6 : cam.x + W + 6;
      const gy = this.groundAt(up);
      const petal = a.season === "spring" && Math.random() < 0.6;
      this.drift.push({ x: up, y: (gy > 0 ? gy : cam.y + H) - 14 - Math.random() * 120, ph: Math.random() * 9, petal, c: petal ? (Math.random() < 0.5 ? "#f0d0d8" : "#e8b8c4") : "#efe8d6", life: 0 });
    }
    for (const d of this.drift) {
      const g = gustAt(d.x, env);
      d.life += dt; d.ph += dt;
      d.x += env.windDir * (6 + env.wind * 10 + g * 40) * dt + Math.sin(d.ph * 1.7) * 6 * dt;
      d.y += (Math.sin(d.ph * 1.1) * 8 - g * 10 + (d.petal ? 5 : 1.5)) * dt;
    }
    this.drift = this.drift.filter((d) => d.life < 40 && d.x > cam.x - 20 && d.x < cam.x + W + 20 && d.y < cam.y + H + 10);
  }

  // ---------------------------------------------------------------- drawing
  /** behind the canopy: a lightning bolt in the sky (shows only through gaps), before the world layer */
  drawSkyEvents(ctx, cam, env) {
    if (!this.bolt) return;
    const b = this.bolt, a = b.life < 0.08 ? 1 : b.life < 0.15 ? 0.3 : Math.max(0, 0.9 - (b.life - 0.15) * 3);
    ctx.fillStyle = cssA(hex("#eef0ff"), a);
    let x = b.x, y = 0;
    for (let i = 0; i < 40 && y < H * 0.75; i++) {
      const nx = x + (rand(b.seed, i) - 0.5) * 10, ny = y + 3 + rand(b.seed, i, 2) * 6;
      for (let k = 0; k <= 6; k++) ctx.fillRect(Math.round(x + (nx - x) * k / 6), Math.round(y + (ny - y) * k / 6), 1, 1);
      if (rand(b.seed, i, 3) > 0.9) { let bx = nx, by = ny; for (let k = 0; k < 8; k++) { bx += rand(b.seed, i, k) * 3 - 0.5; by += 2; ctx.fillRect(Math.round(bx), Math.round(by), 1, 1); } }
      x = nx; y = ny;
    }
  }
  /** mist lying in the valley in front of a backdrop layer: drifting, thicker with fog and at dawn */
  drawValleyMist(ctx, L, cam, env, i) {
    const k = clamp(env.fog * 0.75 + 0.12) * (L.f < 0.3 ? 1 : 0.6);
    if (k < 0.03) return;
    const y = Math.round(L.h - H * 0.28 - cam.y * L.f - 30 - (1 - L.f) * 10);
    const off = ((this.t * (2 + i * 1.3) * env.windDir + cam.x * L.f * 0.5) % this.mist.width + this.mist.width) % this.mist.width;
    drawTinted(ctx, this.mist, -off, y, env.air, k);
    drawTinted(ctx, this.mist, -off + this.mist.width, y, env.air, k);
  }
  /** on the playfield layer (call after everything in it is drawn): wet darkening + gloss, puddles, snow cover */
  drawGround(ctx, cam, env) {
    const a = this.area;
    if (env.wet > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = cssA(hex("#16202a"), env.wet * 0.2); ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if ((env.wet > 0.05 || env.cover > 0.01) && !this.caps) this.caps = this.buildCaps();
    if (!this.caps) return;
    const vis = this.caps.filter((c) => c.x - cam.x < W && c.x + c.full.width - cam.x > 0);
    if (env.wet > 0.05 && env.cover < 0.3) {
      // the gloss shimmers a little as the sky moves over it
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = env.wet * (0.18 + 0.06 * Math.sin(this.t * 0.8)) * (0.4 + env.sun * 0.6 + env.moon * 0.4);
      for (const c of vis) ctx.drawImage(c.gloss, Math.round(c.x - cam.x), Math.round(-cam.y));
      ctx.restore();
      this.drawPuddles(ctx, cam, env);
    }
    if (env.cover > 0.01) {
      ctx.save();
      ctx.globalAlpha = clamp(env.cover * 2.5);
      for (const c of vis) ctx.drawImage(c.dust, Math.round(c.x - cam.x), Math.round(-cam.y));
      ctx.globalAlpha = clamp(env.cover * 2 - 0.6);
      if (ctx.globalAlpha > 0) for (const c of vis) ctx.drawImage(c.full, Math.round(c.x - cam.x), Math.round(-cam.y));
      ctx.restore();
    }
  }
  drawPuddles(ctx, cam, env) {
    const k = clamp((env.wet - 0.3) / 0.5);
    if (k <= 0) return;
    const sky = mix(env.sky[1], env.air, 0.4), hi = mix(env.sky[2], "#ffffff", 0.3);
    for (const p of this.puddles) {
      const w = Math.round(p.w * (0.5 + 0.5 * k)), x0 = Math.round(p.x + (p.w - w) / 2 - cam.x), y = Math.round(p.y - cam.y);
      if (x0 > W || x0 + w < 0 || y < 0 || y > H) continue;
      ctx.fillStyle = cssA(sky, 0.75 * k); ctx.fillRect(x0 + 1, y, w - 2, 1);
      ctx.fillStyle = cssA(hex("#101820"), 0.5 * k); ctx.fillRect(x0, y + 1, w, 1);
      // ripples from drops, each puddle on its own clock
      if (env.rain > 0.05) {
        const ph = (this.t * (1.6 + rand(p.x, 2)) + p.ph) % 1, rx = x0 + 1 + Math.floor(rand(p.x, Math.floor(this.t * 1.6 + p.ph)) * (w - 3));
        ctx.fillStyle = cssA(hi, (1 - ph) * 0.8 * k); ctx.fillRect(rx - Math.floor(ph * 2), y, 1 + Math.floor(ph * 4), 1);
      } else if (env.sun > 0.3 && Math.sin(this.t * 1.3 + p.ph) > 0.92) { ctx.fillStyle = cssA(hi, 0.7 * k); ctx.fillRect(x0 + 2 + (p.x % Math.max(1, w - 4)), y, 1, 1); }
    }
  }
  /** snow caps on one tree, drawn by Area.drawTrees right after the crown (same sway) */
  treeSnow(t) { return this.capsFor(t); }

  /** in the air, in front of actors, before lighting: splashes, drips, seeds/petals, low ground mist */
  drawAir(ctx, cam, env) {
    // ground mist drifting low across the playfield
    const mk = clamp(env.fog * 0.55 - 0.08);
    if (mk > 0.02) {
      const gy = this.groundAt(cam.x + W / 2), y = Math.round((gy > 0 ? gy : cam.y + H * 0.7) - cam.y - 46);
      const off = ((this.t * 5 * env.windDir + cam.x * 1.1) % this.mist.width + this.mist.width) % this.mist.width;
      drawTinted(ctx, this.mist, -off, y, mix(env.air, "#ffffff", 0.2), mk);
      drawTinted(ctx, this.mist, -off + this.mist.width, y, mix(env.air, "#ffffff", 0.2), mk);
    }
    const wc = css(mix("#c8d8e4", env.air, 0.3));
    for (const s of this.splash) {
      const x = Math.round(s.x - cam.x), y = Math.round(s.y - cam.y), k = s.life / 0.22;
      ctx.fillStyle = wc; ctx.globalAlpha = 0.8 * (1 - k);
      if (k < 0.4) { ctx.fillRect(x, y - 1, 1, 1); if (s.big) { ctx.fillRect(x - 1, y - 2, 1, 1); ctx.fillRect(x + 1, y - 2, 1, 1); } }
      else { ctx.fillRect(x - 1 - (s.big ? 1 : 0), y - 1 - Math.round(k * 2), 1, 1); ctx.fillRect(x + 1 + (s.big ? 1 : 0), y - 1 - Math.round(k * 2), 1, 1); }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = css(mix("#d8e8f0", env.air, 0.2));
    for (const d of this.drips) ctx.fillRect(Math.round(d.x - cam.x), Math.round(d.y - cam.y), 1, d.vy > 60 ? 2 : 1);
    for (const d of this.drift) {
      const x = Math.round(d.x - cam.x), y = Math.round(d.y - cam.y);
      ctx.fillStyle = d.c;
      ctx.fillRect(x, y, d.petal && Math.sin(d.ph * 4) > 0 ? 2 : 1, 1);
      if (!d.petal && Math.sin(d.ph * 0.7) > 0.6) { ctx.globalAlpha = 0.5; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); ctx.globalAlpha = 1; }
    }
  }
  /** precipitation in depth: far rain is thin and dim, near rain long and bright; snow in three depths */
  drawPrecip(ctx, cam, env) {
    const t = this.t;
    if (env.rain > 0.02) {
      const drizzle = env.drizzle > 0.5, slant = env.windDir * (0.15 + env.wind * 0.25);
      const layers = drizzle ? [[0.7, 60, 140, 1, 0.35]] : [[0.6, 110, 360, 3, 0.28], [1.15, 70, 520, 6, 0.5]];
      for (const [par, n0, sp, len, al] of layers) {
        const n = Math.floor(n0 * env.rain * (drizzle ? 2.2 : 1));
        ctx.fillStyle = cssA(hex(env.memory ? "#bfe8ff" : mix("#b4c4d0", env.air, 0.25)), al * (0.6 + env.rain * 0.4) * (1 - env.nightK * 0.5) + this.flash * 0.3);
        for (let i = 0; i < n; i++) {
          const s = sp * (0.85 + rand(i, 2, par) * 0.3), span = W + 80;
          const yy = ((rand(i, 3, par) * H + t * s - cam.y * par) % H + H) % H;
          const xx = (((rand(i, 1, par) * span + yy * slant + t * s * slant - cam.x * par) % span) + span) % span - 40;
          if (drizzle) { ctx.fillRect(Math.round(xx), Math.round(yy), 1, 1 + (i % 2)); continue; }
          const L = len + (i % 3);
          for (let k = 0; k < L; k++) ctx.fillRect(Math.round(xx + k * slant), Math.round(yy + k), 1, 1);
        }
      }
    }
    if (env.snow > 0.02) {
      for (const [par, n0, fall, size, al] of [[0.5, 70, 10, 1, 0.55], [1, 60, 18, 1, 0.85], [1.4, 18, 30, 2, 0.95]]) {
        ctx.fillStyle = cssA(hex("#f0f4fa"), al * (1 - env.nightK * 0.45));
        for (let i = 0; i < n0 * env.snow; i++) {
          const f = fall * (0.7 + rand(i, 4, par) * 0.6);
          const yy = ((rand(i, 2, par) * H + t * f - cam.y * par) % H + H) % H;
          const g = gustAt(rand(i, 1, par) * W + cam.x, env);
          const xx = ((rand(i, 1, par) * W + Math.sin(t * (0.5 + rand(i, 6) * 0.6) + i) * 6 + t * env.windDir * (6 + env.wind * 10) * par + g * 20 * env.windDir - cam.x * par) % W + W) % W;
          ctx.fillRect(Math.round(xx), Math.round(yy), size, size);
        }
      }
    }
  }
  /** after the lighting pass (so they glow in the dark): fireflies, golden/rose horizon light, lightning flash */
  drawGlow(ctx, cam, env) {
    // low sun: a warm glow from the sun's side, rose at dusk, gold at dawn
    const low = clamp(1 - Math.abs(env.hour - (env.hour < 12 ? 6.8 : 18)) / 1.8) * clamp(env.sun * 3) * (1 - env.cloud * 0.7);
    if (low > 0.02 && !this.area.data.interior) {
      // two fixed sprites cross-faded (a sprite per exact colour would fill the cache)
      const rose = env.hour < 12 ? 0 : clamp((env.hour - 17.4) / 1.2);
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (const [col, k] of [[env.hour < 12 ? "#ffcf8a" : "#ff9a62", 1 - rose], ["#ff7890", rose]]) {
        if (k * low < 0.01) continue;
        const spr = lightSprite(300, col, 7);
        ctx.globalAlpha = low * 0.24 * k;
        ctx.drawImage(spr, Math.round(-spr.width / 2 + 10), Math.round(H * 0.38 - spr.height / 2));
      }
      ctx.restore();
    }
    if (this.flies.length) {
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      const g = lightSprite(5, "#9ac83a", 3);
      for (const f of this.flies) {
        const on = f.on < 0.9 ? Math.sin((f.on / 0.9) * Math.PI) : 0;
        if (on <= 0.02) continue;
        const x = Math.round(f.x - cam.x), y = Math.round(f.y - cam.y);
        ctx.globalAlpha = on * 0.8; ctx.drawImage(g, x - 6, y - 6);
        ctx.globalAlpha = on; ctx.fillStyle = "#f0ffb0"; ctx.fillRect(x, y, 1, 1);
      }
      ctx.restore();
    }
    if (this.flash > 0) {
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = cssA(hex("#d8e0ff"), this.flash * 0.32); ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  }
  /** backdrop layer with the air's colour laid over it (depth + time of day + fog), and valley mist after it */
  drawLayer(ctx, L, i, n, cam, env) {
    const x = Math.round(cam.x * L.f), y = Math.round(cam.y * L.f);
    const depth = clamp(1 - L.f / 0.45);                                       // far layers 1 .. mid forest ~0
    const a = 0.04 + depth * 0.28 + env.fog * (0.18 + depth * 0.45) + env.nightK * 0.25 * depth + env.rain * 0.15;
    hazeLayer(ctx, L.canvas, -x, -y, env.air, a);
    // distant waterfalls: bright threads slide down the baked ribbon, each fall on its own speed
    if (L.falls) for (const f of L.falls) {
      const fx = f.x - x; if (fx < -4 || fx > W + 4) continue;
      ctx.fillStyle = cssA(mix("#f4fafa", env.air, 0.35 + a * 0.5), 0.75 * (1 - env.nightK * 0.6));
      const len = f.y1 - f.y0;
      for (let k = 0; k < f.w; k++) for (let j = 0; j < 4; j++) {
        const v = ((this.t * (22 + k * 5 + j * 3) + j * len / 4 + rand(f.x, k) * len) % len);
        ctx.fillRect(fx + k, Math.round(f.y0 - y + v), 1, 2 + (j % 2));
      }
    }
    this.drawValleyMist(ctx, L, cam, env, i);
  }
}

/** the lowest leaf pixel in a column of a tree (cached per tree), -1 if none */
function lowestLeaf(t, lx) {
  if (!t._low) {
    t._low = new Int16Array(t.w).fill(-1);
    for (let x = 0; x < t.w; x++) for (let y = t.h - 1; y >= 0; y--) if (t.mask[y * t.w + x]) { t._low[x] = y; break; }
  }
  return t._low[lx];
}
function alphaOf(canvas) {
  const c = canvas.getContext("2d"), d = c.getImageData(0, 0, canvas.width, canvas.height).data, A = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3];
  return A;
}
/** white mist texture: soft-topped banks of fbm noise, alpha quantized to 4 levels and dithered (stays pixel art) */
function makeMist(w, h, seed) {
  const [c, cx] = makeCanvas(w, h), im = cx.createImageData(w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = noise2(x * 0.012, y * 0.05, seed) * 0.6 + noise2(x * 0.035, y * 0.12, seed + 1) * 0.4;
    const v = clamp(y / (h * 0.55)) * clamp((h - y) / (h * 0.25));             // soft top, fading bottom
    let a = clamp((n - 0.35) * 2.2) * v;
    const q = Math.floor(a * 4) / 4 + (BAYER[((y & 3) << 2) | (x & 3)] < (a * 4) % 1 ? 0.25 : 0);
    const i = (y * w + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(q * 0.5 * 255);
  }
  cx.putImageData(im, 0, 0);
  return c;
}
function drawTinted(ctx, tex, x, y, color, a) {
  x = Math.round(x); y = Math.round(y);
  const sx = Math.max(0, -x), dx = Math.max(0, x), w = Math.min(W - dx, tex.width - sx);
  if (w <= 0) return;
  sctx.globalCompositeOperation = "copy"; sctx.globalAlpha = 1;
  sctx.drawImage(tex, sx, 0, w, tex.height, 0, 0, w, tex.height);
  sctx.globalCompositeOperation = "source-in"; sctx.fillStyle = css(hex(color)); sctx.fillRect(0, 0, W, H);
  sctx.globalCompositeOperation = "source-over";
  ctx.save(); ctx.globalAlpha = clamp(a);
  ctx.drawImage(sc, 0, 0, w, tex.height, dx, y, w, tex.height);
  ctx.restore();
}
