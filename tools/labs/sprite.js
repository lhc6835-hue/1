// Character QA: bake a design and lay out chosen animations (both facings) on scene-like backgrounds.
// ?lab=sprite&who=player&anims=idle,walk&z=4&step=1
import { bakeSheet, drawFrame } from "../../src/sprites/sheet.js";
import { playerDesign } from "../../src/sprites/designs.js";
import { CELL } from "../../src/sprites/rig.js";

export default async function (cv, q) {
  const who = q.get("who") || "player";
  let D;
  if (who === "player") D = playerDesign(JSON.parse(q.get("eq") || "{}"));
  else { const m = await import("../../src/sprites/npcdesigns.js"); D = m.npcDesign(who); }
  const names = (q.get("anims") || "idle,walk,run").split(",");
  const step = +(q.get("step") || 1), Z = +(q.get("z") || 3), crop = +(q.get("crop") || 0);
  const t0 = performance.now();
  const sheet = bakeSheet(D, names);
  console.log("bake ms", (performance.now() - t0).toFixed(0));
  const cw = CELL - crop * 2, ch = CELL - crop;
  const rows = [];
  for (const n of names) { const a = sheet.meta.anims[n]; if (!a) continue; for (const f of [1, -1]) rows.push([n, f, a.frames]); }
  const maxF = Math.max(...rows.map((r) => Math.ceil(r[2] / step)));
  const off = document.createElement("canvas"); off.width = maxF * cw + 60; off.height = rows.length * ch;
  const x = off.getContext("2d"); x.imageSmoothingEnabled = false;
  const bgs = ["#3e5a3a", "#8a9a7a", "#2a2838", "#c8c0a8"];
  rows.forEach(([n, f, fr], r) => {
    x.fillStyle = bgs[r % bgs.length]; x.fillRect(0, r * ch, off.width, ch);
    x.fillStyle = "#00000030"; x.fillRect(0, r * ch + CELL - 6 - 0, off.width, 1);
    x.fillStyle = "#fff"; x.font = "8px monospace"; x.fillText(n + (f > 0 ? " R" : " L"), 2, r * ch + 9);
    for (let i = 0, k = 0; i < fr; i += step, k++) {
      const c2 = document.createElement("canvas"); c2.width = CELL; c2.height = CELL;
      const g = c2.getContext("2d");
      drawFrame(g, sheet, n, i, f, 32, 58);
      x.drawImage(c2, crop, crop, cw, ch, 60 + k * cw, r * ch, cw, ch);
    }
  });
  cv.width = off.width * Z; cv.height = off.height * Z;
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false; c.drawImage(off, 0, 0, cv.width, cv.height);
  window.__sheet = sheet;
}
