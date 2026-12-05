// ELENDIR original — a body entering water: a crown of droplets, a white lip, foam rings that slide outward
// on the surface line (y = 0) and droplets that fall back and leave tiny rings.
import { Rng, TAU, clamp, hex, fit, seg } from "../../core/index.js";

export const meta = {
  name: "Water splash",
  desc: "A crown of droplets rises and falls back, a white lip and foam rings slide along the water line.",
  tags: ["elendir", "water", "splash", "liquid", "one-shot"],
  size: [80, 56], origin: [40, 44], duration: 0.8, loop: false, fps: 24, bg: "dark",
  options: { palette: ["#123a4e", "#226c84", "#5aa8bc", "#a8e0e8", "#ffffff"], power: 1, seed: 2 },
};

export function create(o) {
  const C = fit(o.palette, 5), R = new Rng(o.seed), pw = clamp(o.power, 0.4, 1.6);
  const drops = Array.from({ length: Math.round(14 * pw) }, () => { const a = -Math.PI / 2 + R.range(-1.1, 1.1); const v = R.range(60, 130) * pw; return { x: R.range(-4, 4), y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, alive: true, land: -1, s: R.chance(0.3) ? 2 : 1 }; });
  let t = 0;
  return {
    update(dt) {
      t += dt;
      for (const d of drops) {
        if (!d.alive) continue;
        d.vy += 520 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.y > 0 && d.vy > 0) { d.alive = false; d.land = t; d.y = 0; }
      }
    },
    draw(p, tt) {
      const k = tt / meta.duration;
      // lip: a short white column that collapses
      const lip = Math.max(0, 7 * pw * Math.sin(seg(tt, 0, 0.3) * Math.PI));
      for (let y = 0; y < lip; y++) { p.px(-1, -y, C[3]); p.px(0, -y, C[4]); p.px(1, -y, C[3]); }
      // foam rings along the surface
      for (const [d, sp] of [[0, 38], [0.1, 26]]) {
        const s = seg(tt, d, 0.8), r = 3 + sp * s * pw;
        for (const side of [-1, 1]) { if (s >= 0.97) continue; p.dot(side * r, 0, C[4], 1 - s); p.dot(side * (r - 1), 0, C[3], 1 - s); p.dot(side * (r - 2), 1, C[2], (1 - s) * 0.7); }
      }
      for (const d of drops) {
        if (d.alive) { const e = 1 - seg(k, 0.85, 1); p.dot(d.x, d.y, d.vy < 0 ? C[4] : C[3], e); if (d.s > 1) p.dot(d.x, d.y - 1, C[2], e); }
        else { const s = seg(tt, d.land, d.land + 0.25); if (s < 1 && k < 0.95) { p.dot(d.x - 1 - s * 2, 0, C[3], 1 - s); p.dot(d.x + 1 + s * 2, 0, C[3], 1 - s); } }
      }
      p.glow(0, -2, 12, C[2], 0.15 * (1 - k));
    },
  };
}
