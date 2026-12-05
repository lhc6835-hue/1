// pixelfx core (vendored subset, MIT — see ../LICENSE). Only the parts ELENDIR's own effects use:
// two-buffer frames, the painter, seeded math/noise, palette ramps and the particle toolkit.
// The stock character rig (act/rig/actor) and the 244 stock effects are deliberately NOT included.
export * from "./math.js";
export * from "./color.js";
export * from "./particles.js";
export * from "./shapes.js";
export { Particles, Bits, Lights, Blazes, P, PF, B, GRAVITY, FIRE_RAMP, SMOKE_RAMP, sparkle, flare, band, crystal } from "./sim.js";
export { Painter } from "./painter.js";
export { FONTS, textWidth } from "./font.js";
export { createFrame, clearFrame, createFx, composite, painterFor, resolveOptions } from "./fx.js";
