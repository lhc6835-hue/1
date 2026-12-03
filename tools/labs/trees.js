// Tree v2 contact sheet: every type at its natural size against a hazy forest sky, with the new player for scale.
// ?lab=trees&z=2&season=summer&seed=1&only=ancient
import { growTree2, flattenTree } from "../../src/art/trees.js";
import { seasonPal } from "../../src/art/palette.js";
import { bakeSheet, drawFrame } from "../../src/sprites/sheet.js";
import { playerDesign } from "../../src/sprites/designs.js";

export default async function (cv, q) {
  const Z = +(q.get("z") || 2), pal = seasonPal(q.get("season") || "summer"), s0 = +(q.get("seed") || 1);
  const only = q.get("only");
  const list = only ? only.split(",").map((t) => [t, +(q.get("h") || 200)]) : [["ancient", 250], ["spread", 150], ["conifer", 170], ["slender", 160], ["rooted", 140], ["broken", 120], ["vined", 140], ["blossom", 110], ["sunleaf", 130]];
  const trees = list.map(([type, h], i) => { const t0 = performance.now(); const t = growTree2({ type, h, seed: s0 + i * 17, pal }); console.log(type, (performance.now() - t0).toFixed(0) + "ms"); return t; });
  const W = Math.max(480, trees.reduce((a, t) => a + t.w - 20, 40)), H = Math.max(...trees.map((t) => t.h)) + 30;
  cv.width = W * Z; cv.height = H * Z;
  const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false; ctx.scale(Z, Z);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#9fb8b4"); g.addColorStop(1, "#d6dcc8"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const gy = H - 20;
  ctx.fillStyle = "#33452e"; ctx.fillRect(0, gy, W, 20);
  let x = 20;
  for (const t of trees) {
    const b = flattenTree(t);
    ctx.drawImage(b.toCanvas(), Math.round(x), gy - t.ay);
    x += t.w - 20;
  }
  const sheet = bakeSheet(playerDesign({}), ["idle"]);
  drawFrame(ctx, sheet, "idle", 0, 1, 40, gy);
}
