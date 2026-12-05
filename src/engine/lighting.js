// Lighting pass: the scene is multiplied by an ambient light map, lit by additive light sprites,
// then a small additive bloom for bright sources. Pixel-art friendly: light sprites are stepped + dithered.

import { W, H, hex, css, cssA, mix, rand, makeCanvas } from "../core/util.js";
import { lightSprite } from "./art.js";

const [lc, lctx] = makeCanvas(W, H);

export function drawLighting(ctx, env, lights, cam, extra = []) {
  // 1) light map
  lctx.globalCompositeOperation = "source-over";
  lctx.fillStyle = css(hex(env.ambient));
  lctx.fillRect(0, 0, W, H);
  lctx.globalCompositeOperation = "lighter";
  const nightK = env.night ? 1 : Math.max(0, 1 - env.sun * 1.6);
  const all = lights.concat(extra);
  for (const l of all) {
    let k = l.k ?? 1;
    if (l.night) k *= nightK;
    if (k <= 0.02) continue;
    if (l.flicker) k *= 0.85 + 0.15 * Math.sin(env.t * 13 + l.x) * Math.sin(env.t * 7.3 + l.y);
    const sx = l.x - cam.x, sy = l.y - cam.y;
    if (sx < -l.r || sx > W + l.r || sy < -l.r || sy > H + l.r) continue;
    const spr = lightSprite(Math.round(l.r), l.color, 5);
    lctx.globalAlpha = Math.min(1, k);
    lctx.drawImage(spr, Math.round(sx - spr.width / 2), Math.round(sy - spr.height / 2));
  }
  lctx.globalAlpha = 1;
  // 2) multiply the scene by the light map
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(lc, 0, 0);
  // 3) bloom: bright sources add a little light on top (fires, lanterns, crystals, windows)
  ctx.globalCompositeOperation = "lighter";
  for (const l of all) {
    let k = (l.k ?? 1) * (l.night ? nightK : Math.max(0.25, nightK)) * 0.35;
    if (l.bloom === false || k < 0.03) continue;
    if (l.flicker) k *= 0.8 + 0.2 * Math.sin(env.t * 11 + l.x);
    const sx = l.x - cam.x, sy = l.y - cam.y;
    if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) continue;
    const spr = lightSprite(Math.round(l.r * 0.45), l.color, 4);
    ctx.globalAlpha = Math.min(1, k);
    ctx.drawImage(spr, Math.round(sx - spr.width / 2), Math.round(sy - spr.height / 2));
    if (l.window) { ctx.globalAlpha = Math.min(1, k * 2.2); ctx.fillStyle = "#ffb060"; ctx.fillRect(Math.round(l.window.x - cam.x), Math.round(l.window.y - cam.y), l.window.w, l.window.h); }
  }
  ctx.restore();
}

/** weather overlay: rain streaks, snow, fog veil, lightning */
export function drawWeather(ctx, env, cam, interior) {
  if (interior) return;
  const t = env.t;
  if (env.rain > 0) {
    const n = Math.floor(180 * env.rain);
    ctx.fillStyle = cssA(hex(env.memory ? "#bfe8ff" : "#a8b8c8"), env.memory ? 0.6 : 0.45);
    for (let i = 0; i < n; i++) {
      const sp = 380 + rand(i, 2) * 140, x = ((rand(i, 1) * (W + 80) + t * 60 - cam.x * 1.1) % (W + 80) + W + 80) % (W + 80) - 40;
      const y = ((rand(i, 3) * H + t * sp - cam.y) % H + H) % H;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 4 + (i % 3));
      if (env.memory && i % 7 === 0) { ctx.fillStyle = cssA(hex("#e8fcff"), 0.8); ctx.fillRect(Math.round(x), Math.round(y) + 5, 1, 1); ctx.fillStyle = cssA(hex("#bfe8ff"), 0.6); }
    }
  }
  if (env.snow > 0) {
    ctx.fillStyle = "#eef2f8";
    for (let i = 0; i < 140 * env.snow; i++) {
      const fall = 18 + rand(i, 4) * 22, x = ((rand(i, 1) * W + Math.sin(t * 0.7 + i) * 8 + t * 8 * env.wind - cam.x * 1.05) % W + W) % W;
      const y = ((rand(i, 2) * H + t * fall - cam.y) % H + H) % H;
      ctx.fillRect(Math.round(x), Math.round(y), rand(i, 5) > 0.8 ? 2 : 1, 1);
    }
  }
  if (env.fog > 0.05) {
    // two drifting veils
    for (let k = 0; k < 2; k++) {
      ctx.fillStyle = cssA(hex(env.fogColor), env.fog * 0.06);
      for (let y = 0; y < H; y += 6) { const off = Math.sin(t * 0.1 * (k + 1) + y * 0.05) * 30; ctx.fillRect(Math.round(off - 40), H * 0.35 + y * 0.6, W + 80, 4); }
    }
  }
}
