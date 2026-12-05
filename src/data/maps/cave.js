// REGION 01 — EMERALD FOREST, area 4: 반딧불 동굴 (Firefly Cave). Under the ravine chasm.
// Glowcoal seams, an underground pool with glowfin, gloomspores, and a vine wall up to the crystal chamber.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

export function cave() {
  const b = new MapBuilder("cave", 170, 62, { name: "반딧불 동굴", biome: "cave", music: "ruins", ambience: [] });
  b.rect(0, 0, 169, 61, T.SOLID, M.CAVE);
  // hall 1 (floor row 46)
  b.carve(2, 36, 60, 45, BG.CAVE).blob(20, 36, 12, 5).blob(44, 35, 13, 6).blob(8, 38, 6, 4);
  // step down into the pool chamber (floor row 52, pool sunk to row 56)
  b.carve(58, 40, 74, 51, BG.CAVE).blob(66, 40, 9, 5);
  b.carve(72, 38, 102, 51, BG.CAVE).blob(86, 38, 16, 7);
  b.carve(76, 52, 92, 55).water(76, 52, 92, 55, "pool");
  // stepping stones over the pool
  b.platform(81, 82, 50, M.CAVE).platform(87, 88, 50, M.CAVE);
  // corridor east (floor row 52) to the back exit
  b.carve(100, 44, 166, 51, BG.CAVE).blob(134, 44, 12, 4).blob(156, 44, 9, 5);
  // the vine shaft up to the crystal chamber
  b.carve(115, 14, 125, 43, BG.CAVE);
  b.vine(124, 16, 51);
  b.carve(98, 6, 152, 15, BG.CAVE).blob(124, 7, 20, 4).blob(146, 9, 8, 5);
  b.platform(128, 133, 11, M.CAVE);
  // a dead-end pocket with a false wall (lantern or a curious hand finds it)
  b.carve(4, 50, 16, 55, BG.CAVE).secret(10, 46, 12, 49, "cave_drop");

  // stations and gathering (explicit y: in a cave the surface is the floor, not the top of the map)
  b.door("from_ravine", 5, "ravine", "cave", { y: 46, label: "계곡으로" });
  b.spot("from_ravine", 7, { y: 46 });
  b.door("to_ravine", 163, "ravine", "cave_exit", { y: 52, label: "바깥으로 (계곡 건너편)" });
  b.spot("to_ravine", 161, { y: 52 });
  b.gather("glowcoal", 24, { y: 46, tool: "pickaxe" }).gather("glowcoal", 50, { y: 46, tool: "pickaxe" }).gather("glowcoal", 97, { y: 52, tool: "pickaxe" }).gather("glowcoal", 142, { y: 52, tool: "pickaxe" });
  b.gather("copper", 34, { y: 46, tool: "pickaxe" }).gather("copper", 108, { y: 52, tool: "pickaxe" }).gather("stone", 64, { y: 52 }).gather("copper", 14, { y: 56, tool: "pickaxe" });
  b.gather("crystal", 147, { y: 16, tool: "pickaxe" });
  b.gather("mushroom", 70, { y: 52 }).gather("moss", 112, { y: 52 });
  b.gather("page3", 102, { y: 16, quest: "chronicle", hidden: true });
  b.glyph("glyph_cave", 138, { y: 16, label: "반딧불 문양석" });
  b.feather("f_cave", 130, 9);
  b.station("fishing", 74, { spot: "cave", y: 52, water: [76 * 8, 93 * 8] });
  b.data.props.push({ kind: "glowcrystal", x: 30 * 8, y: 46 * 8 }, { kind: "glowcrystal", x: 56 * 8, y: 46 * 8 }, { kind: "glowcrystal", x: 98 * 8, y: 52 * 8 }, { kind: "glowcrystal", x: 145 * 8, y: 16 * 8 }, { kind: "glowcrystal", x: 150 * 8, y: 16 * 8 }, { kind: "glowcrystal", x: 120 * 8, y: 52 * 8 });
  for (const [x, y] of [[18, 46], [42, 46], [68, 52], [110, 52], [126, 16], [158, 52]]) b.prop("mushrooms", x, { y, variant: "glow", seed: x });
  for (const [x, y] of [[30, 45], [56, 45], [98, 51], [145, 15], [150, 15], [120, 51], [6, 44]]) b.light(x, y, 54, "#6ab8e8", 0.65);
  for (const [x, y] of [[18, 45], [42, 45], [68, 51], [110, 51], [158, 51]]) b.light(x, y, 30, "#7ae0b0", 0.4);
  b.light(5, 42, 60, "#c8d8e8", 0.45);
  b.prop("rock", 46, { y: 46, w: 16, h: 9 }).prop("rock", 104, { y: 52, w: 12, h: 7 }).prop("stump", 150, { y: 52 });
  b.spawn("firefly", 20, { y: 42 }).spawn("firefly", 46, { y: 40 }).spawn("firefly", 86, { y: 44 }).spawn("firefly", 120, { y: 30 }).spawn("firefly", 140, { y: 12 });
  b.spawn("glowfin", 84, { y: 54 }).spawn("glowfin", 90, { y: 55 });
  b.spawn("gloomspore", 40, { y: 46 }).spawn("gloomspore", 130, { y: 52 }).spawn("gloomspore", 110, { y: 16 }).spawn("gloomspore", 152, { y: 52 });
  b.trigger("enter_cave", 6, 14);
  return b.build();
}
