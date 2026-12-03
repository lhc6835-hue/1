// Screenshot a lab page. usage: node tools/shot.mjs <out.png> "lab=chars&z=4" [viewportW viewportH]
import { createRequire } from "module";
import { attach, ORIGIN } from "./serve-lib.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [out, qs = "lab=chars", w = 1400, h = 1000] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: +w, height: +h } });
await attach(p);
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
p.on("console", (m) => (m.type() === "error" || process.env.LOG) && errs.push(m.text()));
await p.goto(`${ORIGIN}/tools/lab.html?${qs}`);
await p.waitForSelector("body[data-ready]", { timeout: 30000 }).catch(() => {});
await p.locator("canvas").screenshot({ path: out });
console.log(errs.join("\n") || "ok");
await b.close();
