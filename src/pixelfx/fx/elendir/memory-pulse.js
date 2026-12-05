// ELENDIR original — the Memory Lantern's light (skill). A ring of pale cyan expands in two thin bands,
// glyph-like motes peel off its rim and hang, and a cold light floods out and recedes. It reveals and burns shadows.
import { Rng, TAU, clamp, hex, fit, seg, ease, at } from "../../core/index.js";

export const meta = {
  name: "Memory pulse",
  desc: "Two thin cyan rings sweep outward from a lantern, rune motes peel off and hover, cold light floods and recedes.",
  tags: ["elendir", "skill", "memory", "light", "ring", "reveal", "one-shot"],
  size: [176, 120], origin: [88, 70], duration: 1.1, loop: false, fps: 24, bg: "dark",
  options: { palette: ["#0e1a2a", "#1e3e5e", "#3a7aa0", "#6ac0d8", "#b8f0f8", "#ffffff"], R: 70, seed: 11 },
};

export function create(o) {
  const C = fit(o.palette, 6), Rr = new Rng(o.seed), RAD = o.R;
  const motes = Array.from({ length: 22 }, () => ({ a: Rr.range(0, TAU), at: Rr.range(0.25, 0.95), drift: Rr.range(-8, -18), glyph: Rr.int(0, 3), ph: Rr.range(0, TAU) }));
  const GL = [[[0, 0], [0, 1], [0, 2], [1, 1]], [[0, 0], [1, 0], [1, 1], [1, 2]], [[0, 1], [1, 0], [2, 1], [1, 2]], [[0, 0], [1, 1], [2, 2]]];
  return {
    draw(p, tt) {
      const k = tt / meta.duration;
      p.glow(0, -6, RAD * 0.9 * (0.5 + 0.5 * ease.outCubic(clamp(k * 2))), C[3], 0.45 * (1 - ease.inQuad(k)));
      p.glow(0, -8, 10, C[5], 0.8 * (1 - seg(tt, 0, 0.35)));
      for (const [d, w] of [[0, 1], [0.12, 0]]) {
        const s = ease.outCubic(seg(tt, d, d + 0.7)), r = RAD * s;
        if (s <= 0 || s >= 1) continue;
        const n = Math.max(16, Math.floor(r * 4));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.62 - 6;
          const fade = 1 - s;
          p.dot(x, y, w ? C[4] : C[3], fade * 1.3);
          if (w && i % 3 === 0) p.light(x, y, C[3], 0.35 * fade);
        }
      }
      for (const m of motes) {
        const born = m.at * 0.7, life = seg(tt, born, born + 0.5);
        if (tt < born) continue;
        const r = RAD * ease.outCubic(seg(born, 0, 0.7)) * 0.95;
        const x = Math.cos(m.a) * r, y = Math.sin(m.a) * r * 0.62 - 6 + m.drift * life;
        const c = life < 0.5 ? C[5] : C[4], a = 1 - seg(tt, born + 0.25, born + 0.55);
        for (const [gx, gy] of GL[m.glyph]) p.dot(x + gx, y + gy, c, a * (1 - seg(k, 0.85, 1)));
        p.light(x, y, C[3], 0.3 * a);
      }
    },
  };
}
