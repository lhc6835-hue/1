// Map registry: id -> builder function. Maps are built on demand and cached by the world.
import { forestEdge } from "./forest.js";
import { village } from "./village.js";
import { ravine } from "./ravine.js";
import { cave } from "./cave.js";
import { ruins } from "./ruins.js";
import { glade } from "./glade.js";
import { inn, shop, smithy, herb, archive, home, treehouse, bramhouse } from "./interiors.js";

export const MAPS = {
  forest_edge: forestEdge, village, ravine, cave, ruins, glade,
  inn, shop, smithy, herb, archive, home, treehouse, bramhouse,
};
// the illustrated world map: where each outdoor area sits (0..1) and what connects to what
export const WORLD = {
  forest_edge: { x: 0.12, y: 0.62, name: "이끼문 숲길" },
  village: { x: 0.34, y: 0.5, name: "솔빛 마을" },
  ravine: { x: 0.55, y: 0.6, name: "속삭임 계곡" },
  cave: { x: 0.58, y: 0.8, name: "반딧불 동굴" },
  ruins: { x: 0.78, y: 0.46, name: "약속의 유적" },
  glade: { x: 0.56, y: 0.26, name: "기억의 빈터" },
};
export const INTERIOR_OF = { inn: "village", shop: "village", smithy: "village", herb: "village", archive: "village", home: "village", treehouse: "village", bramhouse: "forest_edge" };
