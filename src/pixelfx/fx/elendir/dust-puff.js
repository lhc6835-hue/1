// ELENDIR original — footfall / landing dust. Lumps of dust roll outward along the ground (y = 0) and lift as they
// thin; `big` makes a heavy landing with a few grit pebbles. Earth tones so it reads on soil and stone.
import { Rng, TAU, clamp, hex, fit, seg } from "../../core/index.js";

export const meta = {
  name: "Dust puff",
  desc: "Dust lumps roll outward along the ground and lift as they thin; heavy landings kick grit.",
  tags: ["elendir", "dust", "landing", "step", "ground", "one-shot"],
  size: [64, 32], origin: [32, 26], duration: 0.55, loop: false, fps: 24, bg: "ground",
  options: { palette: ["#3a3028", "#5e5040", "#8a7a64", "#b4a48a"], big: 0, dir: 0, seed: 4 },
};

export function create(o) {
  const C = fit(o.palette, 4), R = new Rng(o.seed), big = o.big ? 1 : 0;
  const n = 6 + big * 6;
  const puffs = Array.from({ length: n }, (_, i) => {
    const side = o.dir ? o.dir : i % 2 ? 1 : -1;
    return { x: side * R.range(1, 3), y: -1, vx: side * R.range(18, 46) * (1 + big * 0.6), vy: -R.range(2, 10), r: R.range(1.4, 2.6) * (1 + big * 0.5), lift: R.range(6, 14) };
  });
  const grit = big ? Array.from({ length: 5 }, () => ({ x: 0, y: -1, vx: R.range(-60, 60), vy: -R.range(40, 90) })) : [];
  let t = 0;
  return {
    update(dt) {
      t += dt;
      for (const q of puffs) { q.vx -= q.vx * 4 * dt; q.vy -= q.vy * 3 * dt + q.lift * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
      for (const g of grit) { g.vy += 500 * dt; g.x += g.vx * dt; g.y = Math.min(0, g.y + g.vy * dt); }
    },
    draw(p, tt) {
      const k = tt / meta.duration;
      for (const q of puffs) {
        const r = q.r * (1 + k * 0.8), a = 1 - k;
        p.circle(q.x, q.y, r, C[2], a * 0.9);
        p.dot(q.x - r * 0.3, q.y - r * 0.5, C[3], a);       // lit top
        p.dot(q.x + r * 0.3, q.y + r * 0.4, C[1], a);
      }
      for (const g of grit) p.dot(g.x, g.y, C[0], 1 - seg(tt, 0.3, 0.55));
    },
  };
}
