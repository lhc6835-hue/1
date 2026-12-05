// The character rig: draws a side-view character, pixel by pixel, from a look and a pose.
// Art direction: grounded, realistic proportions (small head, long limbs, ~24px tall), muted colors,
// sel-out outlines (each outline pixel is a darkened version of the color it borders, not flat black),
// a rim of light on the leading edge. Not cute: no blush, no oversized eyes, a nose in profile.
// One rig serves the player and every NPC, so customization carries into every animation.
// Facing right; callers mirror for left. Feet stand on (cx, gy).
//
// Pose values are in rig units and scaled by the body: feet by leg length, hands by arm length,
// so the same animation reads right on a child, an adult and a tall rhone.

import { ArtBuffer } from "../engine/art.js";
import { hex, mix, shade, R, G, B as Bc, rgba } from "../core/util.js";

export const CELL_W = 64, CELL_H = 56, FEET_X = 32, FEET_Y = 48;
const INK = hex("#0b0910");

/**
 * pose fields (all optional): view 's'|'f'|'b', crouch, bob, lean, fF [x,y], fB [x,y], hF [x,y], hB [x,y],
 * look (-1 back, 1 up), blink, mouth, hair (sway), cape (lift), item, itemA (rad), wing (0..1), tail, sleep, flash
 */
export function drawCharacter(L, P, buf = new ArtBuffer(CELL_W, CELL_H), cx = FEET_X, gy = FEET_Y) {
  const B = L.B;
  const kx = B.leg / 5, ky = B.leg / 6, ka = (B.torso + 1) / 4.5, kc = B.leg / 6;
  const view = P.view || "s";
  const crouch = Math.round((P.crouch | 0) * kc), bob = P.bob | 0, lean = P.lean | 0;
  const hipY = gy - B.leg + crouch;
  const torsoTop = hipY - B.torso + bob;
  const neckY = torsoTop - 1;
  const headTop = neckY - B.head + (P.headDy | 0);
  const tw = B.tw;
  const tx0 = cx - Math.floor(tw / 2);
  const headL = cx - Math.floor(B.head / 2) + lean + (view === "s" ? 1 : 0) + (P.headDx | 0);
  const sc = (v, k) => (v ? [Math.round(v[0] * k), Math.round(v[1] * k)] : null);
  const S = {
    fF: P.fF ? [Math.round(P.fF[0] * kx), Math.round(P.fF[1] * ky)] : [0, 0],
    fB: P.fB ? [Math.round(P.fB[0] * kx), Math.round(P.fB[1] * ky)] : [0, 0],
    hF: sc(P.hF || [1, 4], ka), hB: sc(P.hB || [-1, 4], ka),
  };
  const ctx = { L, P, S, buf, cx, gy, hipY, torsoTop, neckY, headTop, headL, tw, tx0, lean, view, ka };

  if (L.race === "fae") drawWings(ctx);
  if (view !== "b") drawCape(ctx, "back");
  if (L.race === "liska") drawTail(ctx, "#a65e34", "#e8dccb");
  if (L.race === "kessari") drawTail(ctx, L.hairC[0], L.hairC[1], true);
  if (L.bag === "backpack" && view === "s") { buf.rect(tx0 - 3, torsoTop + 1, 3, 5, "#4e3a2a"); buf.px(tx0 - 3, torsoTop + 1, "#6a5038"); buf.px(tx0 - 2, torsoTop + 3, "#2e2218"); }

  if (view === "s") {
    drawLeg(ctx, S.fB, true);
    drawArm(ctx, S.hB, true);
    drawLeg(ctx, S.fF, false);
  } else {
    drawLegStraight(ctx, cx - Math.ceil(tw / 2) + (tw > 4 ? 0 : 0), S.fB[1], false);
    drawLegStraight(ctx, cx + Math.floor(tw / 2) - 1, S.fF[1], true);
  }
  drawTorso(ctx);
  if (view === "f") drawArmFront(ctx, -1);
  // neck
  buf.px(cx + lean, neckY, L.skinC[1]); buf.px(cx + lean + (view === "s" ? 1 : -1), neckY, L.skinC[view === "s" ? 0 : 1]);
  drawHead(ctx);
  if (view === "s") drawArm(ctx, S.hF, false);
  else if (view === "f") drawArmFront(ctx, 1);
  else { drawArmBack(ctx, S.hB, -1); drawArmBack(ctx, S.hF, 1); }
  if (view !== "b") drawCape(ctx, "front");
  if (P.item) drawItem(ctx);
  selOut(buf);
  if (P.flash) buf.tint((c) => mix(c, "#ffffff", 0.75));
  return buf;
}

/** sel-out: every empty pixel touching the figure becomes a darkened, slightly cooled copy of its neighbor */
function selOut(buf) {
  const w = buf.w, h = buf.h, d = buf.d, out = new Uint32Array(d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (d[i] >>> 24) continue;
    let n = 0;
    if (x > 0 && d[i - 1] >>> 24) n = d[i - 1]; else if (x < w - 1 && d[i + 1] >>> 24) n = d[i + 1];
    else if (y > 0 && d[i - w] >>> 24) n = d[i - w]; else if (y < h - 1 && d[i + w] >>> 24) n = d[i + w];
    if (!n) continue;
    out[i] = rgba(R(n) * 0.22 + R(INK) * 0.6, G(n) * 0.22 + G(INK) * 0.6, Bc(n) * 0.25 + Bc(INK) * 0.62, 255);
  }
  d.set(out);
}

function drawLeg(ctx, f, back) {
  const { buf, gy, hipY, L, cx } = ctx;
  const pc = back ? shade(L.pantsC[1], 0.85) : L.pantsC[0], pd = back ? shade(L.pantsC[1], 0.7) : L.pantsC[1];
  const bc = back ? L.shoesC[1] : L.shoesC[0];
  const hx = cx + (back ? -1 : 0);
  const fx = cx + f[0] + (back ? -1 : 0), fy = gy - 1 + f[1];
  const len = gy - hipY, reach = Math.hypot(fx - hx, fy - hipY);
  const bend = Math.max(0, Math.sqrt(Math.max(0, len * len - reach * reach)) / 2);
  const kx = Math.round((hx + fx) / 2 + bend + 0.3), ky = Math.round((hipY + fy) / 2);
  const long = L.outfit === "robe" || L.outfit === "dress";
  // thigh (2px), shin (2px, back edge darker), boot over the lower third
  buf.line(hx, hipY, kx, ky, pc); buf.line(hx + 1, hipY, kx + 1, ky, pc);
  buf.line(kx, ky, fx, fy - 1, pd); buf.line(kx + 1, ky, fx + 1, fy - 1, pc);
  const bootTop = Math.round(fy - (gy - hipY) * 0.32);
  for (let y = bootTop; y < fy; y++) { const t = (y - ky) / Math.max(1, fy - ky); const x = Math.round(kx + (fx - kx) * t); buf.px(x, y, shade(bc, 0.85)); buf.px(x + 1, y, bc); }
  if (long) { /* skirt covers the thigh; only boots show */ }
  buf.px(fx, fy, shade(bc, 0.8)); buf.px(fx + 1, fy, bc); buf.px(fx + 2, fy, mix(bc, "#ffffff", back ? 0 : 0.12));
}
function drawLegStraight(ctx, x, lift, light) {
  const { buf, gy, hipY, L } = ctx;
  const pc = light ? L.pantsC[0] : L.pantsC[1], bc = L.shoesC[0];
  const bootTop = Math.round(gy - (gy - hipY) * 0.32);
  for (let y = hipY; y < gy - 1 + lift; y++) { const c = y >= bootTop + lift ? bc : pc; buf.px(x, y, shade(c, 0.85)); buf.px(x + 1, y, c); }
  buf.px(x, gy - 1 + lift, shade(bc, 0.8)); buf.px(x + 1, gy - 1 + lift, bc);
}

function drawTorso(ctx) {
  const { buf, L, P, torsoTop, hipY, tx0, tw, lean, gy, view } = ctx;
  const c0 = L.clothC[0], c1 = L.clothC[1], rim = mix(c0, "#fff4dc", 0.28), under = L.cloth2C ? L.cloth2C[0] : "#cfc6b2";
  const rows = hipY - torsoTop;
  for (let r = 0; r < rows; r++) {
    const y = torsoTop + r, off = Math.round(lean * (1 - r / rows));
    const narrow = r > rows * 0.55 ? 1 : 0;                  // waist is narrower than the shoulders
    for (let i = narrow; i < tw - (view === "s" ? 0 : narrow); i++) {
      const x = tx0 + i + off;
      let c = c0;
      if (view === "s") { if (i <= narrow) c = c1; else if (i === tw - 1 && r < rows - 1) c = rim; }
      else if (view === "f") { if (i === narrow || i === tw - 1 - narrow) c = c1; }
      else c = i === narrow ? c1 : c0;
      if (L.outfit === "vest" && view === "s" && i >= tw - 2) c = i === tw - 1 ? mix(under, "#ffffff", 0.2) : under;
      if (L.outfit === "coat" && view === "s" && i === tw - 2 && r > 0) c = under;
      if (L.race === "seren" && r === 2 && i === tw - 2) c = "#e8fbff";
      buf.px(x, y, c);
    }
  }
  if (L.outfit === "tunic" || L.outfit === "vest" || L.outfit === "coat") for (let i = 1; i < tw; i++) buf.px(tx0 + i, hipY - 1, i === tw - 2 ? "#a8884a" : "#33241c");
  const hem = { tunic: 2, vest: 0, coat: Math.round((gy - hipY) * 0.55), dress: gy - hipY - 3, robe: gy - hipY - 1 }[L.outfit] ?? 2;
  const sway = P.cape ? Math.min(2, P.cape >> 1) : 0;
  for (let r = 0; r < hem; r++) {
    const flare = L.outfit === "dress" || L.outfit === "robe" ? Math.min(2, Math.floor(r / 3)) : 0;
    const back = r > 1 ? Math.round((sway * r) / hem) : 0;
    for (let i = -flare; i < tw + flare; i++) buf.px(tx0 + i - back, hipY + r, i <= 0 ? c1 : r === hem - 1 ? c1 : c0);
  }
  if (L.bag === "satchel" && view !== "b") {
    for (let r = 0; r < rows - 1; r++) buf.px(tx0 + tw - 1 - Math.floor((r * (tw - 1)) / (rows - 1)) + Math.round(lean * (1 - r / rows)), torsoTop + r, "#3e2a1c");
    buf.rect(tx0 - 2, hipY - 1, 3, 3, "#5e4430"); buf.px(tx0 - 2, hipY - 1, "#7a5a3e");
  }
  if (L.bag === "pouch") { buf.px(tx0 + tw - 1, hipY, "#5e4430"); buf.px(tx0 + tw - 2, hipY, "#5e4430"); buf.px(tx0 + tw - 1, hipY + 1, "#4a3424"); }
  if (L.acc === "necklace" && view !== "b") buf.px(tx0 + tw - 2 + lean, torsoTop + 1, "#c8a44a");
}

function sleeveC(L, back) {
  let c = back ? shade(L.clothC[1], 0.85) : L.clothC[0];
  if (L.race === "kessari") c = back ? L.hairC[1] : L.hairC[0];
  if (L.outfit === "vest") c = back ? shade(L.cloth2C?.[0] || "#cfc6b2", 0.8) : L.cloth2C?.[0] || "#cfc6b2";
  return c;
}
function drawArm(ctx, h, back) {
  const { buf, L, torsoTop, cx, lean } = ctx;
  const sx = cx + lean + (back ? -1 : 1), sy = torsoTop + 1;
  const hx = sx + h[0], hy = sy + h[1];
  const len = (L.B.torso + 1) * 1.05, reach = Math.hypot(h[0], h[1]);
  const bend = Math.sqrt(Math.max(0, len * len - reach * reach)) / 2;
  // elbow bends backward/down (away from the facing)
  const mx = (sx + hx) / 2, my = (sy + hy) / 2, nx = -(hy - sy) / Math.max(1, reach), ny = (hx - sx) / Math.max(1, reach);
  const ex = Math.round(mx + nx * bend * (h[1] < 0 ? -1 : 1) - (h[1] >= 0 ? bend * 0.6 : 0)), ey = Math.round(my + Math.abs(ny * bend) * 0.3);
  const sl = sleeveC(L, back), sk = back ? L.skinC[1] : L.skinC[0];
  buf.line(sx, sy, ex, ey, sl); buf.line(sx, sy + 1, ex, ey, sl);   // upper arm, 2px
  buf.line(ex, ey, hx, hy, sl);
  buf.px(hx, hy, sk);
}
function drawArmFront(ctx, side) {
  const { buf, L, torsoTop, hipY, tx0, tw, S } = ctx;
  const x = side < 0 ? tx0 - 1 : tx0 + tw;
  const h = side < 0 ? S.hB : S.hF;
  if (h && h[1] < 0) { for (let y = torsoTop + 1 + h[1]; y <= torsoTop + 1; y++) buf.px(x, y, L.clothC[1]); buf.px(x, torsoTop + 1 + h[1], L.skinC[0]); return; }
  for (let y = torsoTop + 1; y < hipY + 1; y++) buf.px(x, y, L.clothC[1]);
  buf.px(x, hipY + 1, L.skinC[0]);
}
function drawArmBack(ctx, h, side) {
  const { buf, L, torsoTop, tx0, tw } = ctx;
  const x = side < 0 ? tx0 - 1 : tx0 + tw, y1 = torsoTop + 1 + h[1];
  for (let y = Math.min(y1, torsoTop + 1); y <= Math.max(y1, torsoTop + 1); y++) buf.px(x, y, L.clothC[1]);
  buf.px(x, y1, L.skinC[0]);
}

function drawHead(ctx) {
  const { buf, L, P, headTop: y0, headL: x0, view } = ctx;
  const n = L.B.head, sk = L.skinC;
  if (L.race === "rhone") drawHorns(ctx, "back");
  for (let r = 0; r < n; r++) for (let x = 0; x < n; x++) {
    if ((r === 0 && (x === 0 || x === n - 1)) || (r === n - 1 && (x === 0 || (view === "s" && x === n - 1)))) continue;
    buf.px(x0 + x, y0 + r, view === "s" && x === 0 ? sk[1] : view === "f" && (x === 0 || x === n - 1) ? sk[1] : sk[0]);
  }
  if (view === "s") {
    const ex = x0 + n - 2 + (P.look === -1 ? -1 : 0), ey = y0 + 2 - (P.look === 1 ? 1 : 0);
    buf.px(x0 + n, y0 + 2, sk[0]);                                // nose
    buf.px(x0 + 1, y0 + 2, sk[1]);                                // ear
    if (P.blink || P.sleep) buf.px(ex, ey, sk[1]); else buf.px(ex, ey, L.eyeC);
    buf.px(ex, ey - 1, mix(L.hairC[1], sk[1], 0.3));               // brow
    if (L.acc === "glasses") { buf.px(ex, ey, "#a8b0c0"); buf.px(ex - 1, ey, "#4a4a58"); }
    if (L.acc === "freckles") buf.px(ex - 1, ey + 1, sk[1]);
    if (P.mouth) buf.px(x0 + n - 1, y0 + 4, mix(sk[1], "#5a2020", 0.5));
    if (L.race === "kessari") { buf.px(x0 + n, y0 + 2, "#b88a3a"); buf.px(x0 + n + 1, y0 + 2, "#d8a44a"); buf.px(x0 + n, y0 + 3, "#8a6228"); }
    if (L.beard) { buf.px(x0 + n - 1, y0 + n - 1, L.hairC[1]); buf.px(x0 + n - 2, y0 + n - 1, L.hairC[1]); buf.px(x0 + n - 2, y0 + n, L.hairC[1]); buf.px(x0 + n - 3, y0 + n - 2, L.hairC[0]); }
  } else if (view === "f") {
    for (const ex of [x0 + 1, x0 + n - 2]) { if (P.blink || P.sleep) buf.px(ex, y0 + 2, sk[1]); else buf.px(ex, y0 + 2, L.eyeC); }
    if (P.mouth) buf.px(x0 + (n >> 1), y0 + 4, mix(sk[1], "#5a2020", 0.5));
    if (L.race === "kessari") buf.px(x0 + (n >> 1), y0 + 3, "#c8963a");
    if (L.beard) for (let x = 1; x < n - 1; x++) buf.px(x0 + x, y0 + n - 1, L.hairC[1]);
  }
  drawHair(ctx);
  if (L.race === "liska") drawFoxEars(ctx);
  if (L.race === "rhone") drawHorns(ctx, "front");
  if (L.acc === "earring" && view === "s") buf.px(x0 + 1, y0 + 3, "#c8a44a");
  drawHat(ctx);
}

function drawHair(ctx) {
  const { buf, L, P, headTop: y0, headL: x0, view } = ctx;
  const [h0, h1] = L.hairC, n = L.B.head, sway = P.hair | 0;
  const style = L.race === "mosskin" ? "leaf" : L.race === "seren" ? "crystal" : L.hair;
  const px = (x, y, c) => buf.px(x0 + x, y0 + y, c);
  const hl = mix(h0, "#ffffff", 0.18);
  if (style === "shaved") { for (let x = 1; x < n - 1; x++) px(x, 0, h1); if (view !== "f") { px(0, 1, h1); } return; }
  if (view === "b") {
    for (let r = 0; r < n - 1; r++) for (let x = 0; x < n; x++) px(x, r, r < 1 ? h0 : h1);
    for (let x = 1; x < n - 1; x++) px(x, -1, h0);
    if (style === "long" || style === "braid") for (let r = n - 1; r < n + 5; r++) for (let x = 1; x < n - 1; x++) px(x, r, h1);
    if (style === "ponytail" || style === "bun") { px(2, -2, h0); }
    return;
  }
  if (view === "f") {
    for (let x = 1; x < n - 1; x++) px(x, -1, h0);
    for (let x = 0; x < n; x++) px(x, 0, x === 1 ? hl : h0);
    px(0, 1, h1); px(n - 1, 1, h1); px(1, 1, h0);
    if (style === "long" || style === "bob" || style === "curly" || style === "braid") for (let r = 1; r < (style === "long" ? n + 4 : n); r++) { px(-1, r, h1); px(n, r, h1); }
    if (style === "spiky") { px(1, -2, h0); px(3, -2, h0); }
    if (style === "bun") { px(2, -2, h0); px(2, -3, h1); }
    if (style === "leaf") { px(2, -2, "#4a7a3a"); px(2, -3, "#7aa850"); px(1, -3, "#4a7a3a"); px(3, -3, "#7aa850"); }
    return;
  }
  // side view: cap over the top and the back of the head, a little fringe over the brow
  for (let x = 1; x < n - 1; x++) px(x, -1, x === n - 2 ? hl : h0);
  for (let x = 0; x < n; x++) px(x, 0, x >= n - 2 ? hl : h0);
  px(0, 1, h1); px(1, 1, h0); px(2, 1, h0); px(n - 1, 1, h1);
  px(0, 2, h1); px(-1, 1, h1);
  switch (style) {
    case "short": px(0, 3, h1); break;
    case "bob": for (let r = 1; r < n + 1; r++) { px(-1, r, h1); px(0, r, h1); } px(1, 3, h1); break;
    case "long": for (let r = 1; r < n + 6; r++) { const s = r > n ? Math.min(2, sway) : 0; px(-1 - s, r, h1); px(0 - s, r, r < n ? h1 : h0); } break;
    case "ponytail": px(-1, 0, h0); px(-2, 1, h1); px(-2 - (sway > 0 ? 1 : 0), 2, h1); px(-3 - sway, 3, h1); px(-3 - sway, 4, h1); px(-2 - sway, 5, h1); px(-1, 1, "#7a3030"); break;
    case "spiky": px(1, -2, h0); px(3, -2, hl); px(-1, 0, h0); px(-2, 1, h1); break;
    case "bun": px(-1, -1, h0); px(-2, -1, h1); px(-1, -2, h1); break;
    case "braid": for (let r = 2; r < n + 5; r++) px(-1 - (r > n ? Math.min(1, sway) : 0), r, r & 1 ? h0 : h1); break;
    case "curly": px(-1, -1, h0); px(n - 1, -1, h0); px(-2, 1, h1); px(-1, 2, h1); px(-1, 3, h1); px(0, 4, h1); break;
    case "leaf": px(2, -2, "#3a6a32"); px(3, -3, "#7aa850"); px(1, -3, "#5a8a40"); px(-1, 0, "#3a6a32"); px(-2, 1, "#5a8a40"); break;
    case "crystal": px(1, -2, "#d8f4ff"); px(0, -1, "#98cce0"); px(-1, 0, "#98cce0"); px(3, -2, "#b8e4f4"); break;
  }
  if (L.race === "kessari") { px(1, -2, h0); px(0, -3, h1); px(-1, -2, h1); }
}
function drawFoxEars(ctx) {
  const { buf, headTop: y0, headL: x0, view, L } = ctx;
  const n = L.B.head, c = "#a65e34", d = "#7a4224", in_ = "#c89078";
  if (view === "f") { buf.px(x0, y0 - 1, c); buf.px(x0, y0 - 2, c); buf.px(x0 + n - 1, y0 - 1, c); buf.px(x0 + n - 1, y0 - 2, c); return; }
  buf.px(x0 + 1, y0 - 1, d); buf.px(x0 + 1, y0 - 2, d);
  buf.px(x0 + 2, y0 - 1, c); buf.px(x0 + 3, y0 - 1, in_); buf.px(x0 + 2, y0 - 2, c); buf.px(x0 + 2, y0 - 3, c);
}
function drawHorns(ctx, layer) {
  // heavy horns sweeping back and up
  const { buf, headTop: y0, headL: x0, view, L } = ctx;
  const n = L.B.head, c = "#d8ccb0", d = "#9e9078", tip = "#3e342a";
  if (view === "f") {
    if (layer !== "front") return;
    for (const [x, dir] of [[x0 - 1, -1], [x0 + n, 1]]) { buf.px(x, y0 + 1, c); buf.px(x + dir, y0, c); buf.px(x + dir, y0 - 1, c); buf.px(x + dir, y0 - 2, tip); }
    return;
  }
  const col = layer === "back" ? d : c, bx = x0 + (layer === "back" ? 0 : 2);
  buf.px(bx, y0, col); buf.px(bx - 1, y0 - 1, col); buf.px(bx - 2, y0 - 1, col); buf.px(bx - 3, y0 - 2, col); buf.px(bx - 3, y0 - 3, tip);
}
function drawTail(ctx, c, tip, feathers) {
  const { buf, hipY, cx, P, view, L } = ctx;
  if (view === "f") return;
  const sw = P.tail | 0, bx = cx - Math.floor(L.B.tw / 2) - 1;
  if (feathers) { buf.px(bx, hipY + 1, c); buf.px(bx - 1, hipY + 2 - sw, tip); buf.px(bx - 2, hipY + 2 - sw, c); buf.px(bx - 3, hipY + 3 - sw, c); return; }
  const pts = [[0, 1], [-1, 2], [-2, 3], [-3, 3 - sw], [-4, 3 - sw], [-5, 2 - sw], [-6, 1 - sw]];
  pts.forEach(([x, y], i) => { buf.px(bx + x, hipY + y, i > 4 ? tip : c); buf.px(bx + x, hipY + y + 1, i > 4 ? tip : shade(c, 0.8)); });
}
function drawWings(ctx) {
  const { buf, torsoTop, cx, P, L } = ctx;
  const up = (P.wing ?? 0) < 0.5;
  const edge = L.wingC?.[1] || "#5a8ea8", fill = L.wingC?.[0] || "#b4dcea";
  const bx = cx - 2, by = torsoTop + 1;
  const lobe = (pts) => {
    buf.poly(pts, (x, y) => mix(fill, "#ffffff", ((x + y) & 3) === 0 ? 0.35 : 0));
    for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length]; buf.line(a, b, c, d, edge); }
  };
  if (up) { lobe([[bx, by], [bx - 3, by - 8], [bx - 8, by - 7], [bx - 7, by - 2]]); lobe([[bx, by + 1], [bx - 6, by + 2], [bx - 5, by + 5], [bx - 2, by + 5]]); }
  else { lobe([[bx, by], [bx - 8, by - 3], [bx - 9, by + 1], [bx - 4, by + 2]]); lobe([[bx, by + 1], [bx - 4, by + 4], [bx - 3, by + 7], [bx - 1, by + 5]]); }
}
function drawCape(ctx, layer) {
  const { buf, L, P, torsoTop, hipY, tx0, gy, lean } = ctx;
  if (!L.cape || L.cape === "none") return;
  const [c0, c1] = L.capeC, lift = P.cape | 0;
  if (L.cape === "scarf") {
    if (layer === "front") { for (let i = 0; i < L.B.tw; i++) buf.px(tx0 + i + lean, torsoTop, i === 0 ? c1 : c0); buf.px(tx0 + L.B.tw - 1 + lean, torsoTop + 1, c1); }
    else { for (let k = 1; k <= 3 + Math.min(2, lift); k++) buf.px(tx0 - k + lean, torsoTop + 1 + (lift > 1 ? -Math.floor(k / 2) : Math.floor(k / 2)), k & 1 ? c0 : c1); }
    return;
  }
  if (layer !== "back") { buf.px(tx0 + lean, torsoTop, c0); buf.px(tx0 + 1 + lean, torsoTop, c0); return; }
  const bottom = L.cape === "long" ? gy - 3 : hipY + 2;
  for (let y = torsoTop; y <= bottom; y++) {
    const t = (y - torsoTop) / Math.max(1, bottom - torsoTop);
    const back = Math.round(t * (1 + lift * 1.1)) + (lift > 2 ? Math.round(t * t * 3) : 0);
    const up = lift > 2 ? -Math.round(t * (lift - 2) * 1.5) : 0;
    const x = tx0 - back + Math.round(lean * (1 - t));
    buf.px(x - 1, y + up, t > 0.55 ? shade(c1, 0.85) : c1);
    buf.px(x, y + up, c0); buf.px(x + 1, y + up, t < 0.15 ? c0 : 0);
  }
}
function drawHat(ctx) {
  const { buf, L, headTop: y0, headL: x0, view } = ctx;
  if (!L.hat || L.hat === "none" || L.race === "mosskin") return;
  const [c0, c1] = L.hatC, n = L.B.head;
  const px = (x, y, c) => buf.px(x0 + x, y0 + y, c);
  const front = view === "f";
  switch (L.hat) {
    case "beret": for (let x = -1; x < n; x++) px(x, -1, x < 1 ? c1 : c0); for (let x = 0; x < n - 1; x++) px(x - 1, -2, c0); break;
    case "straw": for (let x = -2; x < n + 2; x++) px(x, 0, x < 0 || x >= n ? "#9a7a3a" : "#c8a85e"); for (let x = 0; x < n; x++) { px(x, -1, x === 1 ? "#6a3a2e" : "#d0b068"); px(x, -2, x > 0 && x < n - 1 ? "#d8b870" : 0); } break;
    case "hood": {
      const [h0, h1] = L.capeC;
      for (let x = 0; x < n; x++) { px(x, -1, h0); px(x, 0, h0); }
      for (let r = 0; r < n; r++) { px(-1, r, h1); if (front) px(n, r, h1); else if (r < n - 1) px(0, r, h0); }
      if (!front) px(1, 1, h1);
      break;
    }
    case "cap": for (let x = 0; x < n; x++) px(x, -1, c0); for (let x = 1; x < n - 1; x++) px(x, -2, c0); if (!front) { px(n, -1, c1); px(0, -3, "#d8d8c8"); px(-1, -4, "#d8d8c8"); } break;
    case "flower": px(front ? 0 : 1, -1, "#c86a88"); px(front ? 0 : 2, -2, "#e8a8b8"); break;
    case "headband": for (let x = 0; x < n; x++) px(x, 0, c0); if (!front) { px(-1, 1, c1); px(-2, 2, c1); } break;
  }
}

function drawItem(ctx) {
  const { buf, P, L, torsoTop, cx, lean, S } = ctx;
  const h = S.hF;
  const hx = cx + lean + 1 + h[0], hy = torsoTop + 1 + h[1];
  const a = P.itemA ?? -0.6, ca = Math.cos(a), sa = Math.sin(a);
  const seg = (len, c, from = 0) => { for (let i = from; i <= len; i++) buf.px(Math.round(hx + ca * i), Math.round(hy + sa * i), typeof c === "function" ? c(i) : c); };
  const at = (i, k = 0) => [Math.round(hx + ca * i - sa * k), Math.round(hy + sa * i + ca * k)];
  switch (P.item) {
    case "sword": seg(1, "#3e2a1c"); buf.px(...at(2, -1), "#8a7040"); buf.px(...at(2, 1), "#8a7040"); seg(11, (i) => (i === 11 ? "#eef4f8" : i > 7 ? "#c4d0d8" : "#8e9ca8"), 2); break;
    case "staff": seg(12, (i) => (i > 10 ? "#7ab8b0" : "#5a4030"), -4); break;
    case "rod": seg(18, (i) => (i < 4 ? "#3e2a1c" : "#7a6440")); break;
    case "axe": seg(8, "#5a4030", -1); { const [tx, ty] = at(8); buf.px(tx - sa, ty + ca, "#a0acb4"); buf.px(Math.round(tx - sa * 2), Math.round(ty + ca * 2), "#6e7a84"); buf.px(Math.round(tx + ca - sa), Math.round(ty + sa + ca), "#a0acb4"); } break;
    case "pickaxe": seg(8, "#5a4030", -1); for (let k = -3; k <= 3; k++) buf.px(...at(8, k), Math.abs(k) === 3 ? "#c8d0d6" : "#76828c"); break;
    case "ladle": seg(7, "#7a6440"); buf.px(...at(8), "#a8acb0"); buf.px(...at(8, 1), "#a8acb0"); break;
    case "lantern": buf.px(hx, hy + 1, "#3a2e24"); buf.rect(hx - 1, hy + 2, 3, 4, "#e8b44a"); buf.px(hx, hy + 3, "#fff0c0"); buf.px(hx - 1, hy + 2, "#5a4422"); buf.px(hx + 1, hy + 2, "#5a4422"); buf.px(hx, hy + 6, "#3a2e24"); break;
    case "umbrella": {
      for (let y = hy; y > ctx.headTop - 3; y--) buf.px(hx, y, "#2a2220");
      const top = ctx.headTop - 5, col = L.umbrellaC || "#7a3a44";
      for (let x = -7; x <= 7; x++) { const yy = top + Math.floor((x * x) / 14); buf.px(hx + x, yy, col); if (Math.abs(x) < 7) buf.px(hx + x, yy - 1, Math.abs(x) < 3 ? mix(col, "#ffffff", 0.2) : col); }
      break;
    }
    case "broom": seg(13, (i) => (i > 9 ? "#b8945a" : "#5a4030"), -4); break;
    case "can": buf.rect(hx, hy, 4, 3, "#56707e"); buf.px(hx + 4, hy - 1, "#56707e"); buf.px(hx + 5, hy - 2, "#7890a0"); break;
    case "book": buf.rect(hx - 1, hy - 1, 4, 3, "#6a2a2a"); buf.hline(hx, hx + 1, hy - 1, "#e0d6bc"); break;
    case "hammer": seg(6, "#5a4030", -1); for (let k = -1; k <= 1; k++) { buf.px(...at(6, k), "#5a6068"); buf.px(...at(7, k), "#3e444c"); } break;
    case "basket": buf.rect(hx - 1, hy, 5, 3, "#9a7040"); buf.px(hx - 1, hy - 1, "#6a4a28"); buf.px(hx + 3, hy - 1, "#6a4a28"); buf.px(hx + 1, hy, "#a83a3a"); break;
    case "cup": buf.px(hx, hy - 1, "#d0c8b8"); buf.px(hx + 1, hy - 1, "#d0c8b8"); buf.px(hx, hy - 2, "#d0c8b8"); break;
    case "flower": buf.px(hx, hy - 1, "#4a7a3a"); buf.px(hx, hy - 2, "#4a7a3a"); buf.px(hx, hy - 3, "#c86a88"); buf.px(hx + 1, hy - 3, "#e8a8b8"); break;
    case "letter": buf.rect(hx - 1, hy - 1, 4, 3, "#ddd2b6"); buf.px(hx + 1, hy, "#8a2a2a"); break;
    case "spear": seg(16, (i) => (i > 13 ? "#c8d0d6" : "#5a4030"), -5); break;
  }
}
