// Entry: runs the game at 480x270, scaled to the window by whole pixels.
// ?field (or ?manual&map=...) runs the art preview instead: the same world and player without saves or UI.
import { W, H } from "./core/util.js";
import { Input } from "./core/input.js";
import { Audio } from "./audio/audio.js";
import { Field } from "./game/field.js";
import { Game } from "./game/game.js";
import { loadFonts } from "./ui/text.js";
import { mountTouch, fullscreenOnStart, isTouch } from "./ui/touch.js";

const q = new URLSearchParams(location.search);
const cv = document.getElementById("game");
cv.width = W; cv.height = H;
const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false;
const input = new Input();
const preview = q.has("field") || (q.has("manual") && q.has("map") && !q.has("game"));

await loadFonts();
let app;
if (preview) {
  app = new Field({ map: q.get("map") || "forest_edge", hour: q.has("hour") ? +q.get("hour") : 9, season: q.get("season") || "summer", weather: q.get("weather") || "clear", clock: q.has("clock"), wet: q.has("wet") ? +q.get("wet") : undefined, cover: q.has("cover") ? +q.get("cover") : undefined });
  app.input = input;
} else {
  const audio = new Audio();
  const wake = () => audio.unlock();
  addEventListener("keydown", wake); addEventListener("pointerdown", wake);
  cv.addEventListener("pointerdown", () => { cv.focus?.(); window.focus(); });
  if (!q.has("manual")) { mountTouch(input); fullscreenOnStart(); }
  app = new Game(input, { audio, skipTitle: q.has("skiptitle") });
  window.__game = app;
}
window.__field = app;
document.getElementById("loading")?.remove();
const areaOf = () => app.area?.map ? app.area : app.cur;

// whole-pixel scale in a desktop window; fullscreen and phones fill the screen (fractional scale is fine there)
function fit() {
  const hint = document.getElementById("hint")?.offsetHeight || 0;
  const fill = !!document.fullscreenElement || isTouch();
  const r = Math.min(innerWidth / W, (innerHeight - hint) / H), z = fill || r < 1 ? r : Math.floor(r);
  cv.style.width = W * z + "px"; cv.style.height = H * z + "px";
}
addEventListener("resize", fit); document.addEventListener("fullscreenchange", () => setTimeout(fit, 50)); fit();
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
  input.pollPad?.();
  app.update(dt, input);
  app.draw(ctx, dt);
  input.endFrame();
  requestAnimationFrame(frame);
}
// tools drive the game deterministically: ?manual, then __step(dt, ["right","run","!jump"]) ("!" = pressed this frame)
if (q.has("manual")) {
  window.__step = (dt, held = []) => { input.held = (a) => held.includes(a); input.hit = (a) => held.includes("!" + a); input.consume = () => { held = held.filter((h) => h[0] !== "!"); }; app.update(dt, input); app.draw(ctx, dt); };
  window.__tp = (x) => { const a = areaOf(), m = a.map; let y = 0; while (y < a.Hpx && !(m.at(x, y) >= 1 && m.at(x, y) <= 7)) y++; app.player.place(x, y, 1); };
  document.body.dataset.ready = 1;
} else requestAnimationFrame(frame);
