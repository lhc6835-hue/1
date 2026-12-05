// Animation library: every animation is a pose function of phase t (0..1), authored as key motions, not as
// shifted copies of one frame. Locomotion is distance-driven: the game advances walk/run by the distance the body
// actually moved divided by the cycle length, so a planted foot moves backward exactly as fast as the ground.
//
// Pose fields (model space, px, y down, origin on the ground under the hips, +x = toward the face):
//   hip [x,y]  lean (rad, + forward)  twist (shoulder counter-rotation)  breath (chest rise, px)
//   footN/footF [x, y, angle]  sole targets for the near/far leg (angle + = heel up)
//   armN/armF [shoulder, elbow]  FK angles, 0 = hanging, + = forward
//   head {tilt, dx, dy}  face {blink, mouth}  item, itemA (item angle, 0 = up), itemHand, itemBehind
//   wing (0..1) for fae, skirtSwing, spin (quarter turns, applied when baking)

const TAU = Math.PI * 2;
const sm = (x) => x * x * (3 - 2 * x);
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const seg = (t, a, b) => cl((t - a) / (b - a));
const mixn = (a, b, t) => a + (b - a) * t;
const ease = { out: (t) => 1 - (1 - t) * (1 - t), in: (t) => t * t, io: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2), back: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2 };

export function hipH(D) { return D.body.thigh + D.body.shin + D.body.ankle - 0.8; }
export function basePose(D) {
  return { hip: [0, -hipH(D)], lean: 0.03, twist: 0, breath: 0, footN: [1.4, 0, 0], footF: [-1.2, 0, 0], armN: [0.06, -0.12], armF: [-0.05, -0.16], head: { tilt: 0, dx: 0, dy: 0 }, face: {} };
}
// keyed blend between poses: keys = [[t, pose], ...] (poses partially specified on top of base)
function keyed(D, keys, t, e = sm) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++;
  const [ta, A] = keys[i], [tb, Bp] = keys[Math.min(i + 1, keys.length - 1)];
  const k = tb > ta ? e(cl((t - ta) / (tb - ta))) : 0;
  return blend(D, A, Bp, k);
}
function blend(D, A, Bp, k) {
  const base = basePose(D), a = { ...base, ...A }, b = { ...base, ...Bp };
  const L = (x, y) => (Array.isArray(x) ? x.map((v, i) => mixn(v, y[i] ?? v, k)) : typeof x === "number" ? mixn(x, y ?? x, k) : x);
  const out = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === "head" || key === "face") out[key] = { ...a[key], ...(k > 0.5 ? b[key] : {}) , tilt: mixn(a[key]?.tilt || 0, b[key]?.tilt || 0, k), dx: mixn(a[key]?.dx || 0, b[key]?.dx || 0, k), dy: mixn(a[key]?.dy || 0, b[key]?.dy || 0, k) };
    else if (typeof a[key] === "number" || Array.isArray(a[key])) out[key] = L(a[key], b[key]);
    else out[key] = k > 0.5 ? b[key] ?? a[key] : a[key] ?? b[key];
  }
  return out;
}
const H = (D, dy = 0, dx = 0) => [dx, -hipH(D) + dy];

// ---------------------------------------------------------------- locomotion
export function walkCycle(D) { return (D.body.thigh + D.body.shin) * 1.8 * (D.gait?.stride ?? 1); }
function walkLeg(D, q, S, lift) {
  if (q < 0.5) {
    const u = q / 0.5, x = S / 2 - u * S;
    let a = 0, y = 0;
    if (u < 0.14) a = -0.32 * (1 - u / 0.14);                    // heel strike: toe up
    if (u > 0.7) { a = ((u - 0.7) / 0.3) * 0.55; y = -Math.sin(a) * 2.4; } // heel peels off, ankle rises
    return [x, y, a];
  }
  const u = (q - 0.5) / 0.5;
  const x = -S / 2 + S * ease.io(u);
  const y = -lift * Math.sin(Math.PI * cl(u * 1.12)) - (u < 0.25 ? 1.2 * (1 - u / 0.25) : 0);
  const a = u < 0.4 ? 0.5 * (1 - u / 0.4) : -0.22 * seg(u, 0.75, 1);
  return [x, y, a];
}
function walk(D, t) {
  const g = D.gait || {}, C = walkCycle(D), S = C / 2, lift = (g.lift ?? 2.6);
  const P = basePose(D);
  P.footN = walkLeg(D, t % 1, S, lift); P.footF = walkLeg(D, (t + 0.5) % 1, S, lift);
  const c = Math.cos(TAU * t), s2 = Math.abs(Math.sin(TAU * t));
  P.hip = H(D, 0.55 - s2 * (g.bob ?? 1.0) + (g.plod ? (1 - s2) * 0.5 : 0), Math.sin(TAU * t * 2) * 0.15);
  P.lean = (g.lean ?? 0.07) + s2 * 0.02;
  P.twist = c * 0.7 * (g.twist ?? 1);
  const sw = (g.arm ?? 0.48);
  P.armN = [-sw * c + (g.armsBack ? -0.25 : 0), -0.18 - Math.max(0, -c) * 0.42 * sw * 2];
  P.armF = [sw * c + (g.armsBack ? -0.25 : 0), -0.18 - Math.max(0, c) * 0.42 * sw * 2];
  P.head = { tilt: -s2 * 0.03 + (g.headDown ? 0.15 : 0), dy: s2 > 0.6 ? 0 : 0, dx: 0 };
  P.skirtSwing = c * 1.2;
  P.wing = 0.4 + 0.2 * Math.sin(TAU * t * 2);
  return P;
}
export function runCycle(D) { return (D.body.thigh + D.body.shin) * 3.1 * (D.gait?.stride ?? 1); }
function runLeg(D, q, C) {
  const st = 0.36, half = C * st / 2;
  if (q < st) {
    const u = q / st;
    let a = u < 0.15 ? -0.2 : u > 0.6 ? (u - 0.6) * 1.6 : 0;
    return [half - u * half * 2, a > 0 ? -Math.sin(a) * 2.4 : 0, a];
  }
  const u = (q - st) / (1 - st);
  // heel kicks up behind, then the knee drives forward and the foot reaches for the next contact
  const x = -half - 3.5 * Math.sin(Math.PI * cl(u * 1.6)) * (1 - u) + (half * 2 + 1) * ease.io(seg(u, 0.18, 1));
  const y = -(7.5 * Math.sin(Math.PI * cl(u * 1.25)) + (u < 0.5 ? 2.5 * Math.sin(Math.PI * u * 2) : 0));
  const a = u < 0.5 ? 0.9 * Math.sin(Math.PI * u * 2) : -0.25 * seg(u, 0.8, 1);
  return [x, y, a];
}
function run(D, t) {
  const C = runCycle(D), P = basePose(D);
  P.footN = runLeg(D, t % 1, C); P.footF = runLeg(D, (t + 0.5) % 1, C);
  const ph = (t % 0.5) / 0.5;                                    // each step: stance (low) then flight (high)
  P.hip = H(D, ph < 0.36 ? 1.6 * Math.sin(Math.PI * ph / 0.36) - 0.3 : -0.9 * Math.sin(Math.PI * (ph - 0.36) / 0.64) - 0.3, 0.8);
  P.lean = (D.gait?.runLean ?? 0.3) + 0.04 * Math.sin(TAU * t * 2);
  const c = Math.cos(TAU * t);
  P.twist = c * 1.1;
  P.armN = [-0.95 * c - 0.1, -1.45 + 0.25 * c];
  P.armF = [0.95 * c - 0.1, -1.45 - 0.25 * c];
  P.head = { tilt: -0.12, dx: 0.3, dy: 0 };
  P.skirtSwing = c * 2;
  P.wing = 0.3 + 0.3 * Math.sin(TAU * t * 2);
  return P;
}

// ---------------------------------------------------------------- standing life
function idle(D, t) {
  // two breaths per loop (inhale quicker than exhale, a held moment), one slow weight shift, small head drift
  const P = basePose(D), g = D.gait || {};
  const b = (t * 2) % 1;
  const breath = b < 0.35 ? sm(b / 0.35) : b < 0.45 ? 1 : 1 - sm((b - 0.45) / 0.55);
  P.breath = breath * (g.breath ?? 0.9);
  const w = Math.sin(TAU * t);
  P.hip = H(D, 0.3 + Math.max(0, -w) * 0.4, w * 0.45);
  P.footN = [1.6, 0, 0]; P.footF = [-1.4, 0, 0];
  P.lean = (g.lean ?? 0.04) + breath * -0.015 + (g.hunch ?? 0);
  P.armN = [0.07 + breath * 0.04 + (g.armsBack ? -0.3 : 0), -0.14 - breath * 0.05 + (g.armsBack ? -0.3 : 0)];
  P.armF = [-0.04 + breath * 0.03 + (g.armsBack ? -0.3 : 0), -0.18 + (g.armsBack ? -0.3 : 0)];
  P.head = { tilt: Math.sin(TAU * t + 1.2) * 0.04 + (g.headDown ? 0.18 : 0) - breath * 0.02, dx: 0, dy: 0 };
  P.face = { blink: (t > 0.31 && t < 0.335) || (t > 0.82 && t < 0.845) };
  P.wing = 0.5 + 0.08 * Math.sin(TAU * t * 4);
  return P;
}

// ---------------------------------------------------------------- air
const air = (D, P, kneeN, kneeF, reachN = 0, reachF = 0) => {
  P.footN = [P.hip[0] + 1.5 + reachN, P.hip[1] + hipH(D) - kneeN, 0.25];
  P.footF = [P.hip[0] - 1.8 + reachF, P.hip[1] + hipH(D) - kneeF, 0.45];
  return P;
};
function prejump(D, t) { const P = basePose(D); const k = ease.out(t); P.hip = H(D, 3.2 * k, 0.5 * k); P.lean = 0.05 + 0.3 * k; P.armN = [-0.4 - 0.5 * k, -0.4]; P.armF = [-0.5 - 0.5 * k, -0.4]; P.head = { tilt: 0.1 * k }; P.footN = [1.8, 0, 0]; P.footF = [-1.6, 0, 0.3 * k]; return P; }
function rise(D, t) { const P = basePose(D); P.hip = H(D, -1.2); P.lean = 0.12; air(D, P, 4.5 + Math.sin(t * TAU) * 0.3, 1.2, 1.2, -1.5); P.armN = [1.75, -0.25]; P.armF = [-0.8, -0.6]; P.head = { tilt: -0.12 }; P.wing = 0.1; return P; }
function apex(D, t) { const P = basePose(D); P.hip = H(D, -1); P.lean = 0.08; air(D, P, 5.5, 4, 1.4, -0.6); P.armN = [1.9, -0.3]; P.armF = [-1.1, -0.4]; P.head = { tilt: 0.02 }; P.wing = 0.6; return P; }
function fall(D, t) { const s = Math.sin(t * TAU); const P = basePose(D); P.hip = H(D, -0.8); P.lean = 0.02; air(D, P, 2.2 + s * 0.6, 3.6 - s * 0.6, 1.2, -1); P.armN = [2.05 + s * 0.12, -0.05]; P.armF = [-2.0 - s * 0.12, -0.25]; P.head = { tilt: 0.1 }; P.wing = 0.85 + 0.15 * s; return P; }
function land(D, t) { const P = basePose(D); const k = t < 0.25 ? ease.out(t / 0.25) : 1 - ease.io((t - 0.25) / 0.75); P.hip = H(D, 3.6 * k, 0.4 * k); P.lean = 0.05 + 0.32 * k; P.footN = [2, 0, 0]; P.footF = [-1.8, 0, 0]; P.armN = [0.6 * k, -0.6 * k]; P.armF = [0.4 * k, -0.4 * k]; P.head = { tilt: 0.12 * k }; return P; }
function glide(D, t) { const s = Math.sin(t * TAU); const P = basePose(D); P.hip = H(D, -0.6); P.lean = 0.22; air(D, P, 1.2, 1.8, 0.2, -1.4); P.armN = [2.2 + s * 0.05, -0.3]; P.armF = [2.0 - s * 0.05, -0.3]; P.head = { tilt: -0.05 }; P.wing = 0.9; return P; }

// ---------------------------------------------------------------- combat (sword)
// Timed key frames, not evenly spaced in-betweens. Each strike reads as: a held anticipation (weight back, body
// coiled, blade cocked BEHIND the body) -> one smear frame where the hips and the step lead and the blade trails ->
// contact -> a held follow-through past the target -> recovery to guard. Hips lead the shoulder, the shoulder
// leads the arm, the arm leads the blade. The three hits of the combo travel different arcs:
//   1. descending diagonal cut (high-back -> low-front), step in with the front foot
//   2. rising backhand (low -> high-front), the body extends up onto the toes
//   3. lunging thrust (coil low, then the whole body behind a straight line), long hold
// frame = [ms, pose]; a pose may set smear: "arc" | "line" (drawn from the previous frame's blade).
const GUARD = { lean: 0.06, hipDy: 1.2, hipDx: 0, armN: [0.9, -1.1], armF: [0.2, -0.9], itemA: 0.9, footN: [3, 0, 0], footF: [-2.6, 0, 0] };
function pose(D, k) {
  const P = basePose(D);
  const g = { ...GUARD, ...k };
  P.hip = H(D, g.hipDy, g.hipDx);
  for (const key of ["lean", "twist", "armN", "armF", "itemA", "footN", "footF", "head", "gleam", "smear", "itemBehind", "breath"]) if (g[key] !== undefined) P[key] = g[key];
  return P;
}
export const ATTACKS = {
  attack1: [
    [90, {}],                                                                                                         // guard
    [170, { hipDy: 1.6, hipDx: -1.0, lean: -0.12, twist: -0.9, armN: [3.5, -0.9], armF: [0.7, -0.6], itemA: -2.0, itemBehind: "body", footN: [3.2, 0, 0], footF: [-2.8, 0, 0], head: { tilt: -0.06 } }], // cocked high behind the shoulder
    [40, { hipDy: 2.0, hipDx: 1.2, lean: 0.18, twist: 0.4, armN: [2.4, -0.4], armF: [-0.2, -0.6], itemA: 0.9, footN: [5.6, -0.6, -0.2], footF: [-2.8, 0, 0.15], smear: "arc" }], // hips + step lead, blade trails
    [60, { hipDy: 2.6, hipDx: 2.0, lean: 0.34, twist: 0.9, armN: [1.3, -0.1], armF: [-0.8, -0.5], itemA: 2.2, footN: [6.0, 0, 0], footF: [-2.6, 0, 0.35], head: { tilt: 0.12 }, smear: "arc", gleam: 1 }], // contact
    [150, { hipDy: 2.8, hipDx: 2.1, lean: 0.38, twist: 1.0, armN: [0.5, -0.2], armF: [-1.0, -0.5], itemA: 2.85, footN: [6.0, 0, 0], footF: [-2.6, 0, 0.4], head: { tilt: 0.14 } }], // follow-through, held
    [100, { hipDy: 2.0, hipDx: 1.4, lean: 0.22, twist: 0.5, armN: [0.6, -0.6], armF: [-0.4, -0.6], itemA: 2.2, footN: [5.0, 0, 0], footF: [-2.4, 0, 0.1] }],
    [90, { hipDx: 0.6, footN: [3.8, 0, 0], footF: [-2.4, 0, 0] }],                                                     // back to guard
  ],
  attack2: [
    [70, { hipDy: 2.6, hipDx: 1.6, lean: 0.32, twist: 0.8, armN: [0.5, -0.3], armF: [-0.9, -0.5], itemA: 2.8, footN: [5.0, 0, 0], footF: [-2.6, 0, 0.3] }], // picks up from the low finish
    [120, { hipDy: 3.0, hipDx: 0.8, lean: 0.24, twist: 1.1, armN: [-0.2, -0.9], armF: [-0.2, -0.6], itemA: -2.6, itemBehind: "body", footN: [5.0, 0, 0], footF: [-2.8, 0, 0.2], head: { tilt: 0.1 } }], // blade swept low and back
    [40, { hipDy: 1.2, hipDx: 1.6, lean: 0.0, twist: 0.2, armN: [1.4, -0.3], armF: [-0.6, -0.5], itemA: 1.5, footN: [5.0, 0, 0], footF: [-2.4, -0.4, 0.4] }],
    [60, { hipDy: -0.4, hipDx: 2.0, lean: -0.1, twist: -0.6, armN: [2.7, -0.1], armF: [-0.7, -0.5], itemA: 0.35, footN: [5.0, 0, 0], footF: [-2.2, -0.8, 0.6], head: { tilt: -0.14 }, smear: "arc", gleam: 1 }], // up on the toes
    [140, { hipDy: -0.5, hipDx: 2.0, lean: -0.14, twist: -0.8, armN: [3.05, -0.15], armF: [-0.7, -0.5], itemA: -0.15, footN: [5.0, 0, 0], footF: [-2.2, -0.8, 0.6], head: { tilt: -0.16 } }],
    [110, { hipDy: 1.0, hipDx: 1.4, lean: 0.02, twist: -0.2, armN: [2.0, -0.6], armF: [-0.4, -0.6], itemA: 0.5, footN: [4.4, 0, 0], footF: [-2.4, 0, 0] }],
    [90, { hipDx: 0.6, footN: [3.8, 0, 0], footF: [-2.4, 0, 0] }],
  ],
  attack3: [
    [80, {}],
    [230, { hipDy: 4.0, hipDx: -1.6, lean: 0.12, twist: -1.0, armN: [-0.5, -1.7], armF: [1.4, -0.4], itemA: 1.57, footN: [3.4, 0, 0], footF: [-3.4, 0, 0], head: { tilt: 0.12 } }], // coil: blade drawn back level at the hip, free hand aims
    [40, { hipDy: 3.0, hipDx: 2.2, lean: 0.36, twist: 0.4, armN: [0.9, -0.6], armF: [0.2, -0.6], itemA: 1.57, footN: [7.6, -1.0, -0.2], footF: [-3.6, 0, 0.3], smear: "line" }],
    [70, { hipDy: 3.4, hipDx: 3.6, lean: 0.46, twist: 1.0, armN: [1.62, -0.02], armF: [-1.3, -0.3], itemA: 1.57, footN: [8.6, 0, 0], footF: [-3.6, 0, 0.6], head: { tilt: 0.1 }, gleam: 1 }], // full extension
    [200, { hipDy: 3.5, hipDx: 3.7, lean: 0.47, twist: 1.0, armN: [1.62, -0.02], armF: [-1.35, -0.3], itemA: 1.57, footN: [8.6, 0, 0], footF: [-3.6, 0, 0.6], head: { tilt: 0.1 } }], // held
    [130, { hipDy: 2.4, hipDx: 2.0, lean: 0.24, twist: 0.4, armN: [1.0, -0.6], armF: [-0.4, -0.6], itemA: 1.3, footN: [6.0, 0, 0], footF: [-3.0, 0, 0.2] }],
    [110, { hipDx: 0.8, footN: [4.0, 0, 0], footF: [-2.6, 0, 0] }],
  ],
};
const keyedAttack = (name) => (D, i) => pose(D, ATTACKS[name][i][1]);
const attack1 = keyedAttack("attack1"), attack2 = keyedAttack("attack2"), attack3 = keyedAttack("attack3");
function guard(D, t) { const P = basePose(D); P.hip = H(D, 1.8, -0.4); P.lean = -0.02; P.footN = [2.8, 0, 0]; P.footF = [-2.8, 0, 0]; P.armN = [1.1, -1.4]; P.armF = [0.8, -1.3]; P.itemA = 0.25 + Math.sin(t * TAU) * 0.02; P.head = { tilt: 0.05 }; return P; }
function roll(D, t) { const P = basePose(D); P.hip = H(D, 7.5, 0); P.lean = 0.9; P.footN = [3, -3.5, 0.6]; P.footF = [1.8, -2.8, 0.6]; P.armN = [1.2, -1.6]; P.armF = [1.4, -1.6]; P.head = { tilt: 0.4 }; P.spin = Math.floor(t * 4); return P; }
function hurt(D, t) {
  return keyed(D, [
    [0, { lean: -0.32, hip: H(D, 1.5, -1.6), armN: [0.9, -0.3], armF: [1.2, -0.2], head: { tilt: -0.3 }, footN: [2.4, 0, -0.2], footF: [-1.6, 0, 0], face: { blink: 1, mouth: 1 } }],
    [0.4, { lean: -0.22, hip: H(D, 2, -1.2), armN: [0.6, -0.6], armF: [0.8, -0.5], head: { tilt: -0.15 }, footN: [2.2, 0, -0.1], footF: [-1.8, 0, 0], face: { blink: 1 } }],
    [1, { lean: 0.05, hip: H(D, 0.8, 0), armN: [0.15, -0.3], armF: [0, -0.3], head: { tilt: 0.05 }, footN: [1.6, 0, 0], footF: [-1.4, 0, 0] }],
  ], t);
}
function death(D, t) {
  // a stagger, knees give, a breath on the knees, then the body folds forward onto the ground
  const h = hipH(D);
  return keyed(D, [
    [0, { lean: -0.3, hip: H(D, 1, -1.5), armN: [0.8, -0.4], armF: [1, -0.3], head: { tilt: -0.3 }, footN: [2, 0, 0], footF: [-1.6, 0, 0], face: { blink: 1 } }],
    [0.25, { lean: -0.1, hip: H(D, 3, -0.6), armN: [0.3, -0.3], armF: [0.4, -0.2], head: { tilt: -0.1 }, footN: [2.2, 0, 0], footF: [-2, 0, 0.4], face: { blink: 1 } }],
    [0.5, { lean: 0.25, hip: [0, -(h * 0.5)], armN: [0.2, -0.1], armF: [0.1, -0.1], head: { tilt: 0.35 }, footN: [-3, 0, 1.4], footF: [-4, 0, 1.4], face: { blink: 1 } }],
    [0.62, { lean: 0.3, hip: [0, -(h * 0.5)], armN: [0.3, -0.1], armF: [0.2, -0.1], head: { tilt: 0.45 }, footN: [-3, 0, 1.4], footF: [-4, 0, 1.4], face: { blink: 1 } }],
    [1, { lean: 1.48, hip: [-2, -3], armN: [1.7, 0], armF: [1.5, 0], head: { tilt: 0.1 }, footN: [-12, 0, 1.5], footF: [-12.5, -0.5, 1.5], face: { blink: 1 } }],
  ], t);
}

// ---------------------------------------------------------------- interaction and life
function interact(D, t) {
  const k = t < 0.5 ? ease.out(t / 0.5) : 1 - ease.io((t - 0.5) / 0.5) * 0.4;
  const P = basePose(D); P.lean = 0.04 + 0.12 * k; P.hip = H(D, 0.6 * k, 0.4 * k); P.armN = [0.2 + 1.15 * k, -0.25 - 0.3 * k]; P.head = { tilt: 0.12 * k }; return P;
}
function talk(D, t) {
  const P = idle(D, t * 0.5), s = Math.sin(t * TAU), s2 = Math.sin(t * TAU * 2 + 1);
  P.armN = [0.35 + 0.2 * s, -1.0 - 0.25 * s2]; P.head = { tilt: 0.04 * s2, dx: 0, dy: 0 }; P.face = { mouth: (Math.floor(t * 8) % 3) !== 0 }; return P;
}
function gather(D, t) {
  return keyed(D, [
    [0, {}],
    [0.3, { hip: H(D, 6, 1), lean: 0.62, footN: [3, 0, 0], footF: [-2.2, 0, 0.5], armN: [0.9, -0.2], armF: [0.3, -0.4], head: { tilt: 0.3 } }],
    [0.55, { hip: H(D, 6.5, 1), lean: 0.66, footN: [3, 0, 0], footF: [-2.2, 0, 0.5], armN: [0.75, -0.1], armF: [0.5, -0.4], head: { tilt: 0.35 } }],
    [0.75, { hip: H(D, 3, 0.6), lean: 0.3, footN: [2.6, 0, 0], footF: [-2, 0, 0.2], armN: [0.8, -1.2], armF: [0.2, -0.4], head: { tilt: 0.1 } }],
    [1, {}],
  ], t);
}
const swing2h = (D, t, item) => keyed(D, [
  [0, { lean: -0.05, armN: [3.2, -0.6], armF: [3.0, -0.7], itemA: -1.6, item, hip: H(D, 0.6), footN: [2.4, 0, 0], footF: [-2.2, 0, 0] }],
  [0.45, { lean: -0.1, armN: [3.4, -0.8], armF: [3.2, -0.8], itemA: -2.1, item, hip: H(D, 0.8), footN: [2.4, 0, 0], footF: [-2.2, 0, 0] }],
  [0.62, { lean: 0.42, armN: [0.9, -0.1], armF: [0.8, -0.2], itemA: 2.4, item, hip: H(D, 2.6, 0.8), footN: [2.6, 0, 0], footF: [-2.2, 0, 0.2] }],
  [0.8, { lean: 0.38, armN: [0.85, -0.15], armF: [0.75, -0.2], itemA: 2.5, item, hip: H(D, 2.4, 0.8), footN: [2.6, 0, 0], footF: [-2.2, 0, 0.2] }],
  [1, { lean: -0.05, armN: [3.2, -0.6], armF: [3.0, -0.7], itemA: -1.6, item, hip: H(D, 0.6), footN: [2.4, 0, 0], footF: [-2.2, 0, 0] }],
], t);
function climb(D, t) {
  const P = basePose(D), s = Math.sin(t * TAU), c = Math.cos(t * TAU);
  P.lean = 0.05; P.hip = H(D, 1.5, -1);
  P.armN = [2.55 + 0.25 * s, -0.7 - 0.3 * s]; P.armF = [2.55 - 0.25 * s, -0.7 + 0.3 * s];
  P.footN = [1.8, -3 - 3 * Math.max(0, -s), 0.1]; P.footF = [1.8, -3 - 3 * Math.max(0, s), 0.1];
  P.head = { tilt: -0.15 }; P.itemNone = true; return P;
}
function swim(D, t) {
  const P = basePose(D), s = Math.sin(t * TAU), c = Math.cos(t * TAU);
  P.lean = 0.95; P.hip = H(D, 2, -2);
  P.armN = [1.8 + 1.1 * s, -0.4]; P.armF = [1.8 - 1.1 * s, -0.4];
  P.footN = [-9, -10 + 2 * s, 1.3]; P.footF = [-9.5, -10 - 2 * s, 1.3];
  P.head = { tilt: -0.75 }; return P;
}
function skill(D, t) {
  return keyed(D, [
    [0, { item: "memorylantern", armN: [0.6, -0.4] }],
    [0.35, { item: "memorylantern", armN: [2.7, -0.1], lean: -0.1, hip: H(D, -0.5), head: { tilt: -0.3 } }],
    [0.75, { item: "memorylantern", armN: [2.8, -0.1], lean: -0.12, hip: H(D, -0.6), head: { tilt: -0.35 } }],
    [1, { item: "memorylantern", armN: [0.6, -0.4] }],
  ], t);
}
function fishcast(D, t) {
  return keyed(D, [
    [0, { item: "rod", itemA: 0.5, armN: [0.9, -1.0], noLine: true }],
    [0.4, { item: "rod", itemA: -1.2, armN: [2.9, -0.9], lean: -0.12, hip: H(D, 0.6, -0.6), noLine: true }],
    [0.65, { item: "rod", itemA: 1.2, armN: [1.4, -0.3], lean: 0.2, hip: H(D, 1, 0.6), noLine: true }],
    [1, { item: "rod", itemA: 0.9, armN: [1.0, -0.8], lean: 0.08, noLine: true }],
  ], t, (x) => x);
}
function fishwait(D, t) { const P = idle(D, t); P.item = "rod"; P.itemA = 0.85 + Math.sin(t * TAU * 2) * 0.03; P.armN = [1.0, -0.8]; P.armF = [0.7, -0.9]; P.noLine = true; return P; }
function reel(D, t) { const P = basePose(D); const s = Math.sin(t * TAU); P.item = "rod"; P.itemA = 0.35 + s * 0.1; P.armN = [1.2 + s * 0.1, -1.3]; P.armF = [0.9, -1.0 + s * 0.3]; P.lean = -0.15; P.hip = H(D, 1.5, -0.8); P.footN = [2.6, 0, 0]; P.footF = [-2.4, 0, 0]; P.noLine = true; return P; }
function sit(D, t) {
  const P = idle(D, t), h = hipH(D);
  P.hip = [0, -(D.seatH ?? 7.5)]; P.lean = (D.gait?.sitLean ?? 0.02);
  P.footN = [D.body.thigh * 0.95, 0, 0]; P.footF = [D.body.thigh * 0.8, 0, 0];
  P.armN = [0.5, -0.9]; P.armF = [0.4, -0.8]; return P;
}
function lie(D, t) { const P = idle(D, t); P.lean = 1.5; P.hip = [-2, -2.5]; P.footN = [-14, -1.5, 1.5]; P.footF = [-14.5, -2, 1.5]; P.armN = [1.5, 0]; P.armF = [1.5, 0]; P.face = { blink: true }; P.breath *= 0.6; return P; }
function wave(D, t) { const P = idle(D, t * 0.5); const s = Math.sin(t * TAU * 2); P.armN = [2.7, -0.4 - 0.45 * s]; P.head = { tilt: -0.08 }; P.face = { mouth: 1 }; return P; }
function celebrate(D, t) { const P = basePose(D); const k = Math.sin(t * Math.PI); P.hip = H(D, -k * 3); if (k > 0.3) { P.footN = [1.4, -k * 3, 0.4]; P.footF = [-1.2, -k * 3, 0.4]; } P.armN = [2.9, -0.2]; P.armF = [2.7, -0.3]; P.head = { tilt: -0.2 }; P.face = { mouth: 1 }; return P; }
function eat(D, t) { const P = idle(D, t); const s = (Math.sin(t * TAU * 2) + 1) / 2; P.armN = [0.6 + s * 0.9, -2.2 + s * 0.2]; P.item = "cup"; P.head = { tilt: 0.06 - s * 0.05 }; P.face = { mouth: s > 0.7 }; return P; }
function read(D, t) { const P = idle(D, t); P.item = "book"; P.armN = [0.7, -1.5]; P.armF = [0.6, -1.4]; P.head = { tilt: 0.28 + Math.sin(t * TAU) * 0.03 }; return P; }
function write(D, t) { const P = idle(D, t); P.item = "quill"; P.itemA = 1.0; const s = Math.sin(t * TAU * 6); P.armN = [0.9 + s * 0.05, -1.25]; P.armF = [0.7, -1.4]; P.lean = 0.18; P.head = { tilt: 0.35 }; return P; }
function think(D, t) { const P = idle(D, t); P.armN = [0.9, -2.2]; P.armF = [0.4, -1.3]; P.head = { tilt: -0.12 + Math.sin(t * TAU) * 0.03 }; return P; }
function lookAround(D, t) {
  const P = idle(D, t);
  const k = t < 0.2 ? sm(t / 0.2) : t < 0.5 ? 1 : t < 0.7 ? 1 - sm((t - 0.5) / 0.2) * 2 : t < 0.85 ? -1 : -1 + sm((t - 0.85) / 0.15);
  P.head = { tilt: -0.1 * Math.abs(k), dx: k * 0.6, dy: 0 }; return P;
}
function strap(D, t) { const P = idle(D, t); const k = Math.sin(t * Math.PI); P.armN = [0.2 + 2.0 * k, -1.6 * k]; P.head = { tilt: 0.15 * k }; P.twist = 0.4 * k; return P; }
function stretch(D, t) { const P = idle(D, t); const k = Math.sin(t * Math.PI); P.armN = [3.0 * k, -0.3]; P.armF = [2.9 * k, -0.3]; P.lean = -0.12 * k; P.hip = H(D, -0.4 * k); P.head = { tilt: -0.25 * k }; P.face = { blink: k > 0.6, mouth: k > 0.6 }; return P; }
function beckon(D, t) { const P = idle(D, t); const s = Math.sin(t * TAU * 2); P.armN = [1.2, -1.2 - 0.4 * s]; P.lean = 0.08; P.head = { tilt: 0.05 }; P.face = { mouth: 1 }; return P; }
function arrange(D, t) { const P = idle(D, t); const s = Math.sin(t * TAU); P.lean = 0.22 + 0.05 * s; P.armN = [1.1 + 0.2 * s, -0.8]; P.armF = [0.9 - 0.2 * s, -0.7]; P.head = { tilt: 0.3 }; return P; }
function cross(D, t) { const P = idle(D, t); P.armN = [0.7, -2.2]; P.armF = [0.6, -2.1]; P.lean = -0.04; return P; }
function hammer(D, t) { const P = idle(D, t * 0.5); const k = t < 0.55 ? sm(t / 0.55) : 1 - ease.in((t - 0.55) / 0.45); P.item = "hammer"; P.armN = [0.4 + 1.9 * k, -0.9 - 0.4 * k]; P.itemA = 1.6 - 2.2 * k; P.lean = 0.2; P.head = { tilt: 0.3 }; return P; }
function stir(D, t) { const P = idle(D, t); const s = Math.sin(t * TAU * 2), c = Math.cos(t * TAU * 2); P.item = "ladle"; P.itemA = 2.7; P.armN = [0.9 + 0.15 * s, -0.7 + 0.2 * c]; P.lean = 0.16; P.head = { tilt: 0.25 }; return P; }
function wipe(D, t) { const P = idle(D, t); const s = Math.sin(t * TAU * 2); P.armN = [1.0 + 0.25 * s, -0.6]; P.lean = 0.2; P.head = { tilt: 0.25 }; return P; }
function cough(D, t) { const P = idle(D, t); const k = Math.max(0, Math.sin(t * TAU * 3)) * (t < 0.6 ? 1 : 0); P.lean = P.lean + 0.25 * k; P.armN = [1.3, -2.0]; P.head = { tilt: 0.2 * k }; P.face = { blink: k > 0.5, mouth: k > 0.3 }; return P; }
function sniff(D, t) { const P = idle(D, t); const k = Math.sin(t * Math.PI); P.head = { tilt: -0.2 * k, dx: 0.6 * k, dy: 0 }; P.lean = 0.1 * k; return P; }
function earflick(D, t) { const P = idle(D, t); P.earFlick = Math.floor(t * 6) % 2; return P; }
function pray(D, t) { const P = idle(D, t); P.armN = [0.9, -2.1]; P.armF = [0.85, -2.1]; P.head = { tilt: 0.25 }; P.face = { blink: true }; return P; }
function tinker(D, t) { const P = idle(D, t); const s = Math.sin(t * TAU * 3); P.item = "tool"; P.itemA = 1.2 + 0.2 * s; P.armN = [1.0 + 0.05 * s, -1.1]; P.armF = [0.9, -1.3]; P.lean = 0.2; P.head = { tilt: 0.3 }; return P; }
function hop(D, t) { const P = idle(D, t); const k = Math.max(0, Math.sin(t * TAU * 2)); P.hip = H(D, -k * 2.4); P.footN = [1.4, -k * 2.4, 0.3 * k]; P.footF = [-1.2, -k * 2.4, 0.3 * k]; P.armN = [0.3 + k * 0.5, -0.6]; P.armF = [0.3 + k * 0.4, -0.6]; return P; }
function kick(D, t) { const P = idle(D, t); const k = Math.sin(t * Math.PI); P.footN = [1.4 + 4 * k, -2 * k, -0.3 * k]; P.armN = [-0.4 * k, -0.2]; P.armF = [0.4 * k, -0.2]; P.head = { tilt: 0.25 }; return P; }
function chop(D, t) { return swing2h(D, t, "axe"); }
function mine(D, t) { return swing2h(D, t, "pickaxe"); }

// name -> [fn, frames, fps, loop, mode]   mode "dist": frames advance with distance (cycle px from the design)
export const ANIMS = {
  idle: [idle, 48, 10, true], walk: [walk, 16, 0, true, "walk"], run: [run, 12, 0, true, "run"],
  prejump: [prejump, 3, 24, false], rise: [rise, 2, 8, true], apex: [apex, 2, 10, true], fall: [fall, 4, 10, true], land: [land, 5, 20, false], glide: [glide, 4, 8, true],
  attack1: [attack1, 7, 0, false, "keys"], attack2: [attack2, 7, 0, false, "keys"], attack3: [attack3, 7, 0, false, "keys"], guard: [guard, 2, 4, true], roll: [roll, 8, 22, false],
  hurt: [hurt, 4, 14, false], death: [death, 12, 10, false],
  interact: [interact, 6, 12, false], talk: [talk, 12, 8, true], gather: [gather, 9, 12, false], chop: [chop, 9, 12, true], mine: [mine, 9, 12, true],
  climb: [climb, 8, 0, true, "climb"], swim: [swim, 8, 8, true], skill: [skill, 8, 12, false],
  fishcast: [fishcast, 7, 12, false], fishwait: [fishwait, 24, 6, true], reel: [reel, 4, 12, true],
  sit: [sit, 24, 6, true], lie: [lie, 24, 5, true], wave: [wave, 8, 10, true], celebrate: [celebrate, 8, 12, false], eat: [eat, 16, 8, true],
  read: [read, 24, 6, true], write: [write, 16, 8, true], think: [think, 24, 6, true], look: [lookAround, 24, 8, false], strap: [strap, 12, 10, false], stretch: [stretch, 14, 9, false],
  beckon: [beckon, 12, 10, true], arrange: [arrange, 16, 8, true], cross: [cross, 24, 6, true], hammer: [hammer, 10, 12, true], stir: [stir, 16, 8, true], wipe: [wipe, 16, 8, true],
  cough: [cough, 16, 10, false], sniff: [sniff, 12, 8, false], earflick: [earflick, 6, 12, false], pray: [pray, 24, 6, true], tinker: [tinker, 16, 10, true], hop: [hop, 12, 10, true], kick: [kick, 10, 12, false],
};
// how far the body travels per frame of a baked animation, used to push cloth (model px/s)
export const ANIM_VEL = { walk: [38, 0], run: [108, 0], rise: [40, -260], apex: [40, 0], fall: [40, 220], glide: [90, 30], roll: [175, 0], swim: [40, 0], climb: [0, -40], attack3: [60, 0], land: [0, 0] };
