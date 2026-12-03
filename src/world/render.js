// One place that knows the layer order, so the lab, the preview and the game never disagree.
// sky -> far/mid backdrop -> mist & birds -> [world layer: trees, terrain, props, actors, tufts, then canopy
// light/shade composited only onto existing pixels] -> water -> falling leaves & gnats -> light shafts & motes
// -> screen-anchored foreground -> lighting -> weather
import { W, H } from "../core/util.js";
import { drawLighting, drawWeather } from "../engine/lighting.js";

let wl = null;
export function renderWorld(ctx, area, cam, env, drawActors, dt = 1 / 60, player = { x: -999, y: -999 }) {
  const data = area.data;
  if (data.biome !== "cave" && !data.interior) area.drawSky(ctx, env, cam); else { ctx.fillStyle = "#0a0910"; ctx.fillRect(0, 0, W, H); }
  area.drawBackdrop(ctx, cam, env);
  area.drawRays(ctx, cam, env);
  if (area.ambient) area.ambient.drawBack(ctx, cam, env);
  if (!wl) { wl = document.createElement("canvas"); wl.width = W; wl.height = H; }
  const w = wl.getContext("2d"); w.imageSmoothingEnabled = false; w.clearRect(0, 0, W, H);
  area.drawWorldBack(w, cam, env);
  area.drawTerrain(w, cam);
  area.drawAnimated(w, cam, env);
  area.drawDapples(w, cam, env);
  const actors = drawActors ? drawActors(w) || [] : [];
  area.drawTufts(w, cam, env, actors);
  area.drawSunGround(w, cam, env);
  ctx.drawImage(wl, 0, 0);
  area.drawWater(ctx, cam, env);
  area.drawSecrets(ctx, cam, player, dt);
  if (area.ambient) area.ambient.drawFront(ctx, cam, env);
  area.drawSunAir(ctx, cam, env, dt);
  area.drawFront(ctx, cam, player);
  drawLighting(ctx, env, area.lights, cam);
  drawWeather(ctx, env, cam, data.interior);
}
