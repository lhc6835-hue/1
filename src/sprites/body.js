// Paints one frame of a character: design (what they are) + pose (where the joints are) + chains (cloth/hair state).
// Draw order follows depth: far-side cloth -> far arm/leg -> back gear -> torso -> near leg -> head/hair ->
// scarf -> straps -> near arm and held item. Far limbs are painted a step darker so depth reads at 34px.

import { Canvas, RAMP, ik, fk, rot, lerp2 } from "./rig.js";
import { HEADS, HAIRS } from "./parts.js";
import { paintItem } from "./items.js";
import { hex, mix, shade, clamp } from "../core/util.js";

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];

/** joints of the skeleton for a pose (model space, origin at the ground under the hips) */
export function skeleton(D, P) {
  const b = D.body;
  const hip = P.hip;
  const up = [Math.sin(P.lean), -Math.cos(P.lean)], fwd = [Math.cos(P.lean), Math.sin(P.lean)];
  const T = b.torso + (P.breath || 0) * 0.75;
  const neck = add(hip, mul(up, T));
  const sh = add(add(hip, mul(up, T - b.shDrop)), mul(fwd, b.shX));
  const tw = P.twist || 0;
  const shN = add(sh, mul(fwd, tw * 0.9)), shF = add(add(sh, mul(fwd, -tw * 0.9)), [0, -0.4]);
  const hipN = add(hip, mul(fwd, 0.4 + tw * -0.3)), hipF = add(hip, mul(fwd, -0.4 + tw * 0.3));
  // legs: IK toward ankles, which sit above the sole targets
  const ankleN = [P.footN[0], P.footN[1] - b.ankle], ankleF = [P.footF[0], P.footF[1] - b.ankle];
  const [kneeN, aN] = ik(hipN, ankleN, b.thigh, b.shin, 1);
  const [kneeF, aF] = ik(hipF, ankleF, b.thigh, b.shin, 1);
  // poses store the elbow as a bend (negative = forearm folds forward, the way an elbow can bend)
  const [elN, haN] = fk(shN, P.armN[0] + P.lean * 0.6, b.upper, -P.armN[1], b.fore);
  const [elF, haF] = fk(shF, P.armF[0] + P.lean * 0.6, b.upper, -P.armF[1], b.fore);
  const headTilt = (P.head?.tilt || 0) + P.lean * 0.45;
  const headBase = add(add(neck, mul(up, b.neck)), [P.head?.dx || 0, P.head?.dy || 0]);
  return { hip, up, fwd, neck, sh, shN, shF, hipN, hipF, kneeN, kneeF, ankleN: aN, ankleF: aF, elN, elF, handN: haN, handF: haF, headBase, headTilt };
}

export function paint(D, P, facing, chains = {}) {
  const C = new Canvas(facing), S = skeleton(D, P), b = D.body, o = D.outfit;
  const SK = RAMP(D.skin), JA = RAMP(o.top), SH = RAMP(o.shirt || o.top), PA = RAMP(o.pants), BO = RAMP(o.boots);
  // which body side faces the camera: facing right shows the character's left side
  const leftVisible = facing > 0;
  const side = (s) => (s === "L") === leftVisible;   // is a left/right-mounted item on the near side?

  // ---------- 1. behind everything: cloth and hair chains that hang behind the body
  for (const ch of D.chains || []) if (ch.layer === "back" && chains[ch.id]) drawChain(C, ch, chains[ch.id], D);
  if (D.wings) paintWings(C, D, S, P, "far");
  if (D.tail) drawChain(C, D.tail, chains.tail, D);
  // ---------- 2. far arm and far leg, a step darker
  paintArm(C, D, S.shF, S.elF, S.handF, -0.42, P, "F");
  paintLeg(C, D, S.hipF, S.kneeF, S.ankleF, P.footF, -0.38, P, "F");
  // ---------- 3. gear on the back
  for (const g of D.gear || []) if (g.at === "back") paintGear(C, g, S, D, P);
  // a blade cocked behind the body (attack wind-ups) sits behind the torso and head
  const item0 = P.itemNone ? null : P.item || D.carry;
  if (item0 && P.itemBehind === "body") paintItem(C, item0, S.handN, P.itemA ?? 0.3, P);
  // ---------- 4. torso and garments
  paintTorso(C, D, S, P);
  for (const ch of D.chains || []) if (ch.layer === "mid" && chains[ch.id]) drawChain(C, ch, chains[ch.id], D);
  // ---------- 5. near leg
  paintLeg(C, D, S.hipN, S.kneeN, S.ankleN, P.footN, 0, P, "N");
  if (o.skirt) paintSkirt(C, D, S, P, chains);
  // ---------- 6. head and hair
  C.limb(S.neck, S.headBase, b.neckR, b.neckR, SK, { bias: -0.25 });
  paintHead(C, D, S, P, chains);
  // ---------- 7. scarf / collar, straps, pouches
  for (const g of D.gear || []) if (g.at !== "back" && g.at !== "hand") paintGear(C, g, S, D, P, side);
  for (const ch of D.chains || []) if (ch.layer === "front" && chains[ch.id]) drawChain(C, ch, chains[ch.id], D);
  if (D.wings) paintWings(C, D, S, P, "near");
  // ---------- 8. near arm and what it holds
  const item = P.itemNone ? null : P.item || D.carry;
  if (item && P.smear && P.prev) paintSmear(C, D, S, P, item);
  if (item && P.itemHand !== "F" && P.itemBehind === true) paintItem(C, item, S.handN, P.itemA ?? 0.3, P);
  paintArm(C, D, S.shN, S.elN, S.handN, 0, P, "N");
  if (item && P.itemHand !== "F" && !P.itemBehind) paintItem(C, item, S.handN, P.itemA ?? 0.3, P);
  if (item && P.itemHand === "F") paintItem(C, item, S.handF, P.itemA ?? 0.3, P);
  C.finish({ soft: D.soft });
  if (P.flash) for (let i = 0; i < C.d.length; i++) if (C.d[i] >>> 24) C.d[i] = mix(C.d[i], "#fff4f0", 0.75);
  return C;
}

// a smear: the swept area between where the blade was on the previous frame and where it is now. Arc smears sweep
// around the shoulder (bright at the leading edge, thinning toward the trailing edge); line smears (thrusts) are
// streaks along the blade's travel. Only drawn on strike frames, never on anticipation or recovery.
function paintSmear(C, D, S, P, item) {
  const L = item === "ironsword" ? 13 : 11;
  const dirA = (a) => [Math.sin(a), -Math.cos(a)];
  const S0 = skeleton(D, P.prev);
  const tipOf = (Sx, a) => { const v = dirA(a); return [Sx.handN[0] + v[0] * L, Sx.handN[1] + v[1] * L]; };
  const baseOf = (Sx, a) => { const v = dirA(a); return [Sx.handN[0] + v[0] * 3, Sx.handN[1] + v[1] * 3]; };
  const t0 = tipOf(S0, P.prev.itemA ?? 0), t1 = tipOf(S, P.itemA ?? 0), b1 = baseOf(S, P.itemA ?? 0);
  const LEAD = hex("#eef2f6"), MID = hex("#b8c6d4"), TAIL = hex("#7e90a6");
  if (P.smear === "line") {
    // streak lines behind the blade, length = how far the tip travelled
    // two thin speed lines trailing the tip, one above the blade, one below; never over the body
    const n = Math.ceil(Math.hypot(t1[0] - t0[0], t1[1] - t0[1]));
    for (const [off, from] of [[-1.6, 0.3], [1.6, 0.6]]) for (let i = 0; i <= n; i++) {
      const k = i / Math.max(1, n); if (k < from) continue;
      const x = t0[0] + (t1[0] - t0[0]) * k, y = t0[1] + (t1[1] - t0[1]) * k + off, px = C.sx(x), py = C.sy(y);
      if (!C.get(px, py)) C.put(px, py, k > 0.75 ? MID : TAIL);
    }
    return;
  }
  const o = S.shN;
  const ang = (p) => Math.atan2(p[1] - o[1], p[0] - o[0]);
  let a0 = ang(t0), a1 = ang(t1);
  // sweep the short way round, in the direction the blade actually travelled
  let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  // motion blur covers only the last part of the travel, not the whole path from the wind-up
  const MAXD = 1.5; if (Math.abs(d) > MAXD) { a0 = a1 - Math.sign(d) * MAXD; d = Math.sign(d) * MAXD; }
  const rOut = Math.hypot(t1[0] - o[0], t1[1] - o[1]) + 0.5, rIn = Math.max(2, Math.hypot(b1[0] - o[0], b1[1] - o[1]) - 0.5);
  for (let py = 0; py < C.h; py++) for (let px = 0; px < C.w; px++) {
    const mx = (px - 32) * C.f, my = py - 58;
    const r = Math.hypot(mx - o[0], my - o[1]);
    if (r < rIn || r > rOut) continue;
    let e = Math.atan2(my - o[1], mx - o[0]) - a0; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
    const k = d === 0 ? -1 : e / d;                 // 0 at the old blade, 1 at the new one
    if (k < 0 || k > 1) continue;
    const radial = (r - rIn) / (rOut - rIn);        // the smear is thick at the tip, thin toward the hilt
    if (radial < 0.35 || radial < 1 - k * 1.25) continue;
    if (C.get(px, py)) continue;
    C.d[py * C.w + px] = (k > 0.78 && radial > 0.55 ? LEAD : k > 0.4 ? MID : TAIL);
  }
}

function paintLeg(C, D, hip, knee, ankle, foot, bias, P, which) {
  const b = D.body, o = D.outfit;
  const PA = RAMP(o.pants), BO = RAMP(o.boots), SK = RAMP(D.skin);
  const legKind = D.legs || "human";
  if (legKind === "digi") {
    // digitigrade (liska): thigh, long shin, then a raised metatarsal to a paw
    const mid = lerp2(knee, ankle, 0.62);
    const hock = [mid[0] - 1.6, mid[1] + 0.2];
    C.limb(hip, knee, b.r.thigh[0], b.r.thigh[1], PA, { bias });
    C.limb(knee, hock, b.r.shin[0], b.r.shin[1], PA, { bias });
    C.limb(hock, ankle, 1.0, 0.9, RAMP(D.fur || D.skin), { bias: bias - 0.1 });
    paintFoot(C, ankle, foot, RAMP(D.fur || D.skin), bias, "paw");
    return;
  }
  if (legKind === "bird") {
    C.limb(hip, knee, b.r.thigh[0], b.r.thigh[1], PA, { bias });
    C.limb(knee, ankle, 0.7, 0.6, RAMP(D.beak || "#c8a050"), { bias });
    paintFoot(C, ankle, foot, RAMP(D.beak || "#c8a050"), bias, "talon");
    return;
  }
  const bootTop = o.bootTop ?? 0.45;
  C.limb(hip, knee, b.r.thigh[0], b.r.thigh[1], PA, { bias, fill: o.pantsFill ? (t, lv) => o.pantsFill(t, lv, C, bias) : null });
  C.limb(knee, ankle, b.r.shin[0], b.r.shin[1], PA, {
    bias,
    fill: (t, lv) => {
      if (t > bootTop) return C.tone(BO, lv, bias + (t < bootTop + 0.12 ? 0.25 : 0)); // the boot's turned-down cuff catches light
      return null;
    },
  });
  if (o.kneepad) { const KP = RAMP(o.kneepad); C.limb(knee, lerp2(knee, ankle, 0.22), 1.25, 1.1, KP, { bias: bias + 0.1 }); }
  paintFoot(C, ankle, foot, BO, bias, o.shoe || "boot");
}

function paintFoot(C, ankle, foot, R5, bias, kind) {
  const a = foot[2] || 0;
  const P = (x, y) => rot([ankle[0] + x, ankle[1] + y], ankle, a);
  let pts;
  if (kind === "paw") pts = [P(-1, -0.6), P(2.6, 0.3), P(2.8, 1.6), P(-1.2, 1.6)];
  else if (kind === "talon") pts = [P(-1.6, 0.2), P(3.2, 0.6), P(3.6, 1.6), P(-1.8, 1.6)];
  else if (kind === "slipper") pts = [P(-1.3, -0.4), P(2.4, 0.2), P(3, 1.6), P(-1.4, 1.6)];
  else pts = [P(-1.6, -1.2), P(1.4, -0.6), P(3.4, 0.3), P(3.6, 1.6), P(-1.8, 1.6)];
  C.poly(pts, (mx, my) => {
    const rel = rot([mx, my], ankle, -a);
    const ry = rel[1] - ankle[1];
    if (ry > 1.1 && kind !== "paw") return shade(R5[0], 0.9);          // sole
    return C.tone(R5, ry < 0 ? 0.35 : rel[0] - ankle[0] < -0.5 ? -0.1 : 0.05, bias);
  });
}

function paintArm(C, D, sh, el, hand, bias, P, which) {
  const b = D.body, o = D.outfit;
  const SL = RAMP(o.sleeve || o.top), SK = RAMP(D.skin), CU = RAMP(o.cuff || o.shirt || o.sleeve || o.top);
  const sleeveTo = o.sleeveLen ?? 0.7; // fraction of the forearm covered by the sleeve
  C.limb(sh, el, b.r.upper[0], b.r.upper[1], SL, { bias });
  C.limb(el, hand, b.r.fore[0], b.r.fore[1], SL, {
    bias,
    fill: (t, lv) => {
      if (o.wraps && t > 0.55) return C.tone(RAMP(o.wraps), lv + ((Math.floor(t * 9) % 2) ? 0.0 : -0.35), bias);
      if (t > sleeveTo) return C.tone(SK, lv, bias);
      if (t > sleeveTo - 0.18) return C.tone(CU, lv + 0.15, bias);
      return null;
    },
  });
  // hand: a small fist, lit on top; gloves recolor it
  const dir = [hand[0] - el[0], hand[1] - el[1]], L = Math.hypot(...dir) || 1;
  const tip = [hand[0] + (dir[0] / L) * 0.9, hand[1] + (dir[1] / L) * 0.9];
  C.limb(hand, tip, b.r.hand, b.r.hand * 0.9, o.gloves ? RAMP(o.gloves) : D.claws ? RAMP(D.fur || D.skin) : SK, { bias: bias + 0.1 });
}

function profile(D, u) {
  const t = D.body.prof; // [back, front] at hips, waist, chest, shoulder
  const seg = (a, b, k) => a + (b - a) * k;
  if (u < 0.3) { const k = u / 0.3; return [seg(t[0][0], t[1][0], k), seg(t[0][1], t[1][1], k)]; }
  if (u < 0.72) { const k = (u - 0.3) / 0.42; return [seg(t[1][0], t[2][0], k), seg(t[1][1], t[2][1], k)]; }
  const k = (u - 0.72) / 0.28; return [seg(t[2][0], t[3][0], k), seg(t[2][1], t[3][1], k)];
}

function paintTorso(C, D, S, P) {
  const b = D.body, o = D.outfit;
  const JA = RAMP(o.top), SH = RAMP(o.shirt || o.top), PA = RAMP(o.pants), BE = RAMP(o.belt || "#3a2618"), BU = RAMP(o.buckle || "#c8a050");
  const pts = [];
  const N = 10;
  for (let i = 0; i <= N; i++) { const u = i / N, [bk] = profile(D, u); pts.push(add(add(S.hip, mul(S.up, u * b.torso)), mul(S.fwd, bk))); }
  for (let i = N; i >= 0; i--) { const u = i / N, [, fr] = profile(D, u); pts.push(add(add(S.hip, mul(S.up, u * b.torso)), mul(S.fwd, fr))); }
  // a round cap at the bottom for the seat
  pts.push(add(S.hip, add(mul(S.up, -1.2), mul(S.fwd, 0.4))));
  C.poly(pts, (mx, my) => {
    const rel = [mx - S.hip[0], my - S.hip[1]];
    const v = rel[0] * S.up[0] + rel[1] * S.up[1], w = rel[0] * S.fwd[0] + rel[1] * S.fwd[1];
    const u = v / b.torso, [bk, fr] = profile(D, clamp(u, 0, 1));
    const across = clamp(((w - bk) / (fr - bk || 1)) * 2 - 1, -1, 1);
    let nx = across, ny = u > 0.86 ? -0.9 : u < 0.05 ? 0.6 : 0.05;
    if (o.belly && u > 0.15 && u < 0.6 && across > 0.3) ny += 0.35;      // a round belly faces down a little
    const lv = C.lit(nx, ny);
    if (u < (o.beltLo ?? 0.06)) return C.tone(o.skirtTop ? JA : PA, lv, -0.05);
    if (o.belt !== null && u < (o.beltHi ?? 0.17)) {
      if (across > 0.45 && o.buckle) return C.tone(BU, lv + 0.3);
      return C.tone(BE, lv);
    }
    // open jacket shows the shirt down the front
    if (o.open && across > 1 - (o.open * 2) / (fr - bk) && u > 0.5 && u < 0.94) return C.tone(SH, lv + 0.1);
    if (o.vneck && across > 0.35 && u > 0.78) return C.tone(SH, lv);
    // folds: a crease from under the arm toward the waist, a seam down the back
    const crease = Math.abs(w - (bk + 1.6 + (u - 0.55) * 1.8)) < 0.35 && u > 0.3 && u < 0.7;
    const T = o.chestBand && u > 0.55 && u < 0.68 ? RAMP(o.chestBand) : JA;
    return C.tone(T, lv + (crease ? -0.45 : 0));
  });
}

function paintSkirt(C, D, S, P, chains) {
  // long garments (robes, dresses, coats) below the belt: a trapezoid whose hem swings with the legs
  const o = D.outfit, JA = RAMP(o.skirtColor || o.top);
  const len = o.skirt, sw = P.skirtSwing || 0;
  const hb = add(S.hip, mul(S.fwd, D.body.prof[0][0] - 0.3)), hf = add(S.hip, mul(S.fwd, D.body.prof[0][1] + 0.2));
  const flare = o.flare ?? 1.6;
  const knees = (S.kneeN[0] + S.kneeF[0]) / 2 - S.hip[0];
  const bb = [hb[0] - flare + Math.min(0, knees) * 0.3 - sw * 0.6, S.hip[1] + len], bf = [hf[0] + flare + Math.max(0, knees) * 0.45 + sw * 0.3, S.hip[1] + len];
  C.poly([add(hb, [0, -1]), add(hf, [0, -1]), bf, bb], (mx, my) => {
    const t = (my - S.hip[1]) / len, across = clamp(((mx - bb[0]) / (bf[0] - bb[0] || 1)) * 2 - 1, -1, 1);
    // vertical folds catch light in bands
    const fold = Math.sin((mx - S.hip[0]) * 1.6 + t * 1.2 + sw);
    const lv = C.lit(across, 0.1) + fold * 0.28 - t * 0.15;
    if (o.hemBand && t > 0.84) return C.tone(RAMP(o.hemBand), lv);
    return C.tone(JA, lv);
  });
}

function paintHead(C, D, S, P) {
  const H = HEADS[D.head || "human"], HR = HAIRS[D.hair?.style || "none"];
  const SK = RAMP(D.skin), HC = RAMP(D.hair?.color || "#3a2a20");
  const blink = P.face?.blink, mouth = P.face?.mouth || 0;
  const tilt = S.headTilt;
  const cx = H.cx, cy = H.cy; // mask center (for normals)
  const skinAt = (c, lx, ly, bias = 0) => c.tone(SK, c.lit(lx - (cx - H.ox), ly - (cy - H.oy)) * 0.3 + 0.18 + bias);
  const map = {
    s: (c, lx, ly) => skinAt(c, lx, ly),
    d: (c, lx, ly) => skinAt(c, lx, ly, -0.45),
    n: (c, lx, ly) => skinAt(c, lx, ly, 0.2),
    r: (c, lx, ly) => c.tone(SK, -0.4),
    e: () => (blink ? shade(hex(D.skin), 0.62) : hex(D.eyes || "#1c1420")),
    w: () => (blink ? shade(hex(D.skin), 0.62) : mix(D.eyes || "#1c1420", "#e8e4f0", 0.55)),
    b: () => HC[0],
    m: (c, lx, ly) => (mouth ? hex("#4a1e22") : skinAt(c, lx, ly, -0.38)),
    S: (c, lx, ly) => c.tone(RAMP(D.skin2 || "#e8dcc8"), c.lit(lx - (cx - H.ox), ly - (cy - H.oy))),
    B: (c, lx, ly) => c.tone(RAMP(D.beak || "#c8a050"), c.lit(lx - (cx - H.ox), ly - (cy - H.oy)) + 0.1),
    k: () => hex(D.mark || "#2a1a18"),
    g: (c, lx, ly) => c.tone(RAMP(D.horn || "#d8ccb0"), c.lit(lx - (cx - H.ox), ly - (cy - H.oy)) * 1.2),
    x: (c, lx, ly) => c.tone(RAMP(D.skin), c.lit(lx, ly) + 0.6),   // facet glint (seren)
  };
  // hair behind the head (back layer of the hairstyle)
  if (HR && HR.back) C.mask(HR.back, HR.ox, HR.oy, S.headBase[0], S.headBase[1], hairMap(D, HC, HR), tilt);
  C.mask(H.rows, H.ox, H.oy, S.headBase[0], S.headBase[1], map, tilt);
  if (D.beard) C.mask(BEARD[D.beard], 4, 8, S.headBase[0], S.headBase[1], hairMap(D, RAMP(D.beardColor || D.hair?.color || "#5a4a3a"), { cx: 3, cy: 6 }), tilt);
  if (HR && HR.front) C.mask(HR.front, HR.ox, HR.oy, S.headBase[0], S.headBase[1], hairMap(D, HC, HR), tilt);
  if (D.hat && HATS_PAINT[D.hat.kind]) HATS_PAINT[D.hat.kind](C, D, S, tilt);
}
const BEARD = {
  full: ["....hh..", "...hhhh.", "..hhhkhh", "..hhhhh.", "...hhh..", "....h..."],
  short: ["....kk..", "...hhhh.", "...hhhh.", "....hh..", "........", "........"],
};
function hairMap(D, HC, HR) {
  const cx = HR.cx ?? 4, cy = HR.cy ?? 4;
  return {
    h: (c, lx, ly) => c.tone(HC, c.lit(lx - (cx - (HR.ox ?? 0)), ly - (cy - (HR.oy ?? 0)) - 0.8) * 0.45 - 0.2),
    H: (c, lx, ly) => c.tone(HC, c.lit(lx - (cx - (HR.ox ?? 0)), ly - (cy - (HR.oy ?? 0))) * 0.5 + 0.4),
    k: (c) => HC[1],
    K: (c) => HC[0],
    a: () => hex(D.hair?.accent || "#c8a050"),
    A: (c, lx, ly) => c.tone(RAMP(D.hair?.accent || "#c8a050"), 0.5),
    l: (c, lx, ly) => c.tone(RAMP(D.leaf || "#5a8a4a"), c.lit(lx - 2, ly - 2)),   // leaves (mosskin)
    f: (c, lx, ly) => c.tone(RAMP(D.fur || D.skin), c.lit(lx - (cx - (HR.ox ?? 0)), ly - (cy - (HR.oy ?? 0)))), // fur ears
    i: () => hex(D.earInner || "#7a4a4a"),
    g: (c, lx, ly) => c.tone(RAMP(D.horn || "#d8ccb0"), c.lit(lx - (cx - (HR.ox ?? 0)), ly - (cy - (HR.oy ?? 0))) * 1.2),
    x: (c) => c.tone(RAMP(D.skin), 0.9),
  };
}

function drawChain(C, def, pts, D) {
  if (!pts) return;
  const R5 = RAMP(def.color === "hair" ? D.hair.color : def.color === "fur" ? D.fur : def.color);
  C.strip(pts, def.r0, def.r1, R5, {
    bias: def.bias || 0,
    fill: (t, lv, e) => {
      if (def.stripe && Math.abs(t - def.stripe[0]) < def.stripe[1]) return C.tone(RAMP(def.stripeColor), lv);
      if (def.tip && t > 1 - def.tip) return C.tone(RAMP(def.tipColor), lv);
      if (def.fringe && t > 0.92) return C.tone(R5, lv - 0.3);
      return null;
    },
  });
}

function paintWings(C, D, S, P, layer) {
  // fae wings: thin veined membranes from the shoulder blades, torn on one side; flutter by P.wing (0..1)
  const W = D.wings, base = add(S.sh, mul(S.fwd, -1.6));
  const flap = (P.wing ?? 0.5);
  const far = layer === "far";
  const ang = -2.1 + flap * 0.5 + (far ? -0.25 : 0);
  const len = W.len * (far ? 0.85 : 1);
  const tip = [base[0] + Math.cos(ang) * len, base[1] + Math.sin(ang) * len];
  const low = [base[0] + Math.cos(ang + 0.9) * len * 0.62, base[1] + Math.sin(ang + 0.9) * len * 0.62];
  const mem = W.color || "#bfe0e8";
  C.poly([base, tip, add(tip, [-1.5, 3]), low], (mx, my) => {
    const torn = W.torn && !far && my > base[1] - 2 && mx < base[0] - len * 0.55;
    if (torn) return 0;
    const v = Math.abs(Math.sin((mx - base[0]) * 0.9 + (my - base[1]) * 0.5)) < 0.18;
    return mix(mem, v ? "#5a7a8a" : "#ffffff", v ? 0.5 : far ? 0.05 : 0.25) & 0xb0ffffff | 0x0;
  });
}

function paintGear(C, g, S, D, P, side) {
  const R5 = RAMP(g.color || "#5a3a26");
  switch (g.kind) {
    case "tube": { // a leather letter tube slung across the back, brass-capped
      const top = add(add(S.sh, mul(S.fwd, -1.6)), mul(S.up, 5.2)), bot = add(add(S.hip, mul(S.fwd, -4.6)), mul(S.up, 0.6));
      C.limb(top, bot, 1.9, 1.9, R5, { fill: (t, lv) => (t < 0.12 || t > 0.9 ? C.tone(RAMP(g.cap || "#c8a050"), lv + 0.2) : Math.abs(t - 0.5) < 0.05 ? C.tone(R5, lv - 0.5) : null) });
      break;
    }
    case "pack": { // a rolled bedroll on a backpack
      const c0 = add(add(S.sh, mul(S.fwd, -3.2)), mul(S.up, -2.5));
      C.limb(add(c0, mul(S.up, 2)), add(c0, mul(S.up, -3)), 2.4, 2.6, R5);
      C.limb(add(add(c0, mul(S.up, 3)), mul(S.fwd, -2)), add(add(c0, mul(S.up, 3)), mul(S.fwd, 2)), 1.3, 1.3, RAMP(g.roll || "#6a7a5a"));
      break;
    }
    case "scarf": { // the wrap around the neck; tails are chains
      const n = add(S.neck, mul(S.up, 0.6));
      C.limb(add(n, mul(S.fwd, -2.2)), add(n, mul(S.fwd, 2.2)), 1.9, 1.7, R5, { fill: (t, lv) => (g.stripe && Math.abs(t - 0.5) < 0.1 ? C.tone(RAMP(g.stripe), lv) : null) });
      C.limb(add(add(n, mul(S.fwd, 1.4)), mul(S.up, -1.2)), add(add(n, mul(S.fwd, 1.8)), mul(S.up, -2.8)), 1.3, 1.0, R5, { bias: -0.15 });
      break;
    }
    case "collar": { const n = add(S.neck, mul(S.up, 0.3)); C.limb(add(n, mul(S.fwd, -2)), add(n, mul(S.fwd, 2)), 1.3, 1.1, R5); break; }
    case "strap": { // diagonal strap over one shoulder; buckle on the near side
      const near = side(g.side || "L");
      const a = add(add(S.sh, mul(S.fwd, near ? 0.6 : -1.4)), mul(S.up, 0.6)), z = add(add(S.hip, mul(S.fwd, near ? -2.2 : 1.8)), mul(S.up, 1.8));
      if (near) { C.limb(a, z, 0.55, 0.55, R5, { bias: 0.1 }); C.put(C.sx(lerp2(a, z, 0.45)[0]), C.sy(lerp2(a, z, 0.45)[1]), RAMP(g.buckle || "#c8a050")[3]); }
      else C.limb(add(a, mul(S.fwd, 1.4)), add(a, add(mul(S.fwd, 2), mul(S.up, -2))), 0.5, 0.5, R5, { bias: -0.2 });
      break;
    }
    case "pouch": { // a small leather pouch on the belt, on one hip
      const near = side(g.side || "L"); if (!near) break;
      const c = add(add(S.hip, mul(S.up, 1.4)), mul(S.fwd, g.fwd ?? -0.8));
      C.poly([add(c, [-1.6, -1.2]), add(c, [1.6, -1.2]), add(c, [1.8, 1.6]), add(c, [-1.6, 2])], (mx, my) => C.tone(R5, my < c[1] - 0.2 ? 0.4 : -0.1));
      C.put(C.sx(c[0]), C.sy(c[1]), RAMP(g.buckle || "#c8a050")[3]);
      break;
    }
    case "satchel": { // shoulder bag hanging at the hip on the far side, peeks behind
      const near = side(g.side || "R");
      const c = add(add(S.hip, mul(S.up, 0.5)), mul(S.fwd, near ? -2.8 : -3.6));
      C.poly([add(c, [-2.4, -2]), add(c, [2.2, -2]), add(c, [2.4, 2.4]), add(c, [-2.4, 2.6])], (mx, my) => C.tone(R5, my < c[1] - 1 ? 0.45 : mx < c[0] ? -0.35 : 0, near ? 0 : -0.3));
      break;
    }
    case "amulet": { const p = add(add(S.neck, mul(S.up, -2.6)), mul(S.fwd, D.body.prof[2][1] - 0.4)); C.put(C.sx(p[0]), C.sy(p[1]), hex(g.color)); C.put(C.sx(p[0]), C.sy(p[1] - 1), shade(hex(g.color), 0.6)); break; }
    case "sheath": { // a sheathed blade at the hip, hilt forward
      const h = add(add(S.hip, mul(S.up, 2)), mul(S.fwd, -1));
      const tip = add(h, rot([-8, 6], [0, 0], P.lean * 0.5));
      C.limb(h, tip, 0.9, 0.7, R5, { bias: -0.2 });
      C.limb(h, add(h, [2.4, -1.6]), 0.6, 0.6, RAMP("#5a3a26"));
      C.put(C.sx(h[0]), C.sy(h[1]), RAMP(g.guard || "#c8a050")[3]);
      break;
    }
    case "apron": {
      const top = add(add(S.hip, mul(S.up, D.body.torso * 0.62)), mul(S.fwd, D.body.prof[2][1] - 0.2));
      const bot = add(add(S.hip, mul(S.up, -6)), mul(S.fwd, D.body.prof[0][1] + 0.8));
      C.limb(top, bot, 1.1, 1.6, R5, { bias: 0.15 });
      break;
    }
    case "mantle": { // short shoulder cape
      const a = add(S.sh, mul(S.up, 0.8));
      C.poly([add(a, mul(S.fwd, -3.4)), add(a, mul(S.fwd, 2.4)), add(add(a, mul(S.fwd, 2.6)), mul(S.up, -4)), add(add(a, mul(S.fwd, -4)), mul(S.up, -5))], (mx, my) => C.tone(R5, C.lit(0, -1) * (my < a[1] ? 1 : -0.4)));
      break;
    }
  }
}

// hats are drawn on the head after the hair
const HATS_PAINT = {
  hood: (C, D, S, tilt) => {
    const R5 = RAMP(D.hat.color), c = S.headBase;
    C.mask(["..hhhhh...", ".hhhhhhh..", "hhhhhhhhh.", "hhhkhhhhh.", "hhh....hh.", "hh......h.", "hh........", "hhh.......", ".hhh......"], 4, 9, c[0], c[1] + 0.5, { h: (c2, lx, ly) => c2.tone(R5, c2.lit(lx + 0.5, ly + 4)), k: () => R5[1] }, tilt);
  },
  wide: (C, D, S, tilt) => {
    const R5 = RAMP(D.hat.color), c = S.headBase;
    C.mask(["....hhhh....", "...hhhhhh...", "...hkkkkh...", "hhhhhhhhhhhh"], 6, 9, c[0], c[1] - 1, { h: (c2, lx, ly) => c2.tone(R5, c2.lit(lx, ly + 2)), k: () => hex(D.hat.band || "#7a3a2a") }, tilt);
  },
  cap: (C, D, S, tilt) => {
    const R5 = RAMP(D.hat.color), c = S.headBase;
    C.mask(["..hhhh...", ".hhhhhh..", "hhhhhhhhh", ".......hh"], 4, 10, c[0], c[1] - 0.5, { h: (c2, lx, ly) => c2.tone(R5, c2.lit(lx, ly + 2)) }, tilt);
    if (D.hat.feather) C.mask(["a..", ".a.", "..a"], 2, 2, c[0] - 3, c[1] - 9, { a: () => hex(D.hat.feather) }, tilt);
  },
  straw: (C, D, S, tilt) => {
    const R5 = RAMP(D.hat.color), c = S.headBase;
    C.mask(["...hhhhh...", "..hhhhhhh..", "..hkkkkkh..", "hhhhhhhhhhh", ".h.h.h.h.h."], 5, 10, c[0], c[1] - 0.5, { h: (c2, lx, ly) => c2.tone(R5, c2.lit(lx, ly + 2) + (lx % 2 ? 0.15 : 0)), k: () => hex(D.hat.band || "#6a3a2a") }, tilt);
  },
  band: (C, D, S, tilt) => {
    const c = S.headBase;
    C.mask(["hhhhhhh"], 3, 6, c[0], c[1], { h: () => hex(D.hat.color) }, tilt);
  },
};
