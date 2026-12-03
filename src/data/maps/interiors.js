// Interiors of Emerald Forest. Each room is a small side-view box with its own floor, back wall and furniture.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

function room(id, name, w, h, opts = {}) {
  const b = new MapBuilder(id, w, h, { name, biome: "interior", interior: true, music: opts.music, ambience: opts.ambience || [], palette: opts.palette });
  const floor = h - 4;
  b.rect(0, 0, w - 1, h - 1, T.SOLID, opts.wall || M.BRICK);
  b.carve(2, 3, w - 3, floor - 1, opts.bg ?? BG.PLASTER);
  b.rect(2, floor, w - 3, h - 1, T.SOLID, M.FLOOR);
  b.floor = floor;
  return b;
}

export function inn() {
  const b = room("inn", "여관 '느린 사과'", 64, 36, { music: "inn_cider" });
  const f = b.floor; // 32
  // upstairs: guest rooms reached by a ladder-stair
  b.platform(30, 61, 18, M.WOOD);
  b.ladder(29, 18, f - 1);
  b.bgRect(2, 3, 61, 17, BG.WOOD);
  b.door("from_village", 6, "village", "inn", { label: "밖으로", y: f });
  b.spot("from_village", 6, { y: f });
  b.prop("hearth", 15, { y: f });
  b.station("cooking", 15, { y: f, kind: "kitchen", label: "여관 화덕" });
  b.prop("counter", 22, { y: f }).prop("shelf", 21, { y: f, layer: "back" });
  b.prop("table", 36, { y: f }).prop("chair", 32, { y: f }).prop("chair", 40, { y: f, flip: true });
  b.prop("table", 48, { y: f }).prop("chair", 44, { y: f }).prop("chair", 52, { y: f, flip: true });
  b.prop("barrel", 58, { y: f }).prop("barrel", 59.5, { y: f });
  b.prop("candle", 36, { y: f - 1.5 }).prop("candle", 48, { y: f - 1.5 });
  b.prop("rug", 40, { y: f });
  b.light(15, f - 2, 70, "#ff9a50", 1, { flicker: true, fire: true });
  b.light(36, f - 4, 40, "#ffb060", 0.6).light(48, f - 4, 40, "#ffb060", 0.6).light(45, 14, 60, "#ffb060", 0.5);
  // upstairs bedroom for travellers
  b.prop("bed", 52, { y: 18 }).prop("dresser", 40, { y: 18 }).prop("painting", 46, { y: 13, layer: "back" }).prop("candle", 57, { y: 18 });
  b.station("beds", 52, { y: 18, label: "여관 침대", inn: true });
  b.seat("inn_seat_a", 32, { y: f }).seat("inn_seat_b", 44, { y: f });
  return b.build();
}

export function shop() {
  const b = room("shop", "코코 잡화점", 48, 34, { music: "village_hush" });
  const f = b.floor;
  b.door("from_village", 5, "village", "shop", { label: "밖으로", y: f }).spot("from_village", 5, { y: f });
  b.prop("counter", 18, { y: f }).prop("shelf", 12, { y: f, layer: "back" }).prop("shelf", 26, { y: f, layer: "back" }).prop("shelf", 34, { y: f, layer: "back" });
  b.prop("crate", 38, { y: f }).prop("crate", 39, { y: f - 1.4 }).prop("barrel", 42, { y: f }).prop("plantpot", 8, { y: f });
  b.prop("bed", 28, { y: f, layer: "back" }).prop("lanternpost", 22, { y: f });
  b.light(18, f - 6, 60, "#ffc070", 0.7).light(34, f - 6, 50, "#ffc070", 0.5);
  return b.build();
}

export function smithy() {
  const b = room("smithy", "바렌의 대장간", 48, 34, { music: "village_hush", bg: BG.RUIN, wall: M.BRICK });
  const f = b.floor;
  b.door("from_village", 5, "village", "smithy", { label: "밖으로", y: f }).spot("from_village", 5, { y: f });
  b.prop("hearth", 26, { y: f });
  b.prop("anvil", 18, { y: f }).prop("workbench", 34, { y: f }).prop("barrel", 40, { y: f }).prop("shelf", 12, { y: f, layer: "back" });
  b.station("crafting", 34, { y: f, label: "작업대" });
  b.prop("bed", 8, { y: f, layer: "back" });
  b.light(26, f - 3, 90, "#ff7a30", 1.1, { flicker: true, fire: true });
  return b.build();
}

export function herb() {
  const b = room("herb", "루엘의 약초방", 44, 34, { music: "village_hush", bg: BG.WOOD });
  const f = b.floor;
  b.door("from_village", 5, "village", "herb", { label: "밖으로", y: f }).spot("from_village", 5, { y: f });
  b.prop("drying", 14, { y: f, layer: "back" }).prop("counter", 16, { y: f }).prop("shelf", 26, { y: f, layer: "back" });
  for (const x of [8, 30, 33, 36]) b.prop("plantpot", x, { y: f });
  b.prop("pot", 22, { y: f }).prop("bed", 36, { y: f, layer: "back" }).prop("candle", 16, { y: f - 2 });
  b.station("cooking", 22, { y: f, kind: "kitchen", label: "약탕기" });
  b.light(18, f - 6, 60, "#d8f0a0", 0.5);
  return b.build();
}

export function archive() {
  const b = room("archive", "기록관", 52, 40, { music: "night_stars", bg: BG.WOOD, wall: M.BRICK });
  const f = b.floor;
  b.platform(3, 30, 20, M.WOOD).ladder(31, 20, f - 1);
  b.door("from_village", 46, "village", "archive", { label: "밖으로", y: f }).spot("from_village", 46, { y: f });
  for (const x of [6, 12, 18, 24]) b.prop("shelf", x, { y: f, layer: "back" });
  for (const x of [6, 12, 18, 24]) b.prop("shelf", x, { y: 20, layer: "back" });
  b.prop("table", 16, { y: f }).prop("chair", 12, { y: f }).prop("chair", 20, { y: f, flip: true });
  b.prop("candle", 16, { y: f - 1.5 }).prop("rug", 16, { y: f });
  b.prop("chair", 37, { y: f }); // the empty chair
  b.landmark("empty_chair", 37, "빈 의자");
  b.prop("bed", 10, { y: 20 });
  b.prop("painting", 40, { y: f - 7, layer: "back" });
  b.light(16, f - 3, 60, "#ffc070", 0.7, { flicker: true }).light(40, 8, 50, "#a8c8f0", 0.5);
  b.station("boards", 24, { y: f, kind: "chronicle", label: "연대기 책상" });
  return b.build();
}

export function home() {
  const b = room("home", "나의 집", 48, 34, { music: "village_hush", bg: BG.WOOD });
  const f = b.floor;
  b.door("from_village", 5, "village", "home", { label: "밖으로", y: f }).spot("from_village", 5, { y: f });
  b.prop("bed", 40, { y: f });
  b.station("beds", 40, { y: f, label: "내 침대", home: true });
  b.prop("hearth", 14, { y: f });
  b.station("cooking", 14, { y: f, kind: "kitchen", label: "부엌" });
  b.prop("workbench", 24, { y: f });
  b.station("crafting", 24, { y: f, label: "작업대" });
  b.light(14, f - 3, 60, "#ff9a50", 0.8, { flicker: true, fire: true });
  b.data.house = { x0: 8 * 8, x1: 44 * 8, floor: f * 8, wallY0: 6 * 8, wallY1: (f - 3) * 8 };
  b.station("boards", 30, { y: f, kind: "decorate", label: "꾸미기" });
  return b.build();
}

export function treehouse() {
  const b = room("treehouse", "펠의 나무집", 44, 32, { music: "forest_glade", bg: BG.WOOD, wall: M.WOOD });
  const f = b.floor;
  b.door("from_village", 6, "village", "treehouse", { label: "내려가기", y: f }).spot("from_village", 6, { y: f });
  b.prop("workbench", 20, { y: f }).prop("shelf", 30, { y: f, layer: "back" }).prop("waterwheel", 36, { y: f, layer: "back" });
  b.prop("crate", 12, { y: f }).prop("bed", 10, { y: f, layer: "back" }).prop("lanternpost", 26, { y: f });
  b.light(20, f - 6, 60, "#ffd890", 0.6);
  return b.build();
}

export function bramhouse() {
  const b = room("bramhouse", "브람의 오두막", 32, 30, { music: "village_hush", bg: BG.WOOD, wall: M.WOOD });
  const f = b.floor;
  b.door("from_forest", 5, "forest_edge", "bramhouse", { label: "밖으로", y: f }).spot("from_forest", 5, { y: f });
  b.prop("bed", 15, { y: f }).prop("table", 23, { y: f }).prop("chair", 26, { y: f, flip: true }).prop("hearth", 8, { y: f, layer: "back" });
  b.light(8, f - 3, 50, "#ff8a40", 0.6, { flicker: true, fire: true });
  return b.build();
}
