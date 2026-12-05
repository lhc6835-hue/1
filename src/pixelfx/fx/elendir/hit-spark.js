// ELENDIR original — struck flesh / bark / moss: a 2-frame white star, three ink wedges, and chips of the
// target's own color flung back (option `chip`), so a hit on a thornwasp and a hit on the warden read differently.
import { Rng, TAU, clamp, hex, fit, seg, sparkle } from "../../core/index.js";

export const meta = {
  name: "Hit spark",
  desc: "A hard white star with ink wedges, chips of the target's color flung away and a quick warm light.",
  tags: ["elendir", "hit", "impact", "spark", "one-shot"],
  size: [48, 48], origin: [24, 24], duration: 0.3, loop: false, fps: 30, bg: "dark",
  options: { palette: ["#0b0910", "#5a2a22", "#c86a3a", "#f8d890", "#ffffff"], chip: "#6a8a3a", seed: 7 },
};

export function create(o) {
  const C = fit(o.palette, 5), R = new Rng(o.seed), CH = hex(o.chip);
  const wedges = Array.from({ length: 4 }, (_, i) => ({ a: (i / 4) * TAU + R.range(-0.3, 0.3) + 0.4, l: R.range(5, 9) }));
  const chips = Array.from({ length: 7 }, () => { const a = R.range(-2.6, -0.5); const v = R.range(50, 110); return { vx: Math.cos(a) * v * (R.chance(0.5) ? 1 : -1), vy: Math.sin(a) * v, s: R.chance(0.3) ? 2 : 1 }; });
  return {
    draw(p, tt) {
      const k = tt / meta.duration;
      if (tt < 0.07) { sparkle(p, 0, 0, 5, C[3], C[4], 0.9); p.disc(0, 0, 2, C[4]); }
      else if (tt < 0.13) { sparkle(p, 0, 0, 3, C[2], C[3], 0.5); }
      for (const w of wedges) {
        const s = seg(tt, 0, 0.16), l = w.l * Math.sin(s * Math.PI);
        if (l < 1) continue;
        p.line(Math.cos(w.a) * 4, Math.sin(w.a) * 4, Math.cos(w.a) * (4 + l), Math.sin(w.a) * (4 + l), C[0]);
      }
      for (const c of chips) {
        const x = c.vx * tt, y = c.vy * tt + 300 * tt * tt;
        p.dot(x, y, CH, 1 - k); if (c.s > 1) p.dot(x + 1, y, CH, 1 - k);
      }
      p.glow(0, 0, 14, C[3], 0.5 * (1 - k));
    },
  };
}
