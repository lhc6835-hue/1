// Phone check: landscape phone emulation, real game page (no ?manual), presses the on-screen buttons with a finger.
// usage: node tools/touchtest.mjs <outdir>
import { createRequire } from "module";
import fs from "fs";
import { attach, ORIGIN } from "./serve-lib.mjs";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const out = process.argv[2] || "records/touch"; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices["Pixel 7 landscape"] });
const p = await ctx.newPage(); await attach(p);
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.goto(`${ORIGIN}/index.html`);
await p.waitForFunction(() => window.__game && !document.getElementById("loading"), null, { timeout: 90000 });
await p.waitForTimeout(800);
const st = () => p.evaluate(() => ({ mode: __game.mode, x: Math.round(__game.player.x), y: Math.round(__game.player.y), dlg: !!__game.dialogue, fs: !!document.fullscreenElement, canvas: document.getElementById("game").style.width }));
const box = async (sel) => { const r = await p.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2, r]; };
const hold = async (x, y, ms) => { await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); };
console.log("viewport", p.viewportSize(), await st());
await p.screenshot({ path: `${out}/1_title.png` });
const [ax, ay] = await box("#touch .act");
await hold(ax, ay, 120); await p.waitForTimeout(900); console.log("tap E (start)", await st());
for (let i = 0; i < 30 && (await st()).dlg; i++) { await hold(ax, ay, 80); await p.waitForTimeout(250); }
await p.waitForTimeout(2500); console.log("in game", await st());
await p.screenshot({ path: `${out}/2_game.png` });
const [, , pr] = await box("#touch .pad");
const x0 = (await st()).x;
await hold(pr.x + pr.width - 12, pr.y + pr.height / 2, 1500); console.log("pad right 1.5s", await st(), "moved", (await st()).x - x0);
// run: hold run with a second "finger" is not possible with one mouse; press run via the same code path
const [rx, ry] = await box("#touch .run"), [jx, jy] = await box("#touch .jump");
await p.mouse.move(pr.x + 12, pr.y + pr.height / 2); await p.mouse.down(); await p.waitForTimeout(800); await p.mouse.up();
console.log("pad left 0.8s", await st());
const y0 = (await st()).y; await p.mouse.move(jx, jy); await p.mouse.down(); await p.waitForTimeout(90);
const yTop = (await st()).y; await p.mouse.up(); await p.waitForTimeout(150); console.log("jump: y", y0, "->", Math.min(yTop, (await st()).y));
await p.screenshot({ path: `${out}/3_after.png` });
const [mx, my] = await box("#touch .menu"); await hold(mx, my, 100); await p.waitForTimeout(300);
console.log("menu", await p.evaluate(() => __game.menu?.kind || null)); await p.screenshot({ path: `${out}/4_menu.png` });
await p.evaluate(() => document.exitFullscreen?.()).catch(() => {}); await p.waitForTimeout(300); await p.setViewportSize({ width: 412, height: 915 }); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/5_portrait.png` });
console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "no page errors");
await b.close();
