// REGION 01 — EMERALD FOREST, area 1: 이끼문 숲길 (Mossgate Trail). The prologue and the art benchmark.
import { MapBuilder, M, BG } from "../../world/builder.js";
import { T } from "../../world/tiles.js";

export function forestEdge() {
  const b = new MapBuilder("forest_edge", 250, 60, { name: "이끼문 숲길", biome: "forest", music: "forest_day", ambience: ["forest_wind", "birds"] });
  b.profile([[0, 42], [14, 42], [18, 38], [30, 38], [38, 42], [52, 42], [56, 46], [70, 46], [72, 48], [80, 48], [82, 46], [96, 46], [97, 40], [118, 40], [122, 36], [150, 36], [158, 40], [170, 40], [174, 42], [196, 42], [204, 38], [222, 38], [230, 42], [250, 42]]);
  // the stream in the hollow
  b.water(70, 46, 81, 47, "stream");
  // a mossy boulder at the foot of the cliff: the cliff alone (6 tiles) is higher than a jump
  b.rect(91, 44, 94, 45, T.SOLID, M.MOSSSTONE);
  // a pocket behind the cliff face, hidden by a false wall
  b.carve(97, 43, 106, 45, BG.EARTH).secret(97, 43, 106, 45, "mossgate_hollow");
  b.gather("page1", 104, { y: 46, quest: "chronicle", hidden: true });
  b.prop("mushrooms", 102, { y: 46, variant: "glow", seed: 12 });
  // the old tree on the hill: ladder and branch walk into the canopy
  b.data.back.push({ kind: "giant", x: 134 * 8, y: 36 * 8, seed: 4, w: 46, h: 36 * 8 + 30 });
  b.ladder(141, 28, 35);
  b.platform(128, 141, 28, M.SOIL).platform(124, 131, 21, M.SOIL).platform(134, 146, 15, M.SOIL);
  b.ladder(130, 21, 27).ladder(135, 15, 20);
  b.feather("f_forest", 140, 13);
  // far branch only a glider can reach: the way to the hidden glade
  b.platform(178, 186, 22, M.SOIL);
  b.door("glade_hollow", 184, "glade", "from_forest", { y: 22, label: "고목의 빈 구멍", needs: "glide_seen" });
  b.data.back.push({ kind: "tree", species: "oak", x: 183 * 8, y: 40 * 8, h: 160, seed: 41, thick: 0.16 });

  // trees in the playfield background: varied species, sizes and gaps, never on a grid
  // trees in the playfield: each one a different build, never on a grid. The opening frame: an ancient tree owns the
  // left, the path runs through the middle, and to the right the ground falls away so the valley opens up.
  const trees = [[7, "ancient", 290], [27, "rooted", 150], [33, "conifer", 160], [62, "slender", 150], [66, "vined", 130],
    [88, "spread", 150], [93, "sunleaf", 120], [108, "conifer", 170], [114, "broken", 110], [160, "spread", 150], [167, "slender", 140],
    [192, "conifer", 160], [200, "vined", 140], [212, "broken", 90], [218, "rooted", 160], [236, "sunleaf", 120], [244, "conifer", 140]];
  for (const [x, type, h] of trees) b.backProp("tree", x, { type, h, seed: x * 31 + 7 });
  for (const [x, w] of [[7, 20], [21, 16], [40, 22], [58, 18], [99, 14], [125, 20], [163, 18], [190, 24], [208, 16], [226, 20], [240, 18]]) b.backProp("bush", x, { w, seed: x * 5 });
  for (const x of [16, 36, 48, 65, 86, 116, 153, 172, 198, 232]) b.prop("fern", x);
  for (const [x, w, h] of [[28, 16, 9], [53, 10, 6], [84, 20, 11], [152, 12, 7], [205, 18, 10], [228, 9, 6]]) b.prop("rock", x, { w, h });
  b.prop("log", 60, { len: 42, sink: 2 }).prop("stump", 110).prop("stump", 214);
  for (const x of [26, 46, 160, 220]) b.prop("mushrooms", x, { variant: x % 2 ? "red" : "brown" });
  for (const x of [9, 19, 31, 43, 90, 123, 145, 168, 195, 210, 238]) b.prop("flowers", x);
  b.prop("sign", 245, { seed: 3 });
  b.prop("building", 226, { type: "hut", seed: 8 });
  b.door("bramhouse", 226, "bramhouse", "from_forest", { label: "브람의 오두막" });
  b.prop("stump", 232).prop("log", 236, { len: 26, seed: 12 });
  b.gather("log", 236, { tool: "axe" }).gather("log", 60, { tool: "axe" });
  b.prop("bench", 150);

  // gatherables (respawn daily; some only at certain times/seasons)
  b.gather("wildflower", 20).gather("herb", 34).gather("mushroom", 47).gather("berry", 58).gather("branch", 63)
    .gather("herb", 89).gather("wildflower", 120).gather("mushroom", 162).gather("branch", 175).gather("berry", 191)
    .gather("dawnbell", 147, { y: 36 }).gather("acorn", 214).gather("dew", 132, { y: 28 });
  b.prop("berrybush", 58);
  // creatures
  b.spawn("butterfly", 22).spawn("butterfly", 120).spawn("rabbit", 40).spawn("rabbit", 200).spawn("bird", 30).spawn("bird", 165)
    .spawn("bird", 226).spawn("mossnail", 112).spawn("deer", 185).spawn("frog", 76).spawn("fish", 75, { y: 47 }).spawn("firefly", 60).spawn("firefly", 150).spawn("firefly", 210);
  b.spawn("thornwasp", 215, { y: 30 });
  b.station("fishing", 82, { spot: "stream", water: [70 * 8, 82 * 8] });
  b.spot("start", 6).spot("wake", 6);
  b.data.opening = [250, 470]; // mid-forest layer x range kept clear so the valley shows on the right of the first view
  b.echo("echo_bench", 150, { text: "echo.forest_bench" });
  b.trigger("prologue_view", 12, 20).trigger("see_village", 236, 244).trigger("see_tree", 118, 124);
  b.landmark("oldtree", 134, "이끼문 고목");
  b.exit("right", "village", 3);
  b.exit("left", null, 0, { blocked: "숲 바깥으로 가는 길은 쓰러진 나무로 막혀 있다. 지금은 앞으로 가자." });
  b.prop("log", 2, { len: 30, seed: 99 });

  return b.build();
}
