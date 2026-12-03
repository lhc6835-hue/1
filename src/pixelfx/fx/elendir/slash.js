// ELENDIR original — a sword arc. Not a glowing anime crescent: a thin bright edge that leads, a smear of
// cooler steel behind it, and a few dust flecks the blade drags along. option `heavy` widens and lengthens it.
import { Rng, TAU, clamp, hex, fit, seg, ease } from "../../core/index.js";

export const meta = {
  name: "Blade arc",
  desc: "A short steel arc: white leading edge, cool smear that tears into pixels, flecks of dust thrown off the tip.",
  tags: ["elendir", "slash", "sword", "melee", "attack", "one-shot"],
  size: [64, 48], origin: [16, 30], duration: 0.22, loop: false, fps: 30, bg: "dark",
  options: { palette: ["#2a3040", "#4a5870", "#8296b0", "#c4d2e0", "#ffffff"], heavy: 0, up: 0, seed: 5 },
};

export function create(o) {
  const C = fit(o.palette, 5), R = new Rng(o.seed), H = o.heavy ? 1 : 0;
  const r0 = 13 + H * 5, a0 = o.up ? 0.9 : -1.7, a1 = o.up ? -1.6 : 0.9 + H * 0.5;
  const flecks = Array.from({ length: 5 + H * 4 }, () => ({ a: R.range(0, 1), d: R.range(-2, 3), v: R.range(30, 70), c: R.int(1, 3) }));
  return {
    draw(p, tt) {
      const D = meta.duration, k = tt / D;
      const head = ease.outCubic(clamp(k / 0.55)), tail = ease.inQuad(clamp((k - 0.15) / 0.85));
      const ha = a0 + (a1 - a0) * head, ta = a0 + (a1 - a0) * tail;
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, a = ta + (ha - ta) * u;
        const thick = Math.round((1 + H * 1.5) * Math.sin(u * Math.PI) + u * 2);
        for (let w = 0; w <= thick; w++) {
          const r = r0 - w;
          const x = Math.cos(a) * r * 1.15, y = Math.sin(a) * r * 0.85;
          const c = w === 0 ? (u > 0.85 ? C[4] : C[3]) : w === 1 ? C[2] : C[1];
          // the smear tears apart toward its tail
          const tear = (1 - u) * 0.9 + k * 0.3 + seg(k, 0.8, 1) * 2;
          p.dot(x, y, c, w === 0 ? 1 - tear * 0.4 : 1 - tear);
        }
        if (u > 0.8) p.light(Math.cos(a) * r0 * 1.15, Math.sin(a) * r0 * 0.85, C[3], 0.4 * (1 - k));
      }
      for (const f of flecks) {
        const a = ta + (ha - ta) * f.a, s = seg(tt, 0.04, D);
        const x = Math.cos(a) * (r0 + f.d + f.v * s * 0.2) * 1.15, y = Math.sin(a) * (r0 + f.d + f.v * s * 0.2) * 0.85;
        p.dot(x, y, C[f.c], (1 - s) * (1 - seg(tt, D * 0.8, D)));
      }
    },
  };
}
