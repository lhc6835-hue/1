// Flora contact sheet: species x seeds x seasons.
import { growTree, growGiant, growBush, growFern, growRock, growLog, growStump, growMushrooms, grassTuft, flowerPatch } from "../../src/art/flora.js";
import { seasonPal } from "../../src/art/palette.js";
export default async function (cv, q) {
  const Z = +(q.get("z") || 2), season = q.get("season") || "summer", pal = seasonPal(season);
  const W = 960, H = 520;
  cv.width = W * Z; cv.height = H * Z;
  const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false; ctx.scale(Z, Z);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#5a7a8a"); g.addColorStop(1, "#a8b0a0"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#2e221f"; ctx.fillRect(0, 250, W, 8); ctx.fillRect(0, 510, W, 10);
  const put = (r, x, y) => ctx.drawImage(r.buf.toCanvas(), Math.round(x - r.ax), Math.round(y - r.ay));
  const giant = growGiant({ seed: 3, pal, h: 240, w: 40 }); put(giant, 70, 252);
  let x = 170;
  for (const [sp, h, s] of [["oak", 130, 1], ["oak", 110, 2], ["oak", 150, 7], ["birch", 120, 4], ["pine", 140, 5], ["willow", 110, 6], ["dead", 90, 8]]) {
    const t = growTree({ species: sp, h, seed: s, pal, blossom: season === "spring" && sp === "oak" && s === 2 }); put(t, x + t.buf.w / 2 - 15, 252); x += t.buf.w - 25;
  }
  x = 20;
  for (let i = 0; i < 4; i++) { const b = growBush(i + 1, pal, 18 + i * 4, i === 2); put(b, x, 512); x += 34; }
  for (let i = 0; i < 4; i++) { put(growFern(i + 4, pal), x, 512); x += 24; }
  for (let i = 0; i < 4; i++) { put(growRock(i + 9, pal, 12 + i * 5, 7 + i * 2), x, 512); x += 30; }
  put(growLog(3, pal, 46), x + 26, 512); x += 60;
  put(growStump(2, pal), x, 512); x += 24;
  for (const k of ["brown", "red", "glow"]) { put(growMushrooms(5, k), x, 512); x += 14; }
  for (let i = 0; i < 10; i++) { const t = grassTuft(i, pal, 6 + (i % 4)); ctx.drawImage(t.frames[i % 3].toCanvas(), x - t.ax, 512 - t.ay); x += 10; }
  for (let i = 0; i < 6; i++) { put(flowerPatch(i, pal), x, 512); x += 14; }
  // a person for scale
  const { resolveLook, DEFAULT_PLAYER } = await import("../../src/characters/looks.js");
  const { poseFor, blitCharacter } = await import("../../src/characters/anim.js");
  blitCharacter(ctx, resolveLook(DEFAULT_PLAYER), poseFor({ anim: "idle", t: 0 }), 128, 252, 1);
  blitCharacter(ctx, resolveLook(DEFAULT_PLAYER), poseFor({ anim: "idle", t: 0 }), 940, 512, -1);
}
