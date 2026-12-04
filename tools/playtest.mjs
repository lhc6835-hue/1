// Scripted playtest of the full game (not the preview): title, new game, movement, interaction, doors,
// map edges, NPC talk, saving and continuing after a reload. Prints a log and writes screenshots.
// usage: node tools/playtest.mjs <outdir>
import { createRequire } from "module";
import fs from "fs";
import { attach, ORIGIN } from "./serve-lib.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const out = process.argv[2] || "records/playtest"; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
await attach(p);
const errs = [];
p.on("pageerror", (e) => errs.push("PAGE " + e.message));
p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
const boot = async () => { await p.goto(`${ORIGIN}/index.html?manual&game`); await p.waitForSelector("body[data-ready]", { timeout: 90000 }).catch((e) => { console.log(errs.join("\n")); throw e; }); };
const run = (sec, held = []) => p.evaluate(([sec, held]) => { const n = Math.round(sec * 50); for (let i = 0; i < n; i++) __step(1 / 50, i === 0 ? held : held.filter((h) => h[0] !== "!")); }, [sec, held]);
const press = async (k) => { await run(0.02, ["!" + k]); await run(0.1); };
const st = () => p.evaluate(() => { const g = __game, pl = g.player; return { mode: g.mode, map: g.state.map, x: Math.round(pl.x), y: Math.round(pl.y), ground: pl.onGround, anim: pl.anim, menu: g.menu?.kind || null, dlg: g.dialogue ? (g.dialogue.line?.text || (g.dialogue.choice ? "[choice] " + g.dialogue.choice.map((c) => c[0]).join(" / ") : "…")) : null, target: g.target?.verb || null, inv: { ...g.state.inv }, time: Math.round(g.state.time), quest: g.state.quests.m_letter, npcs: g.npcs.map((n) => n.id + "@" + Math.round(n.x)) }; });
const shot = (name) => p.screenshot({ path: `${out}/${name}.png` });
const log = async (label) => console.log(label.padEnd(26), JSON.stringify(await st()));
/** finish whatever conversation is open (always takes the first choice) */
const finishTalk = async (max = 40) => { for (let i = 0; i < max; i++) { const s = await st(); if (!s.dlg) return; await press("next"); await press("confirm"); } };
const walkTo = async (x, max = 12) => { for (let t = 0; t < max * 10; t++) { const s = await st(); if (Math.abs(s.x - x) < 4) return; await run(0.1, [s.x < x ? "right" : "left"]); } };

await p.evaluate(() => localStorage.clear()).catch(() => {});
await boot();
await run(0.3); await log("boot"); await shot("01_title");
await press("confirm"); await run(0.2); await log("new game"); await shot("02_intro");
await finishTalk(); await run(2.5); await log("after intro"); await shot("03_forest");

// movement + collision exactly as before: run, jump
const x0 = (await st()).x; await run(1.5, ["right", "run"]); await run(0.05, ["!jump", "jump", "right"]); await run(0.8, ["jump", "right"]); await run(0.5);
await log("ran + jumped"); console.log("   moved", (await st()).x - x0, "px");

// gather: the first wildflower (tile 20)
await walkTo(160); await run(0.1); await log("at wildflower"); await shot("04_prompt");
await press("interact"); await run(1); await log("gathered");

// map edge on the left is blocked
await walkTo(20); await run(1.2, ["left"]); await log("left edge (blocked)"); await finishTalk();

// Bram's hut: door in, door out
await p.evaluate(() => __tp(226 * 8 + 4)); await run(0.3); await log("at bram's door"); await shot("05_door");
await press("interact"); await run(1.4); await log("inside hut"); await shot("06_hut");
const npcsHere = (await st()).npcs; console.log("   npcs here:", npcsHere.join(", ") || "-");
if (npcsHere.length) {
  const nx = +npcsHere[0].split("@")[1]; await walkTo(nx - 10); await run(0.2); await log("near npc"); await press("interact"); await run(0.3); await log("talking"); await shot("07_talk"); await finishTalk(); await log("talk done");
}
const door = await p.evaluate(() => __game.data.doors[0].x); await walkTo(door + 4); await press("interact"); await run(1.4); await log("back outside");

// right edge into the village, the enter trigger moves the letter quest
await p.evaluate(() => __tp(247 * 8)); await run(1.0, ["right"]); await run(1.6); await log("village"); await shot("08_village");
await run(2, ["right"]); await log("walked in village");
const vn = (await st()).npcs; console.log("   village npcs:", vn.join(", ") || "-");
if (vn.length) { const nx = +vn[0].split("@")[1]; await walkTo(nx - 10, 30); await run(0.2); await log("near village npc"); await press("interact"); await run(0.4); await log("village talk"); await shot("09_village_talk"); await finishTalk(); }

// save from the pause menu
await press("menu"); await run(0.1); await log("pause"); await shot("10_pause");
await press("down"); await press("confirm"); await run(0.2); await log("saved");
const before = await st();
const saved = await p.evaluate(() => JSON.parse(localStorage.getItem("elendir.save")));
console.log("   save:", JSON.stringify({ map: saved.map, x: saved.x, day: saved.day, time: Math.round(saved.time), inv: saved.inv, quest: saved.quests.m_letter }));

// reload and continue
await boot(); await run(0.3); await log("reloaded title"); await shot("11_title_continue");
await press("confirm"); await run(1.5); await log("continued"); await shot("12_continued");
const after = await st();
console.log("   restored:", before.map === after.map && Math.abs(before.x - after.x) < 2 && JSON.stringify(before.inv) === JSON.stringify(after.inv) ? "OK" : "MISMATCH", before.map, before.x, "->", after.map, after.x);
console.log(errs.length ? "ERRORS:\n" + errs.join("\n") : "no page errors");
await b.close();
