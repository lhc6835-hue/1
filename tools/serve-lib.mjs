// Serve the project to a Playwright page without opening a port: requests to http://elendir.test/
// are answered from disk by route interception.
import fs from "fs";
import path from "path";
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const ORIGIN = "http://elendir.test";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".md": "text/plain" };
export async function attach(page) {
  await page.route(ORIGIN + "/**", (route) => {
    const u = new URL(route.request().url());
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" });
    route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) });
  });
}
