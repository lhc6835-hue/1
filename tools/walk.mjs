// Record the field preview while a scripted player walks/runs/jumps through a map. Checks art in motion
// (parallax, seams, sway, light) and that movement/collision still work.
// usage: node tools/walk.mjs <out.gif|.png> "map=forest_edge&hour=9" [script] [zoom]
//   script: "right:3,run+right:4,jump+right:0.3,right:2" (seconds per step)
import { createRequire } from "module";
import fs from "fs"; import path from "path"; import { execFileSync } from "child_process";
import { attach, ORIGIN } from "./serve-lib.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [out, qs = "", script = "right:6", zoom = "2"] = process.argv.slice(2);
const FPS = 25, Z = +zoom;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 480 * Z, height: 270 * Z } });
await attach(p);
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => (m.type() === "error" || process.env.LOG) && errs.push(m.text()));
await p.goto(`${ORIGIN}/index.html?manual&${qs}`);
await p.waitForSelector("body[data-ready]", { timeout: 60000 }).catch((e) => { console.log(errs.join("\n")); throw e; });
const dir = fs.mkdtempSync("/tmp/walk-"); let n = 0;
const steps = script.split(",").map((s) => { const [k, t] = s.split(":"); return [k === "idle" ? [] : k.split("+"), +t]; });
// "tp:800" places the player at world x 800 (on the ground there) without recording frames
const log = [];
for (const [held, secs] of steps) {
  if (held[0] === "tp") { await p.evaluate((x) => __tp(x), secs); continue; }
  const frames = Math.round(secs * FPS);
  for (let i = 0; i < frames; i++) {
    const hk = held.map((h) => (h === "jump" && i > 6 ? "" : h)).concat(held.includes("jump") && i === 0 ? ["!jump"] : []);
    const url = await p.evaluate(([hk]) => { __step(1 / 50, hk); __step(1 / 50, hk.filter((h) => h[0] !== "!")); return document.getElementById("game").toDataURL(); }, [hk]);
    fs.writeFileSync(path.join(dir, String(n++).padStart(5, "0") + ".png"), Buffer.from(url.split(",")[1], "base64"));
  }
  log.push(await p.evaluate(() => { const f = __field.player; return `x=${f.x.toFixed(0)} y=${f.y.toFixed(0)} ground=${f.onGround} anim=${f.anim}`; }));
}
await b.close();
console.log(log.join("\n")); console.log(errs.join("\n") || "ok");
if (out.endsWith(".png")) fs.copyFileSync(path.join(dir, String(n - 1).padStart(5, "0") + ".png"), out);
else if (out.endsWith(".mp4")) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%05d.png"), "-vf", `scale=iw*${Z}:ih*${Z}:flags=neighbor`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", out]);
else execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "%05d.png"), "-vf", `scale=iw*${Z}:ih*${Z}:flags=neighbor,split[a][b];[a]palettegen=max_colors=255:stats_mode=diff[p];[b][p]paletteuse=dither=none`, out]);
fs.rmSync(dir, { recursive: true });
