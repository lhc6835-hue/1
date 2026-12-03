// ELENDIR original — the gloomspore's breath: a slow purple-grey cloud with sickly glowing specks that
// swells, drifts on a little wind and sours to nothing. Looping while the attack lasts.
import { Rng, TAU, clamp, hex, fit, seg, noise2 } from "../../core/index.js";

export const meta = {
  name: "Spore cloud",
  desc: "A lumpy violet-grey cloud swells and drifts, sickly green specks glimmer inside it.",
  tags: ["elendir", "poison", "spore", "cloud", "enemy", "one-shot"],
  size: [72, 56], origin: [36, 40], duration: 1.4, loop: false, fps: 20, bg: "ground",
  options: { palette: ["#1e1824", "#3a2e44", "#5a4a62", "#7a6a7e"], speck: "#b8e070", seed: 8 },
};

export function create(o) {
  const C = fit(o.palette, 4), R = new Rng(o.seed), SP = hex(o.speck);
  const lumps = Array.from({ length: 9 }, () => ({ x: R.range(-8, 8), y: -R.range(2, 12), r: R.range(4, 7), vx: R.range(-6, 10), vy: -R.range(2, 8), ph: R.range(0, TAU) }));
  const specks = Array.from({ length: 14 }, () => ({ x: R.range(-14, 14), y: -R.range(2, 22), ph: R.range(0, TAU) }));
  return {
    draw(p, tt) {
      const k = tt / meta.duration, grow = clamp(tt / 0.35), fade = 1 - seg(tt, 0.7, 1.4);
      for (const L of lumps) {
        const x = L.x + L.vx * tt, y = L.y + L.vy * tt, r = L.r * (0.4 + grow * 0.8 + k * 0.4);
        p.circle(x, y, r, C[1], 0.75 * fade);
        p.circle(x - r * 0.25, y - r * 0.3, r * 0.6, C[2], 0.7 * fade);
        p.dot(x - r * 0.4, y - r * 0.6, C[3], fade);
      }
      for (const s of specks) {
        const on = Math.sin(tt * 14 + s.ph) > 0.2;
        if (!on) continue;
        const x = s.x * (0.5 + grow * 0.6) + tt * 4, y = s.y * (0.5 + grow * 0.6) - tt * 5;
        p.dot(x, y, SP, fade); p.light(x, y, SP, 0.3 * fade);
      }
    },
  };
}
