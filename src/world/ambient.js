// Ambient life: the small things that keep a still forest breathing. Each has its own rhythm so nothing pulses
// together, and each lives in a specific place (leaves fall from real crowns, gnats hover in light, birds cross
// between the mid-forest trees, mist drifts along the far ground).
import { W, H, rand, clamp, cssA, hex, mix } from "../core/util.js";
import { gustAt } from "../time/clock.js";

export class Ambient {
  constructor(area) {
    this.area = area;
    this.leaves = []; this.birds = []; this.gnats = []; this.t = 0;
    this.leafCols = [area.pal.leaf[3], area.pal.leaf[4], area.pal.leaf[5], area.pal.leaf2[4], "#a88a3a"].map(hex);
    this.wisps = Array.from({ length: 7 }, (_, i) => ({ x: rand(i, 1) * W * 2, y: 0.48 + rand(i, 2) * 0.22, w: 80 + rand(i, 3) * 160, sp: 2 + rand(i, 4) * 4, a: 0.05 + rand(i, 5) * 0.06, f: 0.25 + rand(i, 6) * 0.2 }));
    this.nextBird = 4;
  }
  solid(x, y) { const t = this.area.map.at(x, y); return t >= 1 && t <= 8; }
  groundAt(x, y0, y1) { for (let y = Math.max(0, y0); y < y1; y += 2) if (this.solid(x, y)) return y; return null; }
  update(dt, cam, env) {
    this.t += dt;
    const area = this.area;
    // falling leaves: born inside a crown on screen, flutter down, settle on the ground and fade
    const gMid = gustAt(cam.x + W / 2, env);
    if (area.trees.length && this.leaves.length < 14 + Math.round(gMid * 10) && Math.random() < dt * (0.9 + env.wind * 2 + gMid * 6) * (area.season === "autumn" ? 1.8 : 1)) {
      const vis = area.trees.filter((t) => t.x > cam.x - 60 && t.x < cam.x + W + 60);
      if (vis.length) {
        const t = vis[(Math.random() * vis.length) | 0];
        const lx = t.x - t.ax + Math.random() * t.w, ly = t.y - t.ay + Math.random() * t.h * 0.5;
        this.leaves.push({ x: lx, y: ly, vy: 6 + Math.random() * 6, ph: Math.random() * 6, c: this.leafCols[(Math.random() * this.leafCols.length) | 0], life: 0, landed: 0 });
      }
    }
    for (const l of this.leaves) {
      if (l.landed) { l.landed += dt; continue; }
      l.life += dt;
      l.x += (Math.sin(l.life * 2.1 + l.ph) * 9 + env.windDir * (env.wind * 14 + gustAt(l.x, env) * 40)) * dt;
      l.y += l.vy * dt * (0.7 + 0.3 * Math.abs(Math.sin(l.life * 2.1 + l.ph)));
      if (this.solid(l.x, l.y + 1)) l.landed = 0.001;
      if (l.life > 30) l.landed = 99;
    }
    this.leaves = this.leaves.filter((l) => l.landed < 4);
    // gnats: little clouds hovering where the light reaches the ground
    if (this.gnats.length < 3 && area.sun && Math.random() < dt * 0.5) {
      const x = cam.x + Math.random() * W, gy = this.groundAt(x, cam.y, cam.y + H);
      if (gy !== null && gy > 8) {
        const i = Math.round(gy - 6) * area.sun.Wm + Math.round(x);
        if (area.sun.T[i] > 0.45) this.gnats.push({ x, y: gy - 10 - Math.random() * 8, n: 5 + ((Math.random() * 5) | 0), life: 0, dur: 8 + Math.random() * 8, ph: Math.random() * 9 });
      }
    }
    for (const g of this.gnats) g.life += dt;
    this.gnats = this.gnats.filter((g) => g.life < g.dur && g.x > cam.x - 40 && g.x < cam.x + W + 40);
    // birds: now and then one crosses the mid forest, flapping in bursts and gliding between
    this.nextBird -= dt;
    if (this.nextBird <= 0 && !env.night) {
      this.nextBird = 6 + Math.random() * 12;
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.birds.push({ x: dir > 0 ? -10 : W + 10, y: 30 + Math.random() * 70, dir, sp: 40 + Math.random() * 30, ph: Math.random() * 6, dip: Math.random() * 6 });
    }
    for (const b of this.birds) { b.x += b.dir * b.sp * dt; b.ph += dt; }
    this.birds = this.birds.filter((b) => b.x > -20 && b.x < W + 20);
    for (const w of this.wisps) w.x += w.sp * dt;
    area.atmos?.update(dt, cam, env);
  }
  /** behind the playfield: mist wisps over the far forest, birds crossing between mid trees */
  drawBack(ctx, cam, env) {
    const fogK = 0.6 + env.fog * 1.5;
    for (const w of this.wisps) {
      const span = W * 2 + w.w, x = (((w.x - cam.x * w.f) % span) + span) % span - w.w, y = Math.round(H * w.y - cam.y * w.f * 0.3);
      // a soft lens of mist: stacked rows, wider in the middle
      for (let r = -4; r <= 4; r++) {
        const k = 1 - Math.abs(r) / 5, ww = w.w * (0.6 + 0.4 * k);
        ctx.fillStyle = cssA(hex(env.fogColor || "#c8d4d0"), w.a * k * fogK);
        ctx.fillRect(Math.round(x + (w.w - ww) / 2), y + r * 2, Math.round(ww), 2);
      }
    }
    for (const b of this.birds) {
      const flap = Math.sin(b.ph * 14) > 0 && Math.sin(b.ph * 1.3 + b.dip) > -0.3;
      const x = Math.round(b.x), y = Math.round(b.y + Math.sin(b.ph * 1.3 + b.dip) * 3);
      ctx.fillStyle = "#2a3430";
      ctx.fillRect(x, y, 2, 1);
      if (flap) { ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 2, y - 1, 1, 1); } else { ctx.fillRect(x - 1, y + 1, 1, 1); ctx.fillRect(x + 2, y + 1, 1, 1); }
    }
  }
  /** in the playfield: leaves and gnats */
  drawFront(ctx, cam, env) {
    for (const l of this.leaves) {
      const x = Math.round(l.x - cam.x), y = Math.round(l.y - cam.y);
      if (x < -4 || x > W + 4) continue;
      const a = l.landed ? clamp(1 - l.landed / 4) : 1;
      // the leaf turns as it falls: 2px wide, then edge-on 1px
      const edge = !l.landed && Math.sin(l.life * 4 + l.ph) > 0.3;
      ctx.fillStyle = cssA(l.c, a);
      ctx.fillRect(x, y, edge ? 1 : 2, 1);
      if (!edge && !l.landed) { ctx.fillStyle = cssA(mix(l.c, "#000000", 0.35), a); ctx.fillRect(x + 1, y + 1, 1, 1); }
    }
    for (const g of this.gnats) {
      const fade = clamp(Math.min(g.life, g.dur - g.life));
      for (let i = 0; i < g.n; i++) {
        const x = g.x + Math.sin(this.t * (3 + i) + g.ph + i * 2) * 5, y = g.y + Math.sin(this.t * (4.3 + i * 0.7) + i) * 3;
        ctx.fillStyle = `rgba(240,230,190,${0.7 * fade * env.sun})`;
        ctx.fillRect(Math.round(x - cam.x), Math.round(y - cam.y), 1, 1);
      }
    }
  }
}
