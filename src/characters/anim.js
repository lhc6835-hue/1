// Animation: turns a character's state (what it's doing, for how long, how far it walked) into a rig pose,
// and caches rendered poses as small canvases.

import { drawCharacter, CELL_W, CELL_H, FEET_X, FEET_Y } from "./rig.js";
import { ArtBuffer } from "../engine/art.js";
import { rand } from "../core/util.js";

const WALK = [
  { F: [2, 0], B: [-2, 0], bob: 0 }, { F: [1, 0], B: [-2, -1], bob: 1 }, { F: [0, 0], B: [0, -1], bob: 0 }, { F: [-1, 0], B: [1, -1], bob: 0 },
  { F: [-2, 0], B: [2, 0], bob: 0 }, { F: [-2, -1], B: [1, 0], bob: 1 }, { F: [0, -1], B: [0, 0], bob: 0 }, { F: [1, -1], B: [-1, 0], bob: 0 },
];
const RUN = [
  { F: [3, 0], B: [-3, -1], bob: 0 }, { F: [1, 0], B: [-2, -2], bob: 1 }, { F: [-1, -1], B: [1, -2], bob: 0 },
  { F: [-3, -1], B: [3, 0], bob: 0 }, { F: [-2, -2], B: [1, 0], bob: 1 }, { F: [1, -2], B: [-1, -1], bob: 0 },
];
// personality styles change weight, posture and arm carriage
export const STYLES = {
  normal: {},
  elder: { lean: 1, cadence: 0.75, armsBack: true, stride: 0.7 },
  bouncy: { cadence: 1.25, bounce: 1, armSwing: 1.5 },
  heavy: { cadence: 0.85, stride: 1.1, lean: 0, armSwing: 0.6, plod: true },
  prim: { armSwing: 0.5, stride: 0.8 },
  floaty: { float: true, cadence: 0.9 },
  shy: { lean: 0, armSwing: 0.4, stride: 0.75, headDown: true },
};

/**
 * s: { anim, t (seconds in anim), dist (px walked), seed, style, item, wing, facing change etc. }
 * returns a pose object for the rig
 */
export function poseFor(s) {
  const st = STYLES[s.style] || STYLES.normal;
  const t = s.t || 0, seed = s.seed || 0;
  const P = { hF: [1, 4], hB: [-1, 4], fF: [0, 0], fB: [0, 0] };
  const breathe = () => { const ph = ((t + seed * 0.37) % 2.8) / 2.8; P.bob = ph > 0.55 && ph < 0.92 ? 1 : 0; };
  const blink = () => { const k = (t + seed * 1.7) % (3.2 + rand(seed, 9) * 1.6); if (k < 0.13) P.blink = 1; };
  const armsBack = () => { if (st.armsBack) { P.hF = [-2, 3]; P.hB = [-3, 3]; } };
  switch (s.anim) {
    case "idle": {
      breathe(); blink();
      P.hair = Math.sin(t * 1.3 + seed) > 0.7 ? 1 : 0;
      P.tail = Math.sin(t * 2 + seed) > 0.3 ? 1 : 0;
      armsBack();
      if (st.lean) P.lean = st.lean;
      if (st.headDown) P.look = 0, P.headDy = 0;
      // occasional small acts, chosen per 9-second window
      const win = Math.floor((t + seed * 3) / 9), wt = (t + seed * 3) % 9, kind = Math.floor(rand(win, seed, 5) * 6);
      if (s.calm !== true && wt > 6.2 && wt < 8.2) {
        if (kind === 0) P.look = -1;                                          // glance back over the shoulder
        else if (kind === 1 && wt < 7.2) { P.hF = [1, -5]; P.hB = [-1, -5]; P.bob = -1; P.blink = 1; } // stretch
        else if (kind === 2) { P.hB = [-2, 1]; P.hF = [0, 2]; }               // tug the bag strap
        else if (kind === 3) { const k = Math.floor(wt * 6) % 2; P.fF = [1, k ? -1 : 0]; } // tap a foot
        else if (kind === 4) P.look = 1;                                      // look up at the canopy
      }
      break;
    }
    case "walk": case "run": {
      const run = s.anim === "run";
      const cyc = run ? RUN : WALK, per = (run ? 26 : 18) / (st.stride || 1);
      const ph = ((s.dist || 0) / per) * (st.cadence || 1);
      const fr = cyc[Math.floor(ph * cyc.length) % cyc.length];
      const k = st.stride || 1;
      P.fF = [Math.round(fr.F[0] * k), fr.F[1]]; P.fB = [Math.round(fr.B[0] * k), fr.B[1]];
      P.bob = fr.bob + (st.bounce && fr.bob === 0 ? -1 : 0);
      const sw = st.armSwing ?? 1;
      if (run) { P.lean = 1; P.hF = [1 - Math.round(fr.F[0] * 0.5 * sw), 2]; P.hB = [-1 - Math.round(fr.B[0] * 0.5 * sw), 2]; P.cape = 2 + fr.bob; P.hair = 2; }
      else { P.hF = [Math.round(-fr.F[0] * 0.6 * sw), 4]; P.hB = [Math.round(-fr.B[0] * 0.6 * sw), 4]; P.cape = 1; P.hair = 1; }
      armsBack();
      if (st.lean) P.lean = (P.lean || 0) + st.lean;
      P.tail = fr.bob;
      blink();
      break;
    }
    case "prejump": P.crouch = 1; P.hF = [2, 3]; P.hB = [-2, 3]; break;
    case "rise": P.fF = [1, -2]; P.fB = [-1, -1]; P.hF = [2, -2]; P.hB = [-2, 1]; P.cape = 2; P.hair = 1; break;
    case "apex": P.fF = [1, -1]; P.fB = [-1, -2]; P.hF = [3, 0]; P.hB = [-3, 0]; P.cape = 2; break;
    case "fall": P.fF = [1, 0]; P.fB = [-1, -1]; P.hF = [2, -3]; P.hB = [-2, -3]; P.cape = 3; P.hair = 2; break;
    case "glide": P.fF = [0, -1]; P.fB = [-2, -1]; P.hF = [3, -4]; P.hB = [-2, -4]; P.cape = 4; P.hair = 2; P.lean = 1; break;
    case "land": P.crouch = t < 0.06 ? 2 : 1; P.hF = [2, 2]; P.hB = [-2, 2]; P.fF = [1, 0]; P.fB = [-1, 0]; break;
    case "turn": P.view = "f"; blink(); break;
    case "front": P.view = "f"; breathe(); blink(); if (s.mouth) P.mouth = Math.floor(t * 7) % 2; break;
    case "climb": {
      P.view = "b";
      const ph = Math.floor((s.dist || 0) / 4) % 2;
      P.hF = ph ? [1, -4] : [1, -1]; P.hB = ph ? [-2, -1] : [-2, -4];
      P.fF = ph ? [0, -1] : [0, 0]; P.fB = ph ? [0, 0] : [0, -1];
      break;
    }
    case "swim": {
      const ph = Math.floor(t * 4) % 4;
      P.hF = [[3, 1], [3, 0], [2, -1], [2, 1]][ph]; P.hB = [[-1, 1], [-2, 0], [-1, 2], [0, 2]][ph];
      P.fF = [ph < 2 ? 1 : -1, -1]; P.fB = [ph < 2 ? -2 : 0, -1]; P.hair = 1; P.lean = 1;
      break;
    }
    case "sit": breathe(); blink(); P.crouch = 3; P.fF = [3, -1]; P.fB = [2, -1]; P.hF = [2, 3]; P.hB = [1, 3]; P.cape = 0; break;
    case "sleep": P.sleep = 1; P.bob = Math.floor(t / 1.6) % 2; P.hF = [1, 3]; P.hB = [0, 3]; break;
    case "interact": P.lean = 1; P.hF = [4, t < 0.15 ? 2 : 1]; blink(); break;
    case "talk": breathe(); blink(); P.mouth = Math.floor(t * 7) % 3 !== 0 ? 1 : 0; if (Math.floor(t / 1.4) % 3 === 1) P.hF = [3, 2]; armsBack(); break;
    case "wave": breathe(); P.hF = Math.floor(t * 5) % 2 ? [2, -5] : [3, -4]; P.mouth = 1; break;
    case "pickup": P.crouch = t < 0.25 ? 2 + (t > 0.08 ? 1 : 0) : 1; P.lean = 2; P.hF = [3, 6 - (t > 0.25 ? 3 : 0)]; P.hB = [1, 5]; break;
    case "gather": {
      const ph = Math.floor(t * 5) % 3;
      P.crouch = 2; P.lean = 1; P.hF = [[3, 6], [3, 4], [2, 3]][ph]; P.hB = [[2, 6], [2, 4], [1, 3]][ph]; P.bob = ph === 2 ? -1 : 0;
      break;
    }
    case "shake": { const ph = Math.floor(t * 10) % 2; P.hF = [4, ph ? 0 : 1]; P.hB = [3, ph ? 1 : 0]; P.lean = ph; break; }
    case "chop": case "mine": {
      const per = 0.55, ph = (t % per) / per;
      P.item = s.anim === "chop" ? "axe" : "pickaxe";
      if (ph < 0.45) { P.hF = [-1, -4]; P.itemA = -2.3; P.lean = -1; P.hB = [-1, -3]; }
      else if (ph < 0.6) { P.hF = [3, -1]; P.itemA = -0.6; P.lean = 1; }
      else { P.hF = [4, 2]; P.itemA = 0.7; P.lean = 2; P.crouch = 1; P.hB = [3, 3]; }
      break;
    }
    case "cast": {
      P.item = "rod";
      if (t < 0.35) { P.hF = [0, -3]; P.itemA = -2.5; P.lean = -1; }
      else if (t < 0.5) { P.hF = [3, -1]; P.itemA = -1.1; P.lean = 1; }
      else { P.hF = [3, 1]; P.itemA = -0.45; P.lean = 1; }
      break;
    }
    case "fishwait": breathe(); blink(); P.item = "rod"; P.hF = [2, 2]; P.hB = [1, 3]; P.itemA = -0.55 + (Math.sin(t * 2) > 0.8 ? 0.05 : 0); break;
    case "bite": P.item = "rod"; P.hF = [2, 2]; P.itemA = -0.35 + (Math.floor(t * 14) % 2) * 0.12; P.lean = 1; break;
    case "reel": { const ph = Math.floor(t * 8) % 2; P.item = "rod"; P.hF = [2, 1]; P.hB = ph ? [1, 2] : [2, 3]; P.itemA = -0.9 - ph * 0.12; P.lean = -1; P.crouch = 1; break; }
    case "cook": { const ph = Math.floor(t * 6) % 4; P.item = "ladle"; P.itemA = 1.35; P.hF = [[3, 3], [4, 2], [3, 1], [2, 2]][ph]; P.lean = 1; blink(); break; }
    case "craft": case "hammer": {
      const per = 0.6, ph = (t % per) / per;
      P.item = "hammer";
      if (ph < 0.5) { P.hF = [1, -3]; P.itemA = -1.9; } else { P.hF = [4, 3]; P.itemA = 0.9; P.lean = 1; }
      P.hB = [3, 4];
      break;
    }
    case "attack1": case "attack2": case "attack3": {
      const n = +s.anim.slice(-1), w = s.windup ?? 0.09;
      P.item = "sword";
      if (n === 1) {
        if (t < w) { P.lean = -1; P.hF = [-1, -3]; P.itemA = -2.2; P.crouch = 1; }
        else if (t < w + 0.1) { P.lean = 2; P.hF = [4, 1]; P.itemA = 0.25; P.fF = [3, 0]; P.fB = [-2, 0]; P.cape = 2; }
        else { P.lean = 1; P.hF = [3, 3]; P.itemA = 0.9; P.fF = [2, 0]; P.fB = [-2, 0]; }
      } else if (n === 2) {
        if (t < w) { P.hF = [3, 4]; P.itemA = 1.3; P.crouch = 1; P.lean = 1; }
        else if (t < w + 0.1) { P.hF = [3, -3]; P.itemA = -1.35; P.lean = 1; P.fF = [2, 0]; P.fB = [-2, 0]; }
        else { P.hF = [1, -3]; P.itemA = -2; P.lean = 0; }
      } else {
        if (t < w + 0.05) { P.crouch = 1; P.hF = [-2, 1]; P.itemA = 0; P.lean = -1; }
        else if (t < w + 0.17) { P.lean = 2; P.hF = [5, 0]; P.itemA = 0; P.fF = [4, 0]; P.fB = [-3, 0]; P.cape = 3; }
        else { P.lean = 1; P.hF = [3, 2]; P.itemA = 0.5; P.fF = [2, 0]; P.fB = [-2, 0]; }
      }
      break;
    }
    case "guard": P.item = "sword"; P.hF = [3, 0]; P.itemA = -1.4; P.crouch = 1; P.lean = -0; P.hB = [2, 1]; break;
    case "skill": P.hF = [4, -1 - (t > 0.2 ? 1 : 0)]; P.hB = [3, 0]; P.lean = t > 0.2 ? 1 : -1; P.item = t < 0.6 ? "lantern" : null; break;
    case "roll": P.crouch = 3; P.lean = 2; P.hF = [2, 3]; P.hB = [1, 3]; P.fF = [1, -1]; P.fB = [0, -1]; P.spin = Math.floor((t / 0.32) * 4) % 4; break;
    case "hurt": P.lean = -2; P.hF = [-1, -2]; P.hB = [-2, -1]; P.blink = 1; P.mouth = 1; P.flash = t < 0.08 ? 1 : 0; break;
    case "celebrate": P.hF = [1, -6]; P.hB = [-1, -6]; P.mouth = 1; P.bob = Math.floor(t * 6) % 2 ? -1 : 0; P.view = t < 0.6 ? "f" : "s"; break;
    case "sweep": { const ph = Math.floor(t * 3) % 2; P.item = "broom"; P.itemA = ph ? 2.2 : 1.9; P.hF = [ph ? 3 : 1, 3]; P.hB = [1, 2]; P.lean = 1; blink(); break; }
    case "water": P.item = "can"; P.hF = [3, 2]; P.lean = 1; blink(); breathe(); break;
    case "read": P.item = "book"; P.hF = [3, 2]; P.hB = [2, 3]; breathe(); P.blink = Math.floor(t / 2.5) % 4 === 0 ? 1 : 0; break;
    case "dance": { const ph = Math.floor(t * 3) % 4; P.view = ph === 2 ? "f" : "s"; P.hF = [[2, -4], [3, 2], [1, -5], [2, 0]][ph]; P.hB = [[-2, 2], [-2, -4], [-1, -5], [-3, 0]][ph]; P.bob = ph % 2 ? -1 : 0; P.fF = [ph === 1 ? 1 : 0, ph === 1 ? -1 : 0]; P.mouth = 1; break; }
    case "eat": P.item = "cup"; P.hF = Math.floor(t / 1.2) % 2 ? [3, -1] : [2, 2]; breathe(); break;
    case "pray": P.hF = [3, 0]; P.hB = [3, 0]; P.blink = 1; P.crouch = 1; P.lean = 1; break;
    case "think": P.hF = [3, -1]; P.hB = [-1, 3]; P.look = 1; breathe(); break;
    default: breathe(); blink();
  }
  if (st.float) { P.wing = Math.floor((t * 8) % 2) / 2 + 0.25; }
  if (s.wing !== undefined) P.wing = s.wing;
  if (s.item && !P.item) P.item = s.item;
  if (s.itemA !== undefined && P.itemA === undefined) P.itemA = s.itemA;
  if (s.flash) P.flash = 1;
  return P;
}

// ---- cache: rendered poses
const cache = new Map();
let cacheHits = 0;
function poseKey(P) {
  return [P.view || "s", P.crouch | 0, P.bob | 0, P.lean | 0, P.fF, P.fB, P.hF, P.hB, P.look | 0, P.blink | 0, P.mouth | 0, P.hair | 0, P.cape | 0, P.item || "", P.itemA !== undefined ? Math.round(P.itemA * 8) : "", P.wing ?? "", P.tail | 0, P.sleep | 0, P.flash | 0, P.headDy | 0].join(",");
}
export function spriteFor(L, P) {
  if (P.itemA !== undefined) P.itemA = Math.round(P.itemA * 8) / 8;
  const key = L.key + "|" + poseKey(P);
  let c = cache.get(key);
  if (c) { cacheHits++; return c; }
  if (cache.size > 3000) cache.clear();
  c = drawCharacter(L, P, new ArtBuffer(CELL_W, CELL_H)).toCanvas();
  cache.set(key, c);
  return c;
}
export function clearSpriteCache() { cache.clear(); }

/** draw a character at world feet position (screen coords already applied) */
export function blitCharacter(ctx, L, P, sx, sy, facing, opts = {}) {
  const c = spriteFor(L, P);
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(Math.round(sx), Math.round(sy));
  if (P.spin) { ctx.translate(0, -5); ctx.rotate((P.spin * Math.PI / 2) * (facing < 0 ? -1 : 1)); ctx.translate(0, 5); }
  if (opts.lying) { ctx.rotate(-Math.PI / 2 * (facing < 0 ? -1 : 1)); ctx.translate(-2, 6); }
  if (facing < 0) ctx.scale(-1, 1);
  ctx.drawImage(c, -FEET_X, -FEET_Y);
  ctx.restore();
}
export { FEET_X, FEET_Y, CELL_W, CELL_H };
