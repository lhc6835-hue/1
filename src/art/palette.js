import { mix } from "../core/util.js";
// Palettes. Every ramp goes dark -> light and leans cool in shadow, warm in light (hue-shifted, not just darker).
// Seasons swap foliage/ground ramps; regions swap the whole set.

export const SEASONS = ["spring", "summer", "autumn", "winter"];
export const SEASON_NAMES = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };

// Muted, grounded foliage: greens lean grey-teal in shadow and warm ochre in light (cinematic, not candy).
const LEAF = {
  spring: [["#16241f", "#203629", "#2e4a32", "#44663c", "#64844a", "#93a866"], ["#1a2620", "#2a3c2c", "#3e5636", "#5c7442", "#829654", "#b2ba7a"]],
  summer: [["#101c19", "#182a23", "#22392b", "#2f4e33", "#46683c", "#6c8a4e"], ["#121e1a", "#1c2e25", "#284230", "#3a5a38", "#587a44", "#869c5e"]],
  autumn: [["#26161a", "#43221e", "#66321f", "#8c4a26", "#b06a32", "#d0964a"], ["#262018", "#43341f", "#664c26", "#8a682e", "#ac8a3c", "#ccb066"]],
  winter: [["#141c22", "#1e2a30", "#2c3a3e", "#40524e", "#5c6e66", "#848f88"], ["#141c22", "#1e2a30", "#2c3a3e", "#40524e", "#5c6e66", "#848f88"]],
};
const GRASS = {
  spring: ["#1e3326", "#2c4a2e", "#426638", "#5e8444", "#88a45a"],
  summer: ["#16281e", "#223c26", "#33552e", "#4a7036", "#6e8e48"],
  autumn: ["#33301c", "#4a4420", "#665c28", "#867836", "#a89652"],
  winter: ["#6e7a86", "#8e9aa6", "#b0bcc6", "#d2dae2", "#eef2f6"],
};
const FLOWERS = {
  spring: ["#c88aa0", "#d8c48a", "#e2ddd0", "#9a8ac0", "#c8a8b8"],
  summer: ["#d6c060", "#e2ddd0", "#c0603e", "#7890c0", "#c48098"],
  autumn: ["#c88a3a", "#a8483a", "#d6bc86", "#8a5aa0"],
  winter: ["#d8e4ee", "#b0c4d6"],
};

export const BASE = {
  dirt: ["#141014", "#20181a", "#2e221f", "#413026", "#58432f", "#73593c"],
  rock: ["#16161e", "#23232e", "#34343f", "#494a55", "#62646c", "#848690"],
  cave: ["#0e0d14", "#17151f", "#211e2c", "#2d2939", "#3c3748", "#524b5e"],
  bark: ["#1a1214", "#2a1c1a", "#3e2a22", "#56392a", "#704c34", "#8c6444"],
  birch: ["#3a3a3e", "#8a8a86", "#c4c2b8", "#e2e0d6", "#f4f2ea"],
  moss: ["#18281c", "#243c24", "#36552c", "#4e7034", "#6e8c42"],
  wood: ["#2a1a12", "#4a2e1c", "#6a4428", "#8c5e36", "#b07c4a", "#d4a46a"],
  stone: ["#2a2a32", "#3e3e48", "#565662", "#70707c", "#8e8e98", "#b2b2ba"],
  ruin: ["#1e2228", "#2e3438", "#44504e", "#5e6c66", "#7e8c84", "#a4b0a2"],
  water: ["#0e2a3a", "#164258", "#1e5a74", "#2a7690", "#4a98aa", "#7cc0c8", "#c4ecec"],
  crystal: ["#1a2a4a", "#2a4a7a", "#3a72aa", "#5aa4d8", "#9ad8f4", "#e8fcff"],
  glow: ["#3a2a0a", "#7a5a1a", "#c8962a", "#f6c84a", "#fff0a0"],
  roof: ["#3a1c1c", "#5a2a24", "#7e3c2c", "#a2523a", "#c4704a"],
  plaster: ["#5a4c40", "#8a7a66", "#b4a48a", "#d4c6aa", "#eee2c6"],
};

export function seasonPal(season) {
  return {
    leaf: LEAF[season][0], leaf2: LEAF[season][1], grass: GRASS[season], flowers: FLOWERS[season],
    snow: season === "winter",
    ...BASE,
  };
}

// sky colors per time key (top, mid, horizon) — interpolated by the clock
export const SKY = {
  night: ["#060816", "#0e1430", "#1c2448"],
  predawn: ["#121a3a", "#3a3a66", "#8a5a6a"],
  dawn: ["#3a5a96", "#a08ab4", "#f4b48a"],
  morning: ["#6a92b0", "#a8c4cc", "#e6ecd8"],
  day: ["#5c8cb4", "#9cc2d2", "#e2ead8"],
  afternoon: ["#5e88ac", "#a4bccc", "#ece0c4"],
  dusk: ["#2c3a78", "#a0607a", "#f49a5a"],
  evening: ["#141a44", "#4a3a6a", "#b45a5a"],
};
// ambient light multiplier (what the world is tinted by) and sun strength
export const AMBIENT = {
  night: ["#4a5c8c", 0], predawn: ["#5a5a8a", 0.05], dawn: ["#d8a8a0", 0.5], morning: ["#f4ecdc", 0.9], day: ["#ffffff", 1],
  afternoon: ["#fff0d8", 0.95], dusk: ["#eab494", 0.55], evening: ["#7c6c9e", 0.12],
};

// each region bends the season's foliage toward its own light: the village warm and golden, the ravine cool and
// blue-green, the glade silvery teal, the ruins dry and dusty. Applied on top of the season.
const BIOME_TINT = { village: ["#a8a050", 0.14], ravine: ["#2e6a78", 0.16], glade: ["#7ab8a8", 0.16], ruins: ["#8a7a52", 0.24] };
export function biomePal(pal, biome) {
  const t = BIOME_TINT[biome];
  if (!t) return pal;
  const tint = (ramp) => ramp.map((c) => { const m = mix(c, t[0], t[1]); return "#" + [m & 255, (m >>> 8) & 255, (m >>> 16) & 255].map((v) => v.toString(16).padStart(2, "0")).join(""); });
  return { ...pal, leaf: tint(pal.leaf), leaf2: tint(pal.leaf2), grass: tint(pal.grass), moss: tint(pal.moss) };
}
