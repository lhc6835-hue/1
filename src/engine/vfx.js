// Runtime for ELENDIR's pixelfx effects: each effect module (src/pixelfx/fx/elendir) is baked once into a strip of
// canvases (color + light composited with pixelfx's own composite()), then instances play those frames in world space.
// Light-heavy effects are also drawn additively so they glow over the lighting pass.

import { createFx, createFrame, clearFrame, composite } from "../pixelfx/core/index.js";
import * as leafBurst from "../pixelfx/fx/elendir/leaf-burst.js";
import * as slash from "../pixelfx/fx/elendir/slash.js";
import * as hitSpark from "../pixelfx/fx/elendir/hit-spark.js";
import * as memoryPulse from "../pixelfx/fx/elendir/memory-pulse.js";
import * as waterSplash from "../pixelfx/fx/elendir/water-splash.js";
import * as dustPuff from "../pixelfx/fx/elendir/dust-puff.js";
import * as sporeCloud from "../pixelfx/fx/elendir/spore-cloud.js";
import * as wardenSlam from "../pixelfx/fx/elendir/warden-slam.js";
import * as riseMotes from "../pixelfx/fx/elendir/rise-motes.js";
import * as echoShimmer from "../pixelfx/fx/elendir/echo-shimmer.js";
import * as pickupTwinkle from "../pixelfx/fx/elendir/pickup-twinkle.js";
import { W, H } from "../core/util.js";

// name -> [module, options, glow (draw additively after lighting)]
const DEFS = {
  leaf: [leafBurst, {}, false],
  leafAutumn: [leafBurst, { palette: ["#2a1a12", "#5a2e1a", "#8a4a22", "#b8743a", "#d8a85a", "#f0d8a0"] }, false],
  slash1: [slash, {}, true],
  slash2: [slash, { up: 1, seed: 6 }, true],
  slash3: [slash, { heavy: 1, seed: 8 }, true],
  hit: [hitSpark, {}, true],
  hitStone: [hitSpark, { chip: "#7a8a6a", seed: 3 }, true],
  hitBark: [hitSpark, { chip: "#6a4a2e", seed: 4 }, true],
  pulse: [memoryPulse, {}, true],
  splash: [waterSplash, {}, false],
  splashBig: [waterSplash, { power: 1.5, seed: 5 }, false],
  dust: [dustPuff, {}, false],
  dustBig: [dustPuff, { big: 1, seed: 7 }, false],
  dustL: [dustPuff, { dir: -1, seed: 9 }, false],
  dustR: [dustPuff, { dir: 1, seed: 10 }, false],
  spores: [sporeCloud, {}, false],
  slam: [wardenSlam, {}, true],
  levelup: [riseMotes, {}, true],
  heal: [riseMotes, { palette: ["#1a3a2a", "#2a6a4a", "#5ab87a", "#a8f0b8", "#ffffff"], seed: 4 }, true],
  echo: [echoShimmer, {}, true],
  twinkle: [pickupTwinkle, {}, true],
};

const baked = new Map();
function bake(name) {
  if (baked.has(name)) return baked.get(name);
  const [mod, opts, glow] = DEFS[name];
  const m = mod.meta, [w, h] = m.size, [ox, oy] = m.origin;
  const fps = m.fps || 24, n = Math.max(1, Math.round((m.duration || 1) * fps));
  const fx = createFx(mod, { ...opts });
  const frame = createFrame(w, h, -ox, -oy);
  const frames = [];
  const img = new ImageData(w, h);
  for (let i = 0; i < n; i++) {
    clearFrame(frame);
    fx.draw(frame);
    composite(frame, img.data, null, 1);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").putImageData(img, 0, 0);
    frames.push(c);
    fx.update(1 / fps);
  }
  const b = { frames, fps, ox, oy, loop: !!m.loop, glow, dur: n / fps };
  baked.set(name, b);
  return b;
}
/** bake everything up front (called during the loading screen so the first hit doesn't hitch) */
export function prebake() { for (const k in DEFS) bake(k); }

export class VFX {
  constructor() { this.list = []; }
  spawn(name, x, y, opts = {}) {
    if (!DEFS[name]) return null;
    const b = bake(name);
    const e = { b, x, y, t: 0, flip: !!opts.flip, loop: opts.loop ?? b.loop, life: opts.life ?? Infinity, follow: opts.follow, dx: opts.dx || 0, dy: opts.dy || 0, front: opts.front ?? true };
    this.list.push(e);
    return e;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.t += dt; e.life -= dt;
      if (e.follow) { e.x = e.follow.x + e.dx * (e.flip ? -1 : 1); e.y = e.follow.y + e.dy; }
      if ((!e.loop && e.t >= e.b.dur) || e.life <= 0 || e.dead) this.list.splice(i, 1);
    }
  }
  clear() { this.list.length = 0; }
  draw(ctx, cam, glowPass) {
    for (const e of this.list) {
      if (e.b.glow !== glowPass) continue;
      const b = e.b, i = Math.floor(e.t * b.fps) % b.frames.length;
      const f = b.frames[e.loop ? i : Math.min(b.frames.length - 1, Math.floor(e.t * b.fps))];
      const sx = Math.round(e.x - cam.x), sy = Math.round(e.y - cam.y);
      if (sx < -120 || sx > W + 120 || sy < -120 || sy > H + 120) continue;
      if (e.flip) { ctx.save(); ctx.translate(sx, sy); ctx.scale(-1, 1); ctx.drawImage(f, -b.ox, -b.oy); ctx.restore(); }
      else ctx.drawImage(f, sx - b.ox, sy - b.oy);
    }
  }
}
