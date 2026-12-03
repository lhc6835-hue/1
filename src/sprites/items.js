// Held items, painted in the hand along an angle (0 = pointing up, +PI/2 = pointing forward, model space).
// Each has its own materials: steel with a single bright edge, brass with a hot spot, wood with grain, leather.
import { RAMP } from "./rig.js";
import { hex, mix } from "../core/util.js";

const dir = (a) => [Math.sin(a), -Math.cos(a)];
const along = (h, a, d) => { const v = dir(a); return [h[0] + v[0] * d, h[1] + v[1] * d]; };

export function paintItem(C, kind, h, a, P) {
  const STEEL = RAMP("#8a96a6"), BRASS = RAMP("#b8903e"), WOOD = RAMP("#7a5636"), LEATHER = RAMP("#4a3020");
  switch (kind) {
    case "sword": case "ironsword": {
      const blade = kind === "ironsword" ? RAMP("#9aa6b6") : STEEL, L = kind === "ironsword" ? 13 : 11;
      C.limb(along(h, a, -2.2), along(h, a, 0.4), 0.6, 0.6, LEATHER);                       // grip
      const g0 = along(h, a, 1.2), perp = dir(a + Math.PI / 2);
      C.limb([g0[0] - perp[0] * 2, g0[1] - perp[1] * 2], [g0[0] + perp[0] * 2, g0[1] + perp[1] * 2], 0.55, 0.55, BRASS, { bias: 0.2 });
      C.limb(along(h, a, 1.6), along(h, a, L), 0.95, 0.45, blade, { fill: (t, lv, e) => (e < 0.45 && t < 0.92 ? blade[3] : null) });
      const tip = along(h, a, L);
      if (P.gleam) C.put(C.sx(tip[0]), C.sy(tip[1]), hex("#ffffff"));
      break;
    }
    case "spear": {
      C.limb(along(h, a, -12), along(h, a, 10), 0.55, 0.55, WOOD);
      C.limb(along(h, a, 10), along(h, a, 15), 1.1, 0.2, STEEL, { bias: 0.2 });
      const r = along(h, a, 9.6); C.limb(r, along(h, a, 10.4), 0.9, 0.9, RAMP("#7a3a4a"));
      break;
    }
    case "staff": C.limb(along(h, a, -10), along(h, a, 12), 0.6, 0.7, WOOD); C.limb(along(h, a, 11), along(h, a, 13.5), 1.4, 1.2, RAMP("#6ab0c8"), { bias: 0.3 }); break;
    case "rod": {
      C.limb(along(h, a, -3), along(h, a, 14), 0.55, 0.35, WOOD);
      const tip = along(h, a, 14);
      if (!P.noLine) for (let i = 0; i < 6; i++) C.put(C.sx(tip[0] + i * 0.3), C.sy(tip[1] + i), hex("#d8d8d0"));
      break;
    }
    case "axe": case "pickaxe": case "hammer": {
      const hd = along(h, a, 8);
      C.limb(along(h, a, -1.5), hd, 0.55, 0.55, WOOD);
      const p = dir(a + Math.PI / 2);
      if (kind === "axe") C.limb(hd, [hd[0] + p[0] * 3, hd[1] + p[1] * 3], 1.6, 1.0, STEEL, { bias: 0.15 });
      else if (kind === "pickaxe") C.limb([hd[0] - p[0] * 4, hd[1] - p[1] * 4 + 1], [hd[0] + p[0] * 4, hd[1] + p[1] * 4 + 1], 0.7, 0.5, STEEL);
      else C.limb([hd[0] - p[0] * 2, hd[1] - p[1] * 2], [hd[0] + p[0] * 2, hd[1] + p[1] * 2], 1.5, 1.5, RAMP("#4a4e58"));
      break;
    }
    case "ladle": C.limb(h, along(h, a, 7), 0.45, 0.45, WOOD); { const e = along(h, a, 8); C.limb(e, [e[0] + 0.5, e[1] + 0.5], 1.4, 1.2, WOOD); } break;
    case "lantern": case "memorylantern": {
      const top = [h[0] + 0.3, h[1] + 1], body = [h[0] + 0.3, h[1] + 3.6];
      C.limb(h, top, 0.35, 0.35, RAMP("#3a3028"));
      C.limb(body, [body[0], body[1] + 2.4], 1.8, 1.8, RAMP("#3a3226"));
      const glow = kind === "memorylantern" ? "#9af0ff" : "#ffd070";
      C.limb([body[0], body[1] + 0.6], [body[0], body[1] + 1.8], 0.9, 0.9, RAMP(glow), { bias: 0.6 });
      break;
    }
    case "book": { const c = along(h, a, 1.5); C.poly([[c[0] - 2, c[1] - 1.4], [c[0] + 2.5, c[1] - 1.8], [c[0] + 2.5, c[1] + 0.8], [c[0] - 2, c[1] + 1.2]], (mx, my) => (my < c[1] - 0.8 ? hex("#e8dcc0") : C.tone(RAMP("#6a2a2a"), 0))); break; }
    case "quill": C.limb(h, along(h, a, 5), 0.3, 0.6, RAMP("#e8e0d0")); break;
    case "basket": { const c = [h[0], h[1] + 3]; C.limb([c[0] - 2, c[1]], [c[0] + 2, c[1]], 2, 1.8, RAMP("#9a7a44"), { fill: (t, lv) => (Math.floor(t * 8) % 2 ? C.tone(RAMP("#9a7a44"), lv - 0.3) : null) }); C.put(C.sx(c[0] + 1), C.sy(c[1] - 2), hex("#5a8a4a")); break; }
    case "cup": C.limb([h[0] + 0.4, h[1] - 1.2], [h[0] + 0.4, h[1] + 0.4], 1.1, 1, RAMP("#c8c0b0")); break;
    case "umbrella": {
      const top = along(h, a, 12);
      C.limb(h, top, 0.4, 0.4, WOOD);
      const U = RAMP(P.umbrellaColor || "#3a4a6a");
      C.poly([[top[0] - 9, top[1] + 3], [top[0] - 6, top[1] - 1], [top[0], top[1] - 2.4], [top[0] + 6, top[1] - 1], [top[0] + 9, top[1] + 3]], (mx, my) => C.tone(U, my < top[1] - 1 ? 0.4 : Math.sin(mx * 0.9) > 0.5 ? -0.45 : 0));
      break;
    }
    case "letter": C.poly([[h[0] - 0.5, h[1] - 2.5], [h[0] + 3, h[1] - 2.5], [h[0] + 3, h[1] - 0.2], [h[0] - 0.5, h[1] - 0.2]], (mx, my) => (Math.abs(mx - h[0] - 1.2) < 0.6 && Math.abs(my - h[1] + 1.3) < 0.6 ? hex("#8a2a2a") : hex("#e0d4b4"))); break;
    case "broom": C.limb(along(h, a, -6), along(h, a, 8), 0.45, 0.45, WOOD); C.limb(along(h, a, -6), along(h, a, -10), 0.8, 2, RAMP("#b09a5a")); break;
    case "flower": C.limb(h, along(h, a, 4), 0.3, 0.3, RAMP("#4a7a3a")); { const t = along(h, a, 4.5); C.limb(t, [t[0] + 0.3, t[1]], 1, 1, RAMP("#c86a8a"), { bias: 0.2 }); } break;
    case "can": C.limb([h[0] + 1, h[1] + 1], [h[0] + 1, h[1] + 3.5], 1.8, 1.8, RAMP("#5a7a6a")); C.limb([h[0] + 2.5, h[1] + 2], [h[0] + 5, h[1] + 0.5], 0.4, 0.4, RAMP("#5a7a6a")); break;
    case "pipe": C.limb(h, along(h, a, 3), 0.35, 0.35, WOOD); { const b = along(h, a, 3.3); C.limb(b, [b[0], b[1] - 1], 0.8, 0.8, WOOD); } break;
    case "tool": C.limb(along(h, a, -1), along(h, a, 5), 0.45, 0.4, RAMP("#6a6e78")); break;
  }
}
