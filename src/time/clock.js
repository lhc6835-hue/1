// World clock, seasons and weather. One in-game hour = 36 real seconds (a day is about 14 minutes).
// Everything that changes with time asks this module: sky, light, NPC schedules, fish, gathering, festivals.

import { SKY, AMBIENT, SEASONS, SEASON_NAMES } from "../art/palette.js";
import { mix, rand, clamp, lerp, Rng } from "../core/util.js";

export const SEC_PER_HOUR = 36;
export const DAYS_PER_SEASON = 7;
export const PERIODS = [
  [0, "night", "심야"], [4, "predawn", "새벽"], [5.5, "dawn", "새벽"], [7, "morning", "아침"], [10, "day", "낮"],
  [14, "afternoon", "오후"], [17.5, "dusk", "저녁"], [19.5, "evening", "밤"], [22, "night", "심야"], [24, "night", "심야"],
];
export const WEATHER_NAMES = { clear: "맑음", cloudy: "흐림", rain: "비", storm: "폭우", fog: "안개", snow: "눈", memory: "기억비" };

export function periodOf(hour) {
  let i = 0;
  while (i < PERIODS.length - 1 && PERIODS[i + 1][0] <= hour) i++;
  const a = PERIODS[i], b = PERIODS[Math.min(PERIODS.length - 1, i + 1)];
  const t = b[0] > a[0] ? (hour - a[0]) / (b[0] - a[0]) : 0;
  return { a: a[1], b: b[1], t, name: a[2] };
}
export function timeName(hour) {
  if (hour < 4) return "심야"; if (hour < 7) return "새벽"; if (hour < 10) return "아침"; if (hour < 14) return "낮";
  if (hour < 17.5) return "오후"; if (hour < 20) return "저녁"; if (hour < 23) return "밤"; return "심야";
}

/** deterministic weather for a given day number */
export function weatherFor(day, season) {
  const r = rand(day, 991);
  if (season === "winter") return r < 0.4 ? "snow" : r < 0.55 ? "cloudy" : r < 0.65 ? "fog" : "clear";
  if (day % 9 === 5) return "memory";                                    // a rare shimmering rain
  const rain = { spring: 0.3, summer: 0.25, autumn: 0.32 }[season] ?? 0.25;
  if (r < rain * 0.25) return "storm";
  if (r < rain) return "rain";
  if (r < rain + 0.12) return "fog";
  if (r < rain + 0.3) return "cloudy";
  return "clear";
}

export function seasonOf(day) { return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % 4]; }
export function dayOfSeason(day) { return ((day - 1) % DAYS_PER_SEASON) + 1; }
export function dateLabel(day) { return `${SEASON_NAMES[seasonOf(day)]} ${dayOfSeason(day)}일`; }

/** the environment for this frame (sky, light, weather intensities) */
export function computeEnv(state, t, interior, biome) {
  const hour = state.time / 60;
  const p = periodOf(hour);
  const sky = [0, 1, 2].map((i) => mix(SKY[p.a][i], SKY[p.b][i], p.t));
  let amb = mix(AMBIENT[p.a][0], AMBIENT[p.b][0], p.t);
  let sun = lerp(AMBIENT[p.a][1], AMBIENT[p.b][1], p.t);
  const w = state.weather;
  const wk = state.weatherK ?? 1; // transition strength
  let cloud = { clear: 0.12, cloudy: 0.75, rain: 0.9, storm: 1, fog: 0.5, snow: 0.8, memory: 0.6 }[w] * wk;
  const rain = (w === "rain" ? 0.6 : w === "storm" ? 1 : w === "memory" ? 0.4 : 0) * wk;
  const snow = (w === "snow" ? 0.8 : 0) * wk;
  let fog = (w === "fog" ? 1 : 0) * wk + (hour > 4.5 && hour < 8.5 ? 0.45 * Math.sin(((hour - 4.5) / 4) * Math.PI) : 0) + (biome === "glade" ? 0.3 : 0);
  // overcast dims and cools; slow cloud shadows drift over
  const shadow = 0.5 + 0.5 * Math.sin(t * 0.05) * Math.sin(t * 0.031 + 1);
  const dim = 1 - cloud * 0.35 - (w === "storm" ? 0.15 : 0) - shadow * 0.08 * (1 - cloud);
  amb = mix(amb, "#8a96a8", cloud * 0.35);
  amb = mix("#000000", amb, clamp(dim));
  sun *= 1 - cloud * 0.85;
  if (interior) { amb = mix("#5a4a3e", amb, 0.15); sun = 0; fog = 0; }
  if (biome === "cave") { amb = "#2e2a3e"; sun = 0; }
  const stars = clamp(1 - sun * 4) * (1 - cloud) * (hour > 19 || hour < 6 ? 1 : 0);
  const rayColor = mix("#fff2c8", "#ffb070", clamp(Math.abs(hour - 12) / 6));
  const fogColor = mix(sky[2], "#c8d0d4", 0.5);
  return {
    t, hour, period: p.a, sky, ambient: amb, sun, stars, cloud, rain, snow, fog: clamp(fog), fogColor, rayColor,
    wind: (w === "storm" ? 1.5 : w === "rain" ? 0.8 : 0.35) + 0.25 * Math.sin(t * 0.13),
    water: ["#0c2230", "#123a4e", "#18526a", "#226c84", "#3c8c9e", "#6eb2bc", "#b8e0e0"],
    memory: w === "memory",
    night: hour >= 19.5 || hour < 5,
  };
}
