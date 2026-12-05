// ELENDIR original — gathering pop: a puff of torn leaves and pollen spins out of a plant and settles,
// with a soft green-gold light that breathes once. Built with pixelfx's two buffers (color + light).
import { Rng, TAU, clamp, hex, at, fit, seg } from "../../core/index.js";

export const meta = {
  name: "Leaf burst",
  desc: "Torn leaves flutter out of a plucked plant and drift down, pollen motes rise in a breath of warm light.",
  tags: ["elendir", "gather", "leaf", "nature", "pickup", "one-shot"],
  size: [64, 56], origin: [32, 44], duration: 0.9, loop: false, fps: 24, bg: "ground",
  options: { palette: ["#1e2a1a", "#2f4a26", "#4a6e34", "#78964a", "#b4c070", "#e8e4a8"], pollen: "#f4e49a", seed: 3 },
};

export function create(o) {
  const C = fit(o.palette, 6), R = new Rng(o.seed), POL = hex(o.pollen);
  const leaves = Array.from({ length: 14 }, (_, i) => {
    const a = -Math.PI / 2 + R.range(-1.2, 1.2);
    const v = R.range(40, 85);
    return { x: R.range(-3, 3), y: -R.range(3, 8), vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: R.range(0, TAU), vr: R.range(-14, 14), size: R.chance(0.25) ? 3 : 2, tone: R.int(2, 5), ph: R.range(0, TAU), t0: R.range(0, 0.06) };
  });
  const motes = Array.from({ length: 7 }, () => ({ x: R.range(-6, 6), y: -R.range(4, 10), vy: -R.range(10, 22), ph: R.range(0, TAU), t0: R.range(0.05, 0.25) }));
  let t = 0;
  return {
    update(dt) {
      t += dt;
      for (const l of leaves) {
        if (t < l.t0) continue;
        // air drag makes them flutter: fast out, then a swaying fall
        l.vx -= l.vx * 3.2 * dt; l.vy += (110 - l.vy * 2.4) * dt;
        l.x += (l.vx + Math.sin(t * 9 + l.ph) * 14) * dt; l.y += l.vy * dt; l.rot += l.vr * dt;
        if (l.y > 0) { l.y = 0; l.vy = 0; l.vx *= 0.5; }
      }
      for (const m of motes) if (t > m.t0) { m.y += m.vy * dt; m.x += Math.sin(t * 5 + m.ph) * 6 * dt; }
    },
    draw(p, tt) {
      const breath = Math.sin(clamp(tt / 0.5) * Math.PI);
      p.glow(0, -6, 22, C[4], 0.22 * breath);
      for (const l of leaves) {
        if (tt < l.t0) continue;
        const k = 1 - seg(tt, 0.55, 0.9);
        const c = C[l.tone - (Math.sin(l.rot) < 0 ? 1 : 0)];
        const dx = Math.round(Math.cos(l.rot)), dy = Math.round(Math.sin(l.rot));
        // a leaf is a 2-3px sliver that turns: its long axis follows rot, a darker vein side
        p.dot(l.x, l.y, c, k); p.dot(l.x + dx, l.y + dy, C[l.tone - 1], k);
        if (l.size > 2) p.dot(l.x - dx, l.y - dy, C[Math.max(1, l.tone - 2)], k);
        if (Math.cos(l.rot * 2) > 0.92) p.dot(l.x, l.y, C[5], k * 0.8); // a glint as a leaf turns face-on
      }
      for (const m of motes) {
        if (tt < m.t0) continue;
        const k = 1 - seg(tt, m.t0 + 0.3, 0.9);
        p.dot(m.x, m.y, POL, k); p.light(m.x, m.y, POL, 0.5 * k);
      }
    },
  };
}
