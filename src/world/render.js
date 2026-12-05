// One place that knows the layer order, so the lab, the preview and the game never disagree.
// sky -> far/mid backdrop -> mist & birds -> [world layer: trees, terrain, props, actors, tufts, then canopy
// light/shade composited only onto existing pixels] -> water -> falling leaves & gnats -> light shafts & motes
// -> screen-anchored foreground -> lighting -> weather
import { W, H } from "../core/util.js";
import { drawLighting, drawWeather } from "../engine/lighting.js";

let wl = null;
const skip = (k) => typeof window !== "undefined" && window.__skip && window.__skip.includes(k); // debug: hide a layer
export function renderWorld(ctx, area, cam, env, drawActors, dt = 1 / 60, player = { x: -999, y: -999 }) {
  const data = area.data;
  if (data.biome !== "cave" && !data.interior) area.drawSky(ctx, env, cam); else { ctx.fillStyle = "#0a0910"; ctx.fillRect(0, 0, W, H); }
  if (!skip("backdrop")) area.drawBackdrop(ctx, cam, env);
  area.drawRays(ctx, cam, env);
  area.atmos?.drawSkyEvents(ctx, cam, env);
  if (!skip("ambient")) if (area.ambient) area.ambient.drawBack(ctx, cam, env);
  if (!wl) { wl = document.createElement("canvas"); wl.width = W; wl.height = H; }
  const w = wl.getContext("2d"); w.imageSmoothingEnabled = false; w.clearRect(0, 0, W, H);
  if (!skip("worldback")) area.drawWorldBack(w, cam, env);
  if (!skip("terrain")) area.drawTerrain(w, cam);
  area.drawBushes(w, cam, env, [player]);
  if (!skip("anim")) area.drawAnimated(w, cam, env);
  if (!skip("dapples")) area.drawDapples(w, cam, env);
  area.drawTufts(w, cam, env, [player], "back");
  const actors = drawActors ? drawActors(w) || [] : [];
  area.drawTufts(w, cam, env, actors);
  if (!skip("sunground")) area.drawSunGround(w, cam, env);
  if (!skip("weatherground")) area.atmos?.drawGround(w, cam, env);
  if (!skip("world")) ctx.drawImage(wl, 0, 0);
  if (!skip("water")) area.drawWater(ctx, cam, env);
  area.drawSecrets(ctx, cam, player, dt);
  if (area.ambient) area.ambient.drawFront(ctx, cam, env);
  area.atmos?.drawAir(ctx, cam, env);
  if (!skip("sunair")) area.drawSunAir(ctx, cam, env, dt);
  if (!skip("front")) area.drawFront(ctx, cam, player);
  if (!skip("light")) drawLighting(ctx, env, area.lights, cam);
  if (area.atmos) { area.atmos.drawPrecip(ctx, cam, env); area.atmos.drawGlow(ctx, cam, env); }
  else drawWeather(ctx, env, cam, data.interior || data.biome === "cave");
}
export const worldLayer = () => wl;
