// Ledge check: a bot runs across every outdoor map in both directions, jumping (full height) whenever it
// stops making progress. Any place it cannot get past after a few tries is reported as a wall the player can't climb.
// usage: node tools/traverse.mjs [maps,comma,separated]
import { createRequire } from "module";
import { attach, ORIGIN } from "./serve-lib.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const maps = (process.argv[2] || "forest_edge,village,glade,ravine,ruins").split(",");
const b = await chromium.launch();
for (const map of maps) {
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); await attach(p);
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(`${ORIGIN}/index.html?manual&map=${map}&hour=12`);
  await p.waitForSelector("body[data-ready]", { timeout: 90000 });
  const res = await p.evaluate(() => {
    const f = __field, pl = f.player, a = f.area, W = a.Wpx, out = [];
    const step = (n, held) => { for (let i = 0; i < n; i++) __step(1 / 50, i === 0 ? held : held.filter((h) => h[0] !== "!")); };
    for (const dir of ["right", "left"]) {
      __tp(dir === "right" ? 16 : W - 16); step(30, []);
      let best = pl.x, stall = 0, tries = 0, guard = 0;
      while (guard++ < 6000) {
        const done = dir === "right" ? pl.x > W - 24 : pl.x < 24;
        if (done) break;
        step(5, ["run", dir]);
        const prog = dir === "right" ? pl.x - best : best - pl.x;
        if (prog > 2) { best = pl.x; stall = 0; tries = 0; continue; }
        if (++stall < 4) continue;
        // stuck: back off a little, then a full running jump
        stall = 0; tries++;
        step(8, ["run", dir === "right" ? "left" : "right"]);
        step(1, ["!jump", "jump", "run", dir]); step(40, ["jump", "run", dir]);
        if (tries >= 4) {
          // still stuck: note it, then skip ahead to the next ground
          const tx = Math.floor(pl.x / 8), ty = Math.floor(pl.y / 8), m = a.map;
          let h = 0; const nx = tx + (dir === "right" ? 1 : -1);
          for (let y = ty - 1; y > 0 && m.get(nx, y) !== 0; y--) h++;
          out.push({ dir, x: Math.round(pl.x), y: Math.round(pl.y), tile: [tx, ty], wallTiles: h, swim: pl.swimming, climb: pl.climbing });
          const nxp = pl.x + (dir === "right" ? 24 : -24); __tp(nxp); step(20, []); best = pl.x; tries = 0;
        }
      }
    }
    return out;
  });
  console.log(map, res.length ? JSON.stringify(res) : "clear", errs.length ? "ERR " + errs[0] : "");
  await p.close();
}
await b.close();
