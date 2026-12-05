// Render one frame of an area at a camera position and hour, at 1x and zoomed. ?map=forest_edge&x=0&hour=9&weather=clear&season=summer
import { W, H } from "../../src/core/util.js";
import { Area } from "../../src/world/area.js";
import { computeEnv } from "../../src/time/clock.js";
import { renderWorld, worldLayer } from "../../src/world/render.js";
import { MAPS } from "../../src/data/maps/index.js";
export default async function (cv, q) {
  const Z = +(q.get("z") || 3);
  window.__skip = (q.get("skip") || "").split(",");
  const data = MAPS[q.get("map") || "forest_edge"]();
  const area = new Area(data, q.get("season") || "summer");
  console.log("env", JSON.stringify({ sun: 0, ...Object.fromEntries(Object.entries(computeEnv({ time: (+q.get("hour") || 9) * 60, weather: "clear" }, 12, data.interior, data.biome)).filter(([k, v]) => typeof v === "number")) }));
  console.log("build ms", area.buildTime.toFixed(0), "sun ms", (area.sunTime || 0).toFixed(0));
  const state = { time: (+q.get("hour") || 9) * 60, weather: q.get("weather") || "clear", wet: q.has("wet") ? +q.get("wet") : undefined, cover: q.has("cover") ? +q.get("cover") : undefined };
  const env = computeEnv(state, 12, data.interior, data.biome);
  const px = +(q.get("px") || 40) * 8;
  let py = 0; for (let y = 0; y < data.h * 8; y++) { if (data.tiles.at(px, y) === 1 || (data.tiles.at(px, y) >= 2 && data.tiles.at(px, y) <= 7)) { py = y; break; } }
  const cam = { x: Math.max(0, Math.min(area.Wpx - W, px - W / 2)), y: Math.max(0, Math.min(area.Hpx - H, py - H * (+q.get("fy") || 0.7))) };
  if (q.get("cy")) cam.y = +q.get("cy");
  cv.width = W * Z; cv.height = H * Z;
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const ctx = off.getContext("2d"); ctx.imageSmoothingEnabled = false;
  const { bakeSheet, drawFrame } = await import("../../src/sprites/sheet.js");
  const { playerDesign } = await import("../../src/sprites/designs.js");
  const sheet = bakeSheet(playerDesign({}), ["idle"]);
  area.ambient?.update(0.016, cam, env);
  renderWorld(ctx, area, cam, env, (w) => { drawFrame(w, sheet, "idle", 0, 1, px - cam.x, py - cam.y); return [{ x: px, y: py }]; }, 0);
  if (q.get("debug") === "bd") { ctx.fillStyle = "#f0f"; ctx.fillRect(0, 0, W, H); const L = area.backdrop[+q.get("layer") || 0]; ctx.drawImage(L.canvas, -Math.round(cam.x * L.f), -Math.round(cam.y * L.f)); }
  if (q.get("debug") === "wl") { ctx.fillStyle = "#f0f"; ctx.fillRect(0, 0, W, H); ctx.drawImage(worldLayer(), 0, 0); }
  if (q.get("debug") === "shaft" || q.get("debug") === "ground") { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.drawImage(q.get("debug") === "shaft" ? area.sun.shaft : area.sun.ground, -cam.x, -cam.y); }
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false; c.drawImage(off, 0, 0, W * Z, H * Z);
}
