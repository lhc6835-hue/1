// REGION 01 — EMERALD FOREST, area 6: 기억의 빈터 (Glade of Memory). Where the forest keeps what it forgot.
// Reached over the ruins' memory bridges or by gliding into the old tree's hollow. The chapter's choice happens here.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

export function glade() {
  const b = new MapBuilder("glade", 132, 46, { name: "기억의 빈터", biome: "glade", music: "forest_glade", ambience: ["forest_wind"] });
  b.profile([[0, 34], [20, 34], [24, 32], [36, 32], [37, 42], [49, 42], [50, 32], [58, 32], [62, 30], [80, 30], [84, 32], [132, 32]], M.SOIL);
  // the still pool in the hollow (crossed on memory bridges, or by swimming)
  b.water(37, 38, 49, 41, "pond");
  b.memory(38, 41, 32).memory(44, 47, 32);
  // steps cut into both banks so a swimmer can climb back out (the banks stand 6 tiles above the water)
  b.carve(35, 32, 36, 36).rect(35, 35, 35, 36, T.SOLID, M.MOSSSTONE).rect(36, 37, 36, 37, T.SOLID, M.MOSSSTONE);
  b.carve(50, 32, 51, 36).rect(51, 35, 51, 36, T.SOLID, M.MOSSSTONE).rect(50, 37, 50, 37, T.SOLID, M.MOSSSTONE);
  b.data.back.push({ kind: "giant", x: 70 * 8, y: 30 * 8, seed: 77, w: 60, h: 30 * 8 + 40 });
  b.echo("heart", 71, { text: "echo.heart", main: true, final: true });
  b.landmark("heart", 71, "기억의 심장");
  b.light(71, 26, 90, "#9af0ff", 0.7);
  b.door("from_forest", 124, "forest_edge", "glade_hollow", { label: "고목의 구멍 (숲길로)" });
  b.spot("from_ruins", 4).spot("from_forest", 122);
  b.door("from_ruins", 2, "ruins", "to_glade", { label: "유적으로" });
  for (const [x, sp, h] of [[8, "willow", 120], [16, "birch", 110], [28, "oak", 140], [54, "birch", 100], [90, "willow", 130], [100, "oak", 150], [112, "birch", 120]]) b.backProp("tree", x, { species: sp, h, seed: x * 5, blossom: true });
  for (const x of [12, 26, 56, 64, 78, 88, 96, 108, 118]) b.prop("flowers", x);
  for (const x of [6, 32, 86, 104]) b.prop("fern", x);
  b.gather("dawnbell", 60).gather("dew", 94).gather("wildflower", 22).gather("herb", 110);
  b.spawn("butterfly", 20).spawn("butterfly", 90).spawn("firefly", 30).spawn("firefly", 60).spawn("firefly", 80).spawn("firefly", 100).spawn("deer", 104).spawn("rabbit", 14);
  b.trigger("enter_glade", 2, 10);
  return b.build();
}
