// ELENDIR original — growth (level up / new ability / promise kept): warm motes stream up around a body in
// a slow double helix, a band of light climbs from feet to head, a star blinks at the top.
import { Rng, TAU, clamp, hex, fit, seg, ease, sparkle } from "../../core/index.js";

export const meta = {
  name: "Rising motes",
  desc: "Warm motes spiral up a body in a double helix, a band of light climbs from feet to crown, a star blinks.",
  tags: ["elendir", "levelup", "buff", "heal", "holy", "one-shot"],
  size: [64, 80], origin: [32, 70], duration: 1.4, loop: false, fps: 24, bg: "dark",
  options: { palette: ["#4a2a12", "#a8641e", "#e8a83a", "#ffe08a", "#ffffff"], seed: 9 },
};

export function create(o) {
  const C = fit(o.palette, 5), R = new Rng(o.seed);
  const motes = Array.from({ length: 26 }, (_, i) => ({ s: i % 2, t0: R.range(0, 0.7), sp: R.range(26, 40), ph: R.range(0, TAU) }));
  return {
    draw(p, tt) {
      const k = tt / meta.duration;
      const bandY = -ease.outCubic(seg(tt, 0.1, 0.8)) * 30;
      if (tt < 0.9) for (let x = -7; x <= 7; x++) { p.dot(x, bandY, C[3], (1 - Math.abs(x) / 8) * (1 - seg(tt, 0.6, 0.9))); p.light(x, bandY, C[2], 0.25); }
      for (const m of motes) {
        const u = tt - m.t0; if (u < 0) continue;
        const y = -u * m.sp, a = u * 5 + m.s * Math.PI + m.ph * 0.2, x = Math.cos(a) * (7 + u * 2);
        const front = Math.sin(a) > 0, f = 1 - seg(u, 0.5, 0.9);
        p.dot(x, y, front ? C[4] : C[2], f * (1 - seg(k, 0.85, 1))); p.light(x, y, C[2], 0.35 * f);
      }
      const st = seg(tt, 0.7, 1.2);
      if (st > 0 && st < 1) sparkle(p, 0, -34, Math.round(4 * Math.sin(st * Math.PI)), C[3], C[4], 0.5);
      p.glow(0, -14, 26, C[2], 0.25 * Math.sin(k * Math.PI));
    },
  };
}
