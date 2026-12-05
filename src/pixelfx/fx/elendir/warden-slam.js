// ELENDIR original — the Moss Warden's stone fist hits the floor: a flat shockwave of torn turf rolls both ways
// along the ground, chunks of stone and moss arc out, a green-gold flash from the heart-stone inside.
import { Rng, TAU, clamp, hex, fit, seg, Bits, B } from "../../core/index.js";

export const meta = {
  name: "Warden slam",
  desc: "A flat shockwave of turf rolls both ways, stone and moss chunks arc out, a green heart-light flashes.",
  tags: ["elendir", "boss", "slam", "ground", "shockwave", "one-shot"],
  size: [176, 72], origin: [88, 60], duration: 0.9, loop: false, fps: 24, bg: "ground",
  options: { palette: ["#1a1e16", "#2e3a24", "#4a5e34", "#7a8e4a", "#b8c87a"], stone: ["#3a3a40", "#5e5e66", "#8a8a92"], heart: "#b8f0a8", seed: 6 },
};

export function create(o) {
  const C = fit(o.palette, 5), S = fit(o.stone, 3), R = new Rng(o.seed), HE = hex(o.heart);
  const bits = new Bits({ ground: () => 0 });
  for (let i = 0; i < 12; i++) {
    const s = R.sign(), a = -Math.PI / 2 + s * R.range(0.3, 1.2), v = R.range(90, 190);
    bits.add({ kind: B.CHUNK, x: s * R.range(2, 10), y: -2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 1, drag: 0.4, bounce: 0.25, life: R.range(0.6, 0.9), a: R.range(0, TAU), va: s * R.range(6, 14), s: R.chance(0.4) ? 2 : 1, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]], col: R.chance(0.5) ? S[1] : C[2] });
  }
  return {
    update(dt) { bits.update(dt); },
    draw(p, tt) {
      const k = tt / meta.duration;
      // the rolling wave: turf heaves up in a travelling bump
      for (const side of [-1, 1]) {
        const front = 8 + 80 * seg(tt, 0, 0.6);
        for (let d = 0; d < front; d++) {
          const h = Math.max(0, 5 * Math.exp(-((front - d) ** 2) / 30) * (1 - k));
          for (let y = 0; y < h; y++) p.dot(side * d, -y, y > h - 1.5 ? C[4] : C[2 + (d % 2)], 1 - k * 0.8);
          if (h > 2 && d % 3 === 0) p.dot(side * d, -h - 2, C[3], 1 - k);
        }
      }
      for (const b of bits.list) { p.px(b.x, b.y, b.col || S[1]); if (b.s > 1) { p.px(b.x + 1, b.y, S[0]); p.px(b.x, b.y - 1, S[2]); } }
      p.glow(0, -8, 30, HE, 0.6 * (1 - seg(tt, 0, 0.4)));
      if (tt < 0.08) for (let x = -14; x <= 14; x++) p.px(x, -1, HE);
    },
  };
}
