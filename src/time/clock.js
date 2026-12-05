// World clock, seasons and weather. One in-game hour = 36 real seconds (a day is about 14 minutes).
// Everything that changes with time asks this module: sky, light, NPC schedules, fish, gathering, festivals.

import { SKY, AMBIENT, SEASONS, SEASON_NAMES } from "../art/palette.js";
import { mix, rand, clamp, lerp, Rng, noise1 } from "../core/util.js";

export const SEC_PER_HOUR = 36;
export const DAYS_PER_SEASON = 7;
export const PERIODS = [
  [0, "night", "심야"], [4, "predawn", "새벽"], [5.5, "dawn", "새벽"], [7, "morning", "아침"], [10, "day", "낮"],
  [14, "afternoon", "오후"], [17.5, "dusk", "저녁"], [19.5, "evening", "밤"], [22, "night", "심야"], [24, "night", "심야"],
];
export const WEATHER_NAMES = { clear: "맑음", cloudy: "흐림", drizzle: "이슬비", rain: "비", storm: "폭우", fog: "안개", snow: "눈", memory: "기억비" };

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
  if (r < rain * 0.6) return "rain";
  if (r < rain) return "drizzle";
  if (r < rain + 0.12) return "fog";
  if (r < rain + 0.3) return "cloudy";
  return "clear";
}

export function seasonOf(day) { return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % 4]; }
export function dayOfSeason(day) { return ((day - 1) % DAYS_PER_SEASON) + 1; }
export function dateLabel(day) { return `${SEASON_NAMES[seasonOf(day)]} ${dayOfSeason(day)}일`; }

// what each weather does to the air; blended while one weather turns into the next
const WX = {
  clear:   { cloud: 0.12, rain: 0, snow: 0, fog: 0, wind: 0.35 },
  cloudy:  { cloud: 0.75, rain: 0, snow: 0, fog: 0.05, wind: 0.55 },
  fog:     { cloud: 0.5, rain: 0, snow: 0, fog: 1, wind: 0.12 },
  drizzle: { cloud: 0.7, rain: 0.22, snow: 0, fog: 0.3, wind: 0.25 },
  rain:    { cloud: 0.9, rain: 0.6, snow: 0, fog: 0.15, wind: 0.8 },
  storm:   { cloud: 1, rain: 1, snow: 0, fog: 0.1, wind: 1.5 },
  snow:    { cloud: 0.8, rain: 0, snow: 0.8, fog: 0.15, wind: 0.45 },
  memory:  { cloud: 0.6, rain: 0.4, snow: 0, fog: 0, wind: 0.3 },
};
// colour of the air itself (what distance and mist turn into) through the day
const AIR = {
  night: "#18223e", predawn: "#3e4268", dawn: "#d8a49a", morning: "#c4d2c8", day: "#a8c0bc",
  afternoon: "#c4c4a6", dusk: "#e0907a", evening: "#4a3c64",
};

/**
 * Weather that changes gradually and leaves traces: rain wets the ground and it dries afterwards, snow piles up
 * and melts slowly. One per game (or per preview); its numbers flow into computeEnv through the state object.
 */
export class WeatherState {
  constructor(w = "clear") {
    this.cur = w; this.from = w; this.k = 1;
    this.wet = WX[w]?.rain ? 0.8 : 0; this.cover = w === "snow" ? 0.75 : 0;
    this.windDir = 1;
  }
  set(w) { if (w === this.cur) return; this.from = this.k < 0.5 ? this.from : this.cur; this.cur = w; this.k = 0; }
  update(dt, env) {
    this.k = Math.min(1, this.k + dt / 20);                                  // ~20 s to turn into the next weather
    const wetting = env.rain * 0.05, drying = (0.004 + env.sun * 0.01) * (env.rain > 0.05 ? 0 : 1);
    this.wet = clamp(this.wet + (wetting - drying) * dt);
    const piling = env.snow * 0.02, melting = env.snow > 0.05 ? 0 : 0.002 + env.rain * 0.03 + env.sun * 0.004;
    this.cover = clamp(this.cover + (piling - melting) * dt);
  }
}

/** a gust travelling across the world with the wind: 0 calm .. ~1 strongest. Trees, grass and drifting things
 *  read it at their own x, so a gust visibly rolls through the forest instead of everything moving at once. */
export function gustAt(x, env) {
  const n = noise1(x * 0.0045 - env.t * 0.16 * env.windDir, 77) * 0.75 + noise1(x * 0.013 - env.t * 0.41 * env.windDir, 78) * 0.25;
  const g = clamp((n - 0.42) / 0.5);
  return g * g * Math.min(1.4, env.wind);
}

/** the environment for this frame (sky, light, weather intensities) */
export function computeEnv(state, t, interior, biome) {
  const hour = state.time / 60;
  const p = periodOf(hour);
  const sky = [0, 1, 2].map((i) => mix(SKY[p.a][i], SKY[p.b][i], p.t));
  let amb = mix(AMBIENT[p.a][0], AMBIENT[p.b][0], p.t);
  let sun = lerp(AMBIENT[p.a][1], AMBIENT[p.b][1], p.t);
  const w = state.weather, wf = WX[state.weatherFrom || w] || WX.clear, wc = WX[w] || WX.clear;
  const wk = state.weatherK ?? 1;
  const blend = (k) => lerp(wf[k], wc[k], wk);
  let cloud = blend("cloud");
  const rain = blend("rain"), snow = blend("snow");
  const morningMist = hour > 4.5 && hour < 9 ? 0.5 * Math.sin(((hour - 4.5) / 4.5) * Math.PI) : 0;
  let fog = blend("fog") + morningMist + (biome === "glade" ? 0.3 : 0);
  // overcast dims and cools; slow cloud shadows drift over
  const shadow = 0.5 + 0.5 * Math.sin(t * 0.05) * Math.sin(t * 0.031 + 1);
  const dim = 1 - cloud * 0.35 - clamp(rain - 0.6) * 0.35 - shadow * 0.08 * (1 - cloud);
  amb = mix(amb, "#8a96a8", cloud * 0.35 + rain * 0.3);
  amb = mix("#000000", amb, clamp(dim));
  sun *= 1 - cloud * 0.85;
  if (interior) { amb = mix("#5a4a3e", amb, 0.15); sun = 0; fog = 0; }
  if (biome === "cave") { amb = "#2e2a3e"; sun = 0; }
  const night = hour >= 19.5 || hour < 5;
  const nightK = hour >= 20 || hour < 4.5 ? 1 : hour >= 18.5 ? (hour - 18.5) / 1.5 : hour < 6 ? (6 - hour) / 1.5 : 0;
  const stars = clamp(1 - sun * 4) * (1 - cloud) * (hour > 19 || hour < 6 ? 1 : 0);
  const rayColor = mix("#fff2c8", "#ffa060", clamp((Math.abs(hour - 12.5) - 2) / 4.5));
  const fogColor = mix(sky[2], "#c8d0d4", 0.5);
  let air = mix(AIR[p.a], AIR[p.b], p.t);
  air = mix(air, mix(fogColor, "#9aa4a8", 0.3), clamp(cloud * 0.6 + clamp(fog) * 0.3));
  air = mix(air, "#8a98a4", clamp(rain * 1.4) * 0.55);                      // rain greys the air whatever the hour
  const windDir = state.windDir ?? 1;
  return {
    t, hour, period: p.a, sky, ambient: amb, sun, stars, cloud, rain, snow, fog: clamp(fog), fogColor, rayColor, air,
    wind: blend("wind") + 0.25 * Math.sin(t * 0.13) * Math.min(1, blend("wind") + 0.3), windDir,
    drizzle: w === "drizzle" ? wk : (state.weatherFrom === "drizzle" ? 1 - wk : 0),
    storm: w === "storm" ? wk : 0,
    wet: interior ? 0 : state.wet ?? (rain > 0 ? 0.8 : 0), cover: interior ? 0 : state.cover ?? (snow > 0 ? 0.75 : 0),
    moon: clamp(nightK) * (1 - cloud * 0.8),
    water: ["#0c2230", "#123a4e", "#18526a", "#226c84", "#3c8c9e", "#6eb2bc", "#b8e0e0"],
    memory: w === "memory",
    night, nightK: clamp(nightK),
  };
}
