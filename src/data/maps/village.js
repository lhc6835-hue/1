// REGION 01 — EMERALD FOREST, area 2: 솔빛 마을 (Sunpine Village). A hillside village under old trees.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

export function village() {
  const b = new MapBuilder("village", 200, 52, { name: "솔빛 마을", biome: "village", music: "village_day", ambience: ["birds"] });
  b.profile([[0, 40], [8, 40], [12, 38], [44, 38], [46, 37], [60, 37], [62, 38], [118, 38], [122, 36], [150, 36], [154, 38], [168, 38], [170, 37], [180, 37], [181, 40], [186, 40], [187, 37], [200, 37]], M.SOIL);
  // the village path is packed earth
  for (let x = 12; x < 180; x++) { const y = Math.floor(b.gy(x) / 8); if (b.map.get(x, y) === T.SOLID) b.map.set(x, y, T.SOLID, M.PATH); }
  // creek with a plank bridge
  b.water(181, 38, 186, 39, "stream");
  b.bridge(180, 187, 37, "plank");

  // Fell's tree: a giant with a pulley lift up to the treehouse
  b.data.back.push({ kind: "giant", x: 26 * 8, y: 38 * 8, seed: 21, w: 50, h: 38 * 8 + 20 });
  b.platform(18, 36, 14, M.WOOD);
  b.mover(37, 37, 3, 0, -23, 9);             // lift: 3 tiles wide, travels 23 tiles up and back
  b.prop("lanternpost", 36, { y: 14 });
  b.door("treehouse", 27, "treehouse", "from_village", { y: 14, label: "펠의 나무집", style: "hatch" });
  b.gather("page2", 20, { y: 14, quest: "chronicle", hidden: true });

  b.prop("building", 48, { type: "cottage", seed: 3 });
  b.door("home", 48, "home", "from_village", { label: "나의 집" });
  b.prop("flowerbox", 54).prop("fence", 57);
  b.prop("well", 66);
  b.prop("board", 76);
  b.station("boards", 76);
  b.prop("building", 88, { type: "inn", seed: 7 });
  b.door("inn", 88, "inn", "from_village", { label: "여관 '느린 사과'" });
  b.prop("barrel", 97).prop("barrel", 98.5).prop("crate", 79);
  // the square
  b.prop("lamp", 100).prop("bench", 104).prop("lamp", 110).prop("statue", 107, { layer: "back" });
  b.seat("square_bench", 104);
  b.landmark("square", 105, "마을 광장");
  b.prop("building", 125, { type: "shop", seed: 11 });
  b.door("shop", 125, "shop", "from_village", { label: "코코 잡화점" });
  b.prop("building", 136, { type: "house", seed: 17 });
  b.door("tirri_house", 136, null, null, { label: "티리의 집", locked: "문이 잠겨 있다. 안에서 낡은 시계 소리만 들린다." });
  b.prop("bench", 141).seat("tirri_bench", 141);
  b.prop("building", 151, { type: "smithy", seed: 5 });
  b.door("smithy", 149, "smithy", "from_village", { label: "바렌의 대장간" });
  b.prop("anvil", 158).prop("barrel", 160);
  b.prop("building", 165, { type: "herb", seed: 9 });
  b.door("herb", 165, "herb", "from_village", { label: "루엘의 약초방" });
  b.prop("drying", 172);
  b.prop("building", 176, { type: "archive", seed: 13 });
  b.door("archive", 176, "archive", "from_village", { label: "기록관" });
  // the archive's roof terrace: a ladder up the side to a feather
  b.ladder(171, 18, 36);
  b.platform(170, 180, 18, M.WOOD);
  b.feather("f_village", 178, 16);
  b.prop("bench", 190).seat("creek_bench", 190);
  b.prop("lamp", 194).prop("sign", 197, { seed: 6 });

  // trees around the edges, never in a row
  for (const [x, sp, h] of [[4, "oak", 140], [10, "pine", 120], [40, "birch", 100], [58, "oak", 130], [114, "oak", 150], [131, "birch", 90], [184, "willow", 110], [196, "oak", 130]]) b.backProp("tree", x, { species: sp, h, seed: x * 3 + 1 });
  for (const [x, w] of [[6, 18], [43, 14], [61, 16], [117, 18], [146, 14], [192, 18]]) b.backProp("bush", x, { w, seed: x });
  for (const x of [15, 52, 72, 113, 132, 168, 188]) b.prop("flowers", x);
  b.gather("wildflower", 14).gather("berry", 42).gather("herb", 116).gather("acorn", 197);

  b.spawn("bird", 70).spawn("bird", 128).spawn("butterfly", 54).spawn("butterfly", 112).spawn("cat", 95).spawn("firefly", 184).spawn("firefly", 60);
  b.spot("from_forest", 4).spot("from_ravine", 196).spot("festival", 105);
  b.trigger("enter_village", 4, 14);
  b.exit("left", "forest_edge", 247);
  b.exit("right", "ravine", 3);
  return b.build();
}
