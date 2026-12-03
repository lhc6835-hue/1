// Render a character's animations as an animated GIF (real timing, locomotion over a scrolling ground so foot
// slip is visible). usage: node tools/gif.mjs <out.gif> [who=player] [eqJSON] [zoom=4]
import { createRequire } from "module";
import { mkdtempSync, writeFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { execFileSync } from "child_process";
import { attach, ORIGIN } from "./serve-lib.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [out, who = "player", eq = '{"weapon":"sword"}', zoom = "4"] = process.argv.slice(2);

const b = await chromium.launch();
const p = await b.newPage();
await attach(p);
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.goto(`${ORIGIN}/tools/lab.html?lab=sprite&who=${who}&anims=idle&eq=${encodeURIComponent(eq)}`);
await p.waitForSelector("body[data-ready]", { timeout: 30000 }).catch(() => {});
const frames = await p.evaluate(async ({ who, eq }) => {
  const { bakeSheet, drawFrame, frameAt } = await import("/src/sprites/sheet.js");
  const { playerDesign } = await import("/src/sprites/designs.js");
  let D;
  if (who === "player") D = playerDesign(JSON.parse(eq));
  else D = (await import("/src/sprites/npcs.js")).NPC_DESIGNS[who];
  const names = ["idle", "walk", "run", "attack1", "attack2", "attack3", "prejump", "rise", "apex", "fall", "land", "hurt", "death", "interact"];
  const sheet = bakeSheet(D, names);
  const A = sheet.meta.anims;
  const FPS = 50, SECS = 4, N = FPS * SECS;
  const PW = 72, PH = 76, COLS = 4;
  // panels: [label, fn(time) -> {anim, frame, dy, scroll}]
  const dur = (a) => (A[a].durs ? A[a].durs.reduce((x, y) => x + y, 0) / 1000 : A[a].frames / A[a].fps);
  const play = (a, t, hold = 0.6) => { const tt = t % (dur(a) + hold); return frameAt(sheet.meta, a, tt * 1000); };
  const combo = (t) => { const seq = ["attack1", "attack2", "attack3"]; const total = seq.reduce((s, a) => s + dur(a), 0) + 0.6; let u = t % total; for (const a of seq) { if (u < dur(a)) return { anim: a, frame: frameAt(sheet.meta, a, u * 1000) }; u -= dur(a); } return { anim: "attack3", frame: A.attack3.frames - 1 }; };
  const loop = (a, t) => Math.floor(t * A[a].fps);
  const dist = (a, t, speed) => Math.floor(((t * speed) / A[a].cycle) * A[a].frames);
  const jump = (t) => {
    const seq = [["prejump", A.prejump.frames / A.prejump.fps], ["air", 0.7], ["land", A.land.frames / A.land.fps], ["wait", 0.5]];
    const total = seq.reduce((s, x) => s + x[1], 0); let u = t % total;
    for (const [n, d] of seq) {
      if (u < d) {
        if (n === "prejump") return { anim: n, frame: Math.floor(u * A[n].fps) };
        if (n === "land") return { anim: n, frame: Math.floor(u * A[n].fps) };
        if (n === "wait") return { anim: "idle", frame: 0 };
        const k = u / d, dy = -4 * 16 * k * (1 - k);
        return { anim: k < 0.4 ? "rise" : k < 0.6 ? "apex" : "fall", frame: Math.floor(u * 10), dy };
      }
      u -= d;
    }
    return { anim: "idle", frame: 0 };
  };
  const panels = [
    ["idle", (t) => ({ anim: "idle", frame: loop("idle", t) })],
    ["walk", (t) => ({ anim: "walk", frame: dist("walk", t, 68), scroll: t * 68 })],
    ["run", (t) => ({ anim: "run", frame: dist("run", t, 128), scroll: t * 128 })],
    ["jump", jump],
    ["attack1", (t) => ({ anim: "attack1", frame: play("attack1", t) })],
    ["attack2", (t) => ({ anim: "attack2", frame: play("attack2", t) })],
    ["attack3", (t) => ({ anim: "attack3", frame: play("attack3", t) })],
    ["interact", (t) => ({ anim: "interact", frame: play("interact", t) })],
    ["hurt", (t) => ({ anim: "hurt", frame: play("hurt", t, 0.8) })],
    ["death", (t) => ({ anim: "death", frame: play("death", t, 1.2) })],
    ["combo", combo],
    ["combo L", (t) => ({ ...combo(t), face: -1 })],
    ["walk L", (t) => ({ anim: "walk", frame: dist("walk", t, 68), scroll: -t * 68, face: -1 })],
    ["run L", (t) => ({ anim: "run", frame: dist("run", t, 128), scroll: -t * 128, face: -1 })],
  ];
  const rows = Math.ceil(panels.length / COLS);
  const cv = document.createElement("canvas"); cv.width = PW * COLS; cv.height = PH * rows;
  const x = cv.getContext("2d"); x.imageSmoothingEnabled = false;
  const out = [];
  for (let i = 0; i < N; i++) {
    const t = i / FPS;
    panels.forEach(([label, fn], k) => {
      const ox = (k % COLS) * PW, oy = Math.floor(k / COLS) * PH, gy = oy + PH - 8;
      const s = fn(t), face = s.face || 1;
      x.fillStyle = (k + Math.floor(k / COLS)) % 2 ? "#3a4a36" : "#34433a"; x.fillRect(ox, oy, PW, PH);
      x.fillStyle = "#26302a"; x.fillRect(ox, gy, PW, PH - (gy - oy));
      // ground marks scroll with the walking speed: a planted foot should stay put relative to them
      x.fillStyle = "#4e5e48";
      const sc = s.scroll || 0;
      for (let m = -16; m < PW + 16; m += 12) { const mx = Math.round(((m - sc) % PW + PW) % PW); x.fillRect(ox + mx, gy, 3, 1); }
      // contact shadow
      x.fillStyle = "#00000040"; x.fillRect(ox + PW / 2 - 6 + (s.dy ? 2 : 0), gy - 1, 12, 2);
      x.save(); x.beginPath(); x.rect(ox, oy, PW, PH); x.clip();
      drawFrame(x, sheet, s.anim, s.frame, face, ox + PW / 2, gy + (s.dy || 0));
      x.restore();
      x.fillStyle = "#d8d4c0"; x.font = "6px monospace"; x.fillText(label, ox + 2, oy + 7);
    });
    out.push(cv.toDataURL("image/png"));
  }
  return out;
}, { who, eq });
await b.close();
if (errs.length) console.log(errs.join("\n"));
const dir = mkdtempSync(join(tmpdir(), "gif-"));
frames.forEach((d, i) => writeFileSync(join(dir, `f${String(i).padStart(3, "0")}.png`), Buffer.from(d.split(",")[1], "base64")));
const z = +zoom;
execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", "50", "-i", join(dir, "f%03d.png"),
  "-vf", `scale=iw*${z}:ih*${z}:flags=neighbor,split[a][b];[a]palettegen=max_colors=255:reserve_transparent=0[p];[b][p]paletteuse=dither=none`, "-loop", "0", out]);
rmSync(dir, { recursive: true });
console.log("wrote", out, frames.length, "frames");
