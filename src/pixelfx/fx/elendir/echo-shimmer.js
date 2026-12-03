// ELENDIR original — a memory echo standing in the world (looping): a translucent column of cold light with
// slow horizontal scanline gaps, motes drifting up and a faint ring on the ground. Marks something to remember.
import { Rng, TAU, clamp, hex, fit, seg } from "../../core/index.js";

export const meta = {
  name: "Echo shimmer",
  desc: "A faint column of cold light with drifting scan gaps, rising motes and a ground ring; loops.",
  tags: ["elendir", "memory", "echo", "ghost", "loop", "ambient"],
  size: [48, 64], origin: [24, 56], duration: 2.4, loop: true, fps: 12, bg: "dark",
  options: { palette: ["#1a2a4a", "#3a5a8a", "#7aa8d8", "#c8e8ff"], seed: 13 },
};

export function create(o) {
  const C = fit(o.palette, 4), R = new Rng(o.seed);
  const motes = Array.from({ length: 10 }, () => ({ x: R.range(-6, 6), ph: R.range(0, 1), sp: R.range(0.6, 1.1) }));
  return {
    draw(p, tt) {
      const ph = tt / meta.duration;
      for (let y = 0; y < 30; y++) {
        const gap = Math.sin(y * 0.7 - ph * TAU * 2) > 0.75;
        if (gap) continue;
        const w = 3 + Math.sin(y * 0.3 + ph * TAU) * 1.2;
        for (let x = -w; x <= w; x++) p.dot(x, -y, Math.abs(x) < 1 ? C[3] : C[2], 0.22 * (1 - y / 34));
        p.light(0, -y, C[1], 0.12);
      }
      for (const m of motes) {
        const u = (ph * m.sp + m.ph) % 1, y = -u * 36;
        p.dot(m.x + Math.sin(u * 9) * 1.5, y, C[3], 1 - u); p.light(m.x, y, C[2], 0.3 * (1 - u));
      }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, r = 8 + Math.sin(ph * TAU) * 1; p.dot(Math.cos(a) * r, Math.sin(a) * 2, C[2], 0.5); }
    },
  };
}
