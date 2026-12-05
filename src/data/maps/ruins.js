// REGION 01 — EMERALD FOREST, area 5: 약속의 유적 (Ruins of the Promise). Serafine's camp, a broken colonnade,
// the third glyph, the Warden's gate and arena, the sanctum with the Memory Lantern, and memory bridges up to the glade.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

export function ruins() {
  const b = new MapBuilder("ruins", 216, 56, { name: "약속의 유적", biome: "ruins", music: "ruins", ambience: ["forest_wind"] });
  b.profile([[0, 40], [34, 40], [35, 40], [66, 40], [74, 36], [78, 32], [130, 32], [131, 40], [216, 40]], M.SOIL);
  // stone floors in the colonnade, terrace and arena
  const stoneTop = (x0, x1) => { for (let x = x0; x < x1; x++) { const y = Math.floor(b.gy(x) / 8); for (let k = 0; k < 4; k++) if (b.map.get(x, y + k) === T.SOLID) b.map.set(x, y + k, T.SOLID, M.BRICK); } };
  stoneTop(34, 66); stoneTop(78, 130); stoneTop(132, 214);
  for (let y = 32; y < 40; y++) b.map.set(130, y, T.SOLID, M.BRICK);
  b.bgRect(132, 18, 213, 39, BG.RUIN);
  // camp
  b.prop("tent", 16).prop("campfire", 24).prop("crate", 12).prop("barrel", 13.5);
  b.station("cooking", 24, { kind: "fire", label: "모닥불" });
  b.light(24, 39, 70, "#ff9a50", 1, { flicker: true, fire: true, night: false });
  // colonnade: pillars and an arch, half-buried statues
  for (const x of [38, 46, 54, 62]) b.prop("pillar", x, { seed: x, layer: "back" });
  b.prop("arch", 50, { layer: "back" }).prop("statue", 58, { layer: "back", seed: 2 });
  b.glyph("glyph_ruins", 64, { label: "약속의 문양석" });
  // a stack of fallen blocks up to the feather and a chronicle page
  b.platform(80, 84, 27, M.BRICK).platform(86, 90, 22, M.BRICK).platform(81, 85, 17, M.BRICK);
  b.feather("f_ruins", 83, 15);
  b.gather("page4", 89, { y: 22, quest: "chronicle", hidden: true });
  for (const x of [96, 112, 122]) b.prop("pillar", x, { seed: x * 3, layer: "back" });
  b.prop("arch", 106, { layer: "back", seed: 4 });
  // the Warden's gate: a wall of grown stone that opens for the three glyphs
  b.rect(131, 18, 132, 39, T.SOLID, M.MOSSSTONE);
  b.data.gates = [{ id: "warden_gate", x0: 131, y0: 18, x1: 132, y1: 39, opens: "glyphs3", label: "파수꾼의 문" }];
  b.landmark("gate", 132, "파수꾼의 문");
  // arena and sanctum
  b.rect(211, 10, 215, 39, T.SOLID, M.BRICK);
  for (const x of [140, 160, 180]) b.prop("pillar", x, { seed: x, layer: "back" });
  b.prop("statue", 200, { layer: "back", seed: 7 });
  b.platform(133, 136, 36, M.BRICK);
  b.spawn("warden", 172, { boss: true });
  b.trigger("arena", 136, 150);
  b.data.props.push({ kind: "altar", x: 204 * 8, y: 40 * 8 });
  b.trigger("altar", 202, 207);
  b.light(204, 37, 60, "#9af0ff", 0.6);
  // memory bridges: visible and solid only under the Memory Lantern's light
  b.memory(196, 201, 35).memory(203, 208, 30).memory(196, 201, 25).memory(203, 208, 20);
  b.platform(186, 210, 15, M.BRICK);
  b.door("to_glade", 192, "glade", "from_ruins", { y: 15, label: "빛이 새어 나오는 틈" });
  b.light(192, 13, 50, "#c8f0ff", 0.5);

  for (const [x, sp, h] of [[4, "oak", 140], [9, "pine", 120], [30, "dead", 90], [72, "oak", 150], [92, "birch", 100], [126, "dead", 80], [150, "oak", 160], [190, "pine", 140]]) b.backProp("tree", x, { species: sp, h, seed: x * 7 + 3, dark: x > 132 ? -0.15 : 0 });
  for (const [x, w] of [[28, 16], [68, 14], [100, 18], [118, 16]]) b.backProp("bush", x, { w, seed: x });
  for (const [x, w, h] of [[34, 12, 7], [70, 16, 9], [126, 14, 8], [146, 10, 6]]) b.prop("rock", x, { w, h });
  for (const x of [8, 42, 88, 116]) b.prop("fern", x);
  b.gather("herb", 6).gather("moss", 60).gather("stone", 76).gather("mushroom", 110).gather("wildflower", 30);

  b.spawn("thornwasp", 44, { y: 33 }).spawn("thornwasp", 70, { y: 28 }).spawn("rotstump", 104).spawn("rotstump", 120).spawn("thornwasp", 114, { y: 24 });
  b.spawn("butterfly", 20).spawn("bird", 92).spawn("firefly", 24);
  b.spot("from_ravine", 3).spot("from_glade", 190, { y: 15 });
  b.trigger("meet_serafine", 10, 20);
  b.exit("left", "ravine", 236);
  return b.build();
}
