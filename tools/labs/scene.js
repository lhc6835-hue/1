// Render one frame of an area at a camera position and hour, at 1x and zoomed. ?map=forest_edge&x=0&hour=9&weather=clear&season=summer
import { W, H } from "../../src/core/util.js";
import { Area } from "../../src/world/area.js";
import { computeEnv } from "../../src/time/clock.js";
import { drawLighting, drawWeather } from "../../src/engine/lighting.js";
import { resolveLook, DEFAULT_PLAYER } from "../../src/characters/looks.js";
import { poseFor, blitCharacter } from "../../src/characters/anim.js";
import { MAPS } from "../../src/data/maps/index.js";
export default async function (cv, q) {
  const Z = +(q.get("z") || 3);
  const data = MAPS[q.get("map") || "forest_edge"]();
  const area = new Area(data, q.get("season") || "summer");
  console.log("env", JSON.stringify({ sun: 0, ...Object.fromEntries(Object.entries(computeEnv({ time: (+q.get("hour") || 9) * 60, weather: "clear" }, 12, data.interior, data.biome)).filter(([k, v]) => typeof v === "number")) }));
  console.log("build ms", area.buildTime.toFixed(0), "sun ms", (area.sunTime || 0).toFixed(0));
  const state = { time: (+q.get("hour") || 9) * 60, weather: q.get("weather") || "clear" };
  const env = computeEnv(state, 12, data.interior, data.biome);
  const px = +(q.get("px") || 40) * 8;
  let py = 0; for (let y = 0; y < data.h * 8; y++) { if (data.tiles.at(px, y) === 1 || (data.tiles.at(px, y) >= 2 && data.tiles.at(px, y) <= 7)) { py = y; break; } }
  const cam = { x: Math.max(0, Math.min(area.Wpx - W, px - W / 2)), y: Math.max(0, Math.min(area.Hpx - H, py - H * (+q.get("fy") || 0.7))) };
  if (q.get("cy")) cam.y = +q.get("cy");
  cv.width = W * Z; cv.height = H * Z;
  const off = document.createElement("canvas"); off.width = W; off.height = H;
  const ctx = off.getContext("2d"); ctx.imageSmoothingEnabled = false;
  if (data.biome !== "cave" && !data.interior) area.drawSky(ctx, env, cam); else { ctx.fillStyle = "#0a0910"; ctx.fillRect(0, 0, W, H); }
  area.drawBackdrop(ctx, cam, env);
  area.drawRays(ctx, cam, env);
  const wl = document.createElement("canvas"); wl.width = W; wl.height = H;
  const outer = ctx; { const ctx = wl.getContext("2d"); ctx.imageSmoothingEnabled = false;
  area.drawWorldBack(ctx, cam, env);
  area.drawTerrain(ctx, cam);
  area.drawAnimated(ctx, cam, env);
  area.drawDapples(ctx, cam, env);
  const { bakeSheet, drawFrame } = await import("../../src/sprites/sheet.js");
  const { playerDesign } = await import("../../src/sprites/designs.js");
  drawFrame(ctx, bakeSheet(playerDesign({}), ["idle"]), "idle", 0, 1, px - cam.x, py - cam.y);
  area.drawTufts(ctx, cam, env, [{ x: px, y: py }]);
  area.drawSunGround(ctx, cam, env);
  }
  ctx.drawImage(wl, 0, 0);
  area.drawWater(ctx, cam, env);
  area.drawSecrets(ctx, cam, { x: -999, y: -999 }, 0);
  area.drawSunAir(ctx, cam, env, 0);
  area.drawFront(ctx, cam, { x: px, y: py });
  drawLighting(ctx, env, area.lights, cam);
  drawWeather(ctx, env, cam, data.interior);
  if (q.get("debug") === "shaft" || q.get("debug") === "ground") { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.drawImage(q.get("debug") === "shaft" ? area.sun.shaft : area.sun.ground, -cam.x, -cam.y); }
  const c = cv.getContext("2d"); c.imageSmoothingEnabled = false; c.drawImage(off, 0, 0, W * Z, H * Z);
}
