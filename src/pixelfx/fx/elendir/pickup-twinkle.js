// ELENDIR original — an item lifted into the bag: a quick four-point twinkle and a ring that snaps inward.
import { Rng, TAU, clamp, hex, fit, seg, sparkle } from "../../core/index.js";

export const meta = {
  name: "Pickup twinkle",
  desc: "A ring snaps inward to a four-point twinkle that blinks twice.",
  tags: ["elendir", "pickup", "twinkle", "ui", "one-shot"],
  size: [32, 32], origin: [16, 16], duration: 0.45, loop: false, fps: 24, bg: "dark",
  options: { palette: ["#6a5a2a", "#c8a84a", "#fff0a8", "#ffffff"], seed: 1 },
};

export function create(o) {
  const C = fit(o.palette, 4);
  return {
    draw(p, tt) {
      const r = 10 * (1 - seg(tt, 0, 0.18));
      if (r > 1) for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; p.dot(Math.cos(a) * r, Math.sin(a) * r, C[2], 0.8); }
      const s = seg(tt, 0.12, 0.45), arm = Math.round(4 * Math.sin(s * Math.PI * 2) ** 2);
      if (s > 0 && arm > 0) sparkle(p, 0, 0, arm, C[2], C[3], 0.6);
    },
  };
}
