// Entry: runs the field preview at 480x270, scaled to the window by whole pixels.
import { W, H } from "./core/util.js";
import { Input } from "./core/input.js";
import { Field } from "./game/field.js";

const q = new URLSearchParams(location.search);
const cv = document.getElementById("game");
cv.width = W; cv.height = H;
const ctx = cv.getContext("2d"); ctx.imageSmoothingEnabled = false;
const input = new Input();
const field = new Field({ map: q.get("map") || "forest_edge", hour: q.has("hour") ? +q.get("hour") : 9, season: q.get("season") || "summer", weather: q.get("weather") || "clear", clock: q.has("clock") });
window.__field = field;
function fit() { const z = Math.max(1, Math.floor(Math.min(innerWidth / W, innerHeight / H))); cv.style.width = W * z + "px"; cv.style.height = H * z + "px"; }
addEventListener("resize", fit); fit();
let last = performance.now();
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000); last = now;
  input.pollPad?.();
  field.update(dt, input);
  field.draw(ctx, dt);
  input.endFrame();
  requestAnimationFrame(frame);
}
// tools drive the preview deterministically: ?manual, then __step(dt, ["right","run","!jump"]) ("!" = pressed this frame)
if (q.has("manual")) {
  window.__step = (dt, held = []) => { input.held = (a) => held.includes(a); input.hit = (a) => held.includes("!" + a); field.update(dt, input); field.draw(ctx, dt); };
  window.__tp = (x) => { const m = field.area.map; let y = 0; while (y < field.area.Hpx && !(m.at(x, y) >= 1 && m.at(x, y) <= 7)) y++; field.player.place(x, y, 1); };
  document.body.dataset.ready = 1;
} else requestAnimationFrame(frame);
