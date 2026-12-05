// REGION 01 — EMERALD FOREST, area 3: 속삭임 계곡 (Whispering Ravine).
// High clifftop path with Tirri's bench over a waterfall, a fishing pond below, a chasm with a broken rope bridge
// (glide across, or climb down to the Firefly Cave), and the way up to the ruins on the far side.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

export function ravine() {
  const b = new MapBuilder("ravine", 240, 72, { name: "속삭임 계곡", biome: "ravine", music: "forest_day", ambience: ["forest_wind", "waterfall"] });
  // ground: village level -> descent to the pond -> cliff with falls -> high path -> chasm -> far side
  b.profile([[0, 30], [10, 30], [12, 32], [16, 32], [24, 40], [28, 40], [30, 42], [34, 42], [36, 44], [52, 44], [53, 26], [80, 26], [84, 24], [112, 24], [118, 24], [119, 66], [153, 66], [154, 24], [176, 24], [184, 28], [200, 28], [212, 22], [240, 22]], M.SOIL);
  // cliff faces are rock
  for (let y = 26; y < 44; y++) for (let x = 53; x < 58; x++) if (b.map.get(x, y) === T.SOLID) b.map.set(x, y, T.SOLID, M.CLIFF);
  for (let y = 24; y < 66; y++) { for (let x = 112; x < 119; x++) if (b.map.get(x, y) === T.SOLID) b.map.set(x, y, T.SOLID, M.CLIFF); for (let x = 154; x < 160; x++) if (b.map.get(x, y) === T.SOLID) b.map.set(x, y, T.SOLID, M.CLIFF); }
  // the pond under the falls: dig it out
  b.carve(36, 44, 51, 47).water(36, 44, 51, 47, "pond");
  b.rect(36, 48, 51, 50, T.SOLID, M.SOIL);
  b.data.props.push({ kind: "waterfall", x: 50 * 8, y: 26 * 8, w: 22, h: 18 * 8 + 4 });
  b.light(50, 40, 70, "#a8e0f0", 0.25);
  // a hollow behind the falls with the first glyph stone
  b.carve(54, 38, 61, 43, BG.CAVE).secret(53, 38, 54, 43, "behind_falls");
  b.glyph("glyph_ravine", 59, { y: 44, label: "물소리 문양석" });
  // switchback ledge from the pond floor up to the high path
  b.platform(30, 35, 37, M.WOOD).platform(36, 46, 32, M.WOOD).ladder(47, 26, 31);
  b.platform(47, 52, 26, M.WOOD);

  // Tirri's bench on the clifftop, looking over the falls
  b.prop("bench", 64).seat("tirri_bench", 64);
  b.echo("echo_lien", 64, { text: "echo.lien", needs: "lantern", main: true });
  b.landmark("bench", 64, "기다림의 벤치");
  // dead tree with the feather; reached by a ladder of roots
  b.backProp("tree", 98, { species: "dead", h: 110, seed: 5 });
  b.platform(92, 101, 14, M.SOIL).ladder(96, 14, 23);
  b.feather("f_ravine", 99, 12);
  // the chasm: broken rope bridge (glide across), ladders down to the cave mouth
  b.bridge(119, 126, 24, "rope").bridge(146, 153, 24, "rope");
  b.ladder(120, 24, 65);
  b.door("cave", 136, "cave", "from_ravine", { y: 66, label: "반딧불 동굴" });
  b.light(136, 63, 50, "#f0c060", 0.5);
  b.gather("page5", 150, { y: 66, quest: "chronicle", hidden: true });
  b.carve(147, 60, 152, 65, BG.CAVE).secret(146, 60, 147, 65, "chasm_nook");
  b.door("cave_exit", 162, "cave", "to_ravine", { label: "동굴 뒷길" });
  b.data.back.push({ kind: "rock", x: 162 * 8, y: 24 * 8, w: 40, h: 26, seed: 3 });
  // pond side
  b.station("fishing", 33, { spot: "pond", y: 42, water: [36 * 8, 52 * 8], night: true });
  b.gather("toy", 31, { y: 42, quest: "q_toy", needsQuest: "q_toy" });
  b.gather("reed", 35, { y: 42 }).gather("reed", 52.5, { y: 44 }).gather("clay", 26, { y: 40 }).gather("stone", 20);
  b.gather("herb", 70).gather("wildflower", 86).gather("mushroom", 106).gather("berry", 170).gather("moss", 180).gather("stone", 200);
  b.gather("dew", 94, { y: 14 });

  // vegetation (ravine: more pines, birches, ferns on the cliffs)
  for (const [x, sp, h] of [[4, "pine", 130], [18, "birch", 100], [26, "oak", 120], [62, "pine", 150], [74, "birch", 110], [88, "oak", 140], [108, "pine", 120], [166, "oak", 130], [190, "pine", 150], [206, "birch", 110], [224, "oak", 150], [234, "pine", 130]]) b.backProp("tree", x, { species: sp, h, seed: x * 11 });
  for (const [x, w] of [[8, 16], [22, 14], [68, 18], [104, 16], [172, 20], [216, 18]]) b.backProp("bush", x, { w, seed: x * 3 });
  for (const x of [14, 58, 78, 90, 160, 196, 228]) b.prop("fern", x);
  for (const [x, w, h] of [[34, 14, 8], [82, 18, 10], [165, 12, 7], [202, 16, 9]]) b.prop("rock", x, { w, h });
  for (const x of [12, 66, 84, 186, 218]) b.prop("flowers", x);
  b.prop("log", 128, { len: 30, y: 66 }).prop("mushrooms", 130, { y: 66, variant: "glow" });
  b.prop("sign", 236, { seed: 9 });

  b.spawn("bird", 70).spawn("bird", 200).spawn("butterfly", 66).spawn("frog", 38, { y: 44 }).spawn("fish", 42, { y: 46 }).spawn("fish", 48, { y: 47 }).spawn("deer", 196);
  b.spawn("firefly", 40).spawn("firefly", 64).spawn("firefly", 140, { y: 60 });
  b.spawn("thornwasp", 186, { y: 22 }).spawn("rotstump", 222);
  b.spot("from_village", 3).spot("from_ruins", 236).spot("from_cave", 136, { y: 66 }).spot("from_cave_exit", 162);
  b.trigger("see_falls", 52, 60);
  b.exit("left", "village", 196);
  b.exit("right", "ruins", 3);
  return b.build();
}
