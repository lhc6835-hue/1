// Item icons: 16x16 procedural pixel icons from a shape + two colors, outlined with sel-out.
// Returned as data URLs (for the DOM UI) and canvases (for in-world drops).

import { ArtBuffer } from "../engine/art.js";
import { item } from "../data/items.js";
import { shade, mix } from "../core/util.js";

const cache = new Map();
const INK = "#0b0910";

function draw(shape, a, b) {
  const g = new ArtBuffer(16, 16);
  const d1 = shade(a, -0.35), l1 = shade(a, 0.25), lb = shade(b, 0.2), db = shade(b, -0.3);
  const P = (x, y, c) => g.px(x, y, c);
  const R = (x0, y0, x1, y1, c) => g.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, c);
  switch (shape) {
    case "flower": g.vline(8, 8, 14, "#3a5a2a"); P(7, 11, "#4a7a3a"); P(6, 10, "#4a7a3a"); for (const [x, y] of [[8, 3], [6, 5], [10, 5], [7, 7], [9, 7]]) g.disc(x, y, 1.6, a); g.disc(8, 5, 1, b); P(8, 5, "#f0d060"); break;
    case "herb": for (const [x, y, r] of [[6, 9, 2.6], [10, 8, 2.8], [8, 5, 2.6]]) g.ellipse(x, y, r * 0.7, r, a); g.vline(8, 6, 14, d1); P(6, 8, b); P(10, 7, b); P(8, 4, b); break;
    case "mushroom": R(7, 9, 9, 14, b); g.vline(9, 9, 14, shade(b, -0.2)); g.ellipse(8, 7, 5, 3, a); g.hline(4, 12, 9, d1); P(6, 5, l1); P(7, 5, l1); P(10, 6, b); break;
    case "berry": g.line(8, 3, 10, 1, "#3a5a2a"); P(6, 3, "#4a7a3a"); P(7, 3, "#4a7a3a"); for (const [x, y] of [[6, 8], [10, 8], [8, 11], [8, 6]]) { g.disc(x, y, 2.2, a); P(x - 1, y - 1, b); } break;
    case "branch": g.line(2, 13, 13, 3, a); g.line(2, 14, 13, 4, d1); g.line(7, 8, 10, 10, a); g.line(9, 6, 9, 3, a); P(10, 2, "#4a7a3a"); P(11, 11, "#4a7a3a"); break;
    case "bell": g.vline(8, 2, 14, "#3a5a2a"); g.ellipse(6, 9, 2.5, 3, a); g.hline(4, 8, 12, b); P(5, 8, b); g.ellipse(11, 6, 2, 2.5, a); P(10, 5, b); g.hline(9, 13, 8, lb); break;
    case "acorn": g.ellipse(8, 10, 4, 4.5, a); g.ellipse(8, 6, 5, 2.4, b); P(8, 3, d1); P(8, 2, d1); P(6, 9, l1); P(6, 10, l1); for (let x = 4; x <= 12; x += 2) P(x, 6, db); break;
    case "dew": g.disc(8, 10, 4, a); P(8, 4, a); g.rect(7, 5, 3, 3, a); P(6, 8, b); P(7, 7, b); P(6, 9, b); break;
    case "moss": g.ellipse(8, 10, 6, 3.5, a); for (let i = 0; i < 9; i++) P(3 + i * 1.3 | 0, 8 + (i % 3), b); g.hline(3, 13, 13, d1); break;
    case "reed": for (const x of [5, 8, 11]) { g.vline(x, 4 + (x % 3), 14, a); g.ellipse(x, 4 + (x % 3), 1, 2.5, b); } break;
    case "stone": g.ellipse(8, 10, 5.5, 4, a); P(5, 8, b); P(6, 8, b); P(6, 7, b); g.hline(4, 12, 13, d1); break;
    case "ore": g.ellipse(8, 9, 5.5, 5, "#4a4a52"); for (const [x, y] of [[6, 7], [10, 9], [7, 11], [9, 6]]) { P(x, y, b); P(x + 1, y, a); } break;
    case "coal": g.ellipse(8, 9, 5, 4.5, a); P(7, 8, b); P(9, 10, b); P(8, 9, "#fff0a0"); P(6, 10, shade(b, -0.3)); break;
    case "crystal": g.poly([[8, 1], [11, 5], [10, 14], [6, 14], [5, 5]], a); g.poly([[8, 2], [10, 5], [9, 12], [8, 12]], b); g.vline(7, 5, 12, shade(a, 0.1)); g.poly([[3, 9], [5, 8], [6, 14], [3, 14]], shade(a, -0.15)); break;
    case "log": g.rect(2, 6, 12, 6, a); g.ellipse(13, 9, 2, 3, b); P(13, 9, a); g.hline(2, 12, 6, l1); g.hline(2, 12, 11, d1); break;
    case "plank": for (let i = 0; i < 2; i++) { g.rect(2, 5 + i * 4, 12, 3, i ? a : b); g.hline(2, 13, 5 + i * 4 + 2, d1); } break;
    case "rope": for (let i = 0; i < 3; i++) g.ellipse(8, 8, 5 - i * 1.5, 4 - i, i % 2 ? b : a); P(8, 8, d1); g.line(12, 10, 14, 14, a); break;
    case "cloth": g.poly([[2, 5], [13, 3], [14, 12], [3, 13]], a); g.line(2, 5, 13, 3, b); g.line(4, 8, 13, 7, b); g.line(4, 11, 13, 10, shade(a, -0.15)); break;
    case "ingot": g.poly([[3, 11], [5, 6], [12, 6], [14, 11]], a); g.hline(5, 12, 6, b); g.hline(4, 13, 8, b); break;
    case "feather": g.line(4, 14, 12, 2, "#8a8a8a"); for (let i = 0; i < 8; i++) { g.line(5 + i, 13 - i * 1.4 | 0, 4 + i, 9 - i * 1.4 | 0, a); g.line(6 + i, 13 - i * 1.4 | 0, 10 + i, 12 - i * 1.4 | 0, b); } break;
    case "fish": g.ellipse(7, 8, 5, 2.8, a); g.poly([[11, 8], [15, 4], [15, 12]], a); g.hline(3, 10, 9, b); g.hline(4, 9, 10, b); P(4, 7, INK); P(3, 7, "#ffffff"); g.line(6, 5, 8, 4, d1); break;
    case "eel": for (let x = 2; x < 15; x++) { const y = 8 + Math.round(Math.sin(x * 0.8) * 2); P(x, y, a); P(x, y + 1, b); } P(3, 7, INK); break;
    case "boot": g.rect(5, 3, 5, 9, a); g.rect(5, 10, 9, 4, a); g.hline(5, 13, 13, d1); P(6, 4, b); break;
    case "plate": g.ellipse(8, 11, 7, 3, "#c8c0b0"); g.ellipse(8, 11, 5, 2, "#e8e0d0"); g.ellipse(8, 9, 4, 2, a); P(5, 9, INK); g.poly([[11, 9], [13, 7], [13, 11]], a); break;
    case "skewer": g.line(2, 14, 14, 2, "#a8845a"); for (const [x, y] of [[5, 11], [8, 8], [11, 5]]) { g.ellipse(x, y, 2.4, 2, a); P(x - 1, y - 1, b); } break;
    case "jar": g.rect(4, 5, 8, 9, b); g.rect(5, 7, 6, 6, a); g.rect(4, 3, 8, 2, "#8a6a44"); P(5, 8, shade(a, 0.4)); break;
    case "cup": g.rect(4, 6, 7, 7, b); g.ellipse(13, 9, 2, 2, b); g.erase(13, 9); g.hline(4, 10, 6, a); g.hline(5, 9, 7, a); P(6, 3, "#ffffff80"); P(8, 2, "#ffffff80"); break;
    case "bowl": g.ellipse(8, 9, 6.5, 2, a); g.poly([[1, 9], [15, 9], [12, 14], [4, 14]], "#7a5a3e"); g.hline(2, 14, 9, b); P(6, 8, b); P(10, 8, shade(b, 0.3)); P(7, 5, "#ffffff70"); P(9, 4, "#ffffff70"); break;
    case "bread": g.ellipse(8, 10, 6.5, 4, a); g.ellipse(8, 9, 5, 2.5, b); for (const x of [5, 8, 11]) P(x, 9, shade(a, -0.2)); break;
    case "pie": g.ellipse(8, 10, 7, 3.5, a); g.ellipse(8, 9, 5, 2, "#c8743a"); for (const [x, y] of [[6, 9], [9, 8], [10, 10]]) P(x, y, b); break;
    case "basket": g.ellipse(8, 9, 6, 2, shade(a, -0.3)); g.poly([[2, 9], [14, 9], [12, 14], [4, 14]], a); for (let x = 3; x < 14; x += 2) g.vline(x, 10, 13, b); g.line(3, 9, 8, 3, a); g.line(8, 3, 13, 9, a); break;
    case "chair": g.rect(4, 2, 2, 12, a); g.rect(4, 8, 8, 2, b); g.vline(11, 10, 14, a); g.vline(5, 10, 14, a); break;
    case "table": g.rect(2, 6, 12, 2, b); g.vline(3, 8, 14, a); g.vline(12, 8, 14, a); break;
    case "pot": g.poly([[4, 8], [12, 8], [11, 14], [5, 14]], a); g.hline(3, 12, 8, shade(a, 0.2)); for (const [x, y] of [[6, 5], [9, 4], [8, 6], [11, 6]]) g.disc(x, y, 1.6, b); break;
    case "lantern": g.rect(5, 4, 6, 9, a); g.rect(6, 6, 4, 5, b); P(7, 7, "#ffffff"); g.hline(7, 8, 2, a); g.hline(4, 11, 13, a); break;
    case "shelf": g.rect(3, 2, 10, 12, a); for (const y of [5, 9]) g.hline(3, 12, y, shade(a, -0.3)); for (let x = 4; x < 12; x += 2) { P(x, 4, b); P(x, 3, x % 4 ? b : "#8a4a3a"); P(x + 1, 8, "#5a7a9a"); } break;
    case "frame": g.rect(2, 3, 12, 10, a); g.rect(3, 4, 10, 8, b); g.poly([[3, 11], [7, 7], [10, 9], [12, 8], [12, 11]], "#4a7a3a"); break;
    case "bed": g.rect(1, 8, 14, 4, a); g.rect(2, 7, 12, 2, b); g.rect(2, 6, 3, 2, "#e8e0d0"); g.vline(1, 5, 13, a); break;
    case "candle": g.rect(6, 6, 4, 8, a); P(8, 4, b); P(8, 3, "#fff0a0"); P(7, 5, INK); break;
    case "rod": g.line(2, 14, 13, 2, a); g.line(13, 2, 13, 10, b); P(13, 11, "#c84a3a"); P(4, 12, "#3a3a3a"); P(5, 12, "#3a3a3a"); break;
    case "axe": g.line(3, 14, 10, 4, a); g.poly([[8, 2], [13, 3], [13, 8], [10, 6]], b); break;
    case "pick": g.line(3, 14, 10, 5, a); g.line(4, 4, 14, 8, b); g.line(4, 5, 13, 9, shade(b, -0.25)); break;
    case "sword": g.line(3, 13, 12, 3, a); g.line(4, 13, 13, 3, shade(a, 0.25)); g.line(2, 10, 6, 14, "#c8a84a"); P(2, 14, b); P(3, 13, b); break;
    case "vest": g.poly([[4, 3], [12, 3], [13, 14], [3, 14]], a); g.vline(8, 5, 14, b); g.poly([[6, 3], [10, 3], [8, 7]], "#d8d0c0"); break;
    case "ring": g.disc(8, 9, 4.5, a); for (let y = 6; y <= 12; y++) for (let x = 5; x <= 11; x++) if ((x - 8) ** 2 + (y - 9) ** 2 <= 6) g.erase(x, y); g.disc(8, 4, 2, b); P(7, 3, "#ffffff"); break;
    case "gloves": g.rect(3, 6, 5, 8, a); g.rect(9, 5, 5, 9, a); for (const x of [3, 5, 9, 11, 13]) P(x, 5, a); g.hline(3, 7, 12, b); g.hline(9, 13, 12, b); break;
    case "cloak": g.poly([[6, 2], [10, 2], [14, 14], [2, 14]], a); g.line(8, 3, 8, 14, b); g.line(6, 4, 4, 13, shade(a, 0.2)); P(8, 2, "#d8c878"); break;
    case "letter": g.rect(2, 4, 12, 9, a); g.line(2, 4, 8, 9, shade(a, -0.2)); g.line(14, 4, 8, 9, shade(a, -0.2)); g.disc(8, 9, 1.6, b); break;
    case "page": g.poly([[3, 2], [11, 2], [13, 4], [13, 14], [3, 14]], a); for (let y = 5; y < 13; y += 2) g.hline(5, 11, y, b); break;
    case "toy": g.ellipse(8, 10, 4, 3, a); g.disc(6, 6, 2.5, a); P(4, 3, a); P(7, 3, a); P(5, 6, INK); g.line(11, 10, 14, 7, a); P(14, 7, b); P(6, 8, b); break;
    default: g.disc(8, 8, 5, a); P(6, 6, b);
  }
  g.outline(INK);
  return g;
}

export function iconCanvas(id) {
  const k = "c:" + id;
  if (!cache.has(k)) { const it = item(id); const [s, a, b] = it.icon; cache.set(k, draw(s, a, b).toCanvas()); }
  return cache.get(k);
}
export function iconURL(id) {
  const k = "u:" + id;
  if (!cache.has(k)) {
    const c = iconCanvas(id);
    const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16; cv.getContext("2d").drawImage(c, 0, 0);
    cache.set(k, cv.toDataURL());
  }
  return cache.get(k);
}
