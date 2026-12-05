// Sprite sheets: bake a design's animations into one transparent sheet + metadata.
// Layout: CELL x CELL cells, COLS per row; each animation starts on a new row, facing right first, then facing left
// (painted separately, not mirrored, so light stays on the upper left). Cloth/hair chains are simulated through
// the animation (three passes for loops, so the last frame flows into the first).
//
// meta = { id, cell, anchor:[x,y], cols, anims: { name: { start, frames, fps, loop, mode, cycle, rows: { R: row, L: row } } } }

import { paint, skeleton } from "./body.js";
import { ANIMS, ANIM_VEL, ATTACKS, walkCycle, runCycle } from "./anims.js";
import { CELL, FX, FY } from "./rig.js";

export const COLS = 16;

function simChains(D, poses, dt, loop, vel) {
  const defs = [...(D.chains || []), ...(D.tail ? [D.tail] : [])];
  const out = poses.map(() => ({}));
  for (const def of defs) {
    const anchors = poses.map((P) => def.anchor(skeleton(D, P), D));
    const pts = [], prev = [];
    const a0 = anchors[0];
    for (let i = 0; i < def.n; i++) { const p = [a0[0] + Math.cos(def.rest) * def.seg * i, a0[1] + Math.sin(def.rest) * def.seg * i]; pts.push(p); prev.push([...p]); }
    const passes = loop ? 3 : 2, SUB = 4, h = dt / SUB;
    let time = 0;
    for (let pass = 0; pass < passes; pass++) {
      for (let f = 0; f < poses.length; f++) {
        const A = anchors[f], Ap = anchors[(f - 1 + poses.length) % poses.length];
        const settle = !loop && pass === 0;       // non-looping: hang still at the first pose, then play once
        for (let s = 1; s <= SUB; s++) {
          time += h;
          const k = settle ? 1 : s / SUB;
          const an = settle ? anchors[0] : [Ap[0] + (A[0] - Ap[0]) * k, Ap[1] + (A[1] - Ap[1]) * k];
          if (!settle && f === 0 && pass > 0 && !loop) { /* continuous */ }
          const V = settle ? [0, 0] : vel;
          const restA = def.rest + (def.wag ? Math.sin(time * 5) * def.wag : 0);
          for (let i = 1; i < def.n; i++) {
            const p = pts[i], q = prev[i];
            const vx = (p[0] - q[0]) * (1 - def.drag * h), vy = (p[1] - q[1]) * (1 - def.drag * h);
            q[0] = p[0]; q[1] = p[1];
            // forces: gravity, the air the body moves through, and a springy pull toward the hanging shape
            const restX = pts[i - 1][0] + Math.cos(restA) * def.seg, restY = pts[i - 1][1] + Math.sin(restA) * def.seg;
            const ax = -V[0] * 1.6 + (restX - p[0]) * def.stiff * 900;
            const ay = def.grav - V[1] * 1.6 + (restY - p[1]) * def.stiff * 900;
            p[0] += vx + ax * h * h; p[1] += vy + ay * h * h;
          }
          pts[0][0] = an[0]; pts[0][1] = an[1];
          for (let it = 0; it < 4; it++) for (let i = 1; i < def.n; i++) {
            const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, e = (d - def.seg) / d;
            if (i === 1) { b[0] -= dx * e; b[1] -= dy * e; }
            else { a[0] += dx * e * 0.5; a[1] += dy * e * 0.5; b[0] -= dx * e * 0.5; b[1] -= dy * e * 0.5; }
            // stay behind the body line for back chains, never sink below the ground
            if (def.layer === "back" && b[0] > an[0] + 1.2) b[0] = an[0] + 1.2;
            if (b[1] > -0.5) b[1] = -0.5;
          }
        }
        if (pass === passes - 1) out[f][def.id] = pts.map((p) => [p[0], p[1]]);
      }
    }
  }
  return out;
}

function rotateCell(d, quarter) {
  if (!quarter) return d;
  const out = new Uint32Array(d.length), cx = FX, cy = FY - 8;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const c = d[y * CELL + x];
    if (!c) continue;
    let rx = x - cx, ry = y - cy;
    for (let q = 0; q < quarter; q++) { const t = rx; rx = -ry; ry = t; }
    const nx = cx + rx, ny = cy + ry;
    if (nx >= 0 && ny >= 0 && nx < CELL && ny < CELL) out[ny * CELL + nx] = c;
  }
  return out;
}

/** bake animations (default: all) into { canvas, meta }; also usable without a DOM (returns raw frames) */
export function bakeSheet(D, names = Object.keys(ANIMS), opts = {}) {
  const meta = { id: D.id, cell: CELL, anchor: [FX, FY], cols: COLS, anims: {} };
  const frames = [];
  let row = 0;
  for (const name of names) {
    const def = ANIMS[name]; if (!def) continue;
    const [fn, n, fps0, loop, mode] = def;
    const cycle = mode === "walk" ? walkCycle(D) : mode === "run" ? runCycle(D) : mode === "climb" ? 16 : 0;
    const speed = mode === "walk" ? 38 * (D.gait?.speed ?? 1) : mode === "run" ? 108 : mode === "climb" ? 52 : 0;
    const durs = mode === "keys" ? ATTACKS[name].map((k) => k[0]) : null;   // per-frame hold times (ms)
    const fps = mode === "keys" ? Math.round((1000 * n) / durs.reduce((a, b) => a + b, 0)) : mode ? Math.round((speed / cycle) * n) : fps0;
    const poses = [];
    const armed = /^(attack|guard|skill)/.test(name);
    for (let i = 0; i < n; i++) {
      const P = fn(D, mode === "keys" ? i : loop ? i / n : n > 1 ? i / (n - 1) : 0);
      if (armed && !P.item) P.item = D.weapon || "sword";   // combat poses hold the equipped blade
      if (P.smear && poses.length) P.prev = poses[poses.length - 1];   // the smear is drawn from where the blade was
      poses.push(P);
    }
    const chains = simChains(D, poses, 1 / fps, loop, ANIM_VEL[name] || [0, 0]);
    const rowsUsed = Math.ceil(n / COLS);
    const rows = {};
    for (const face of [1, -1]) {
      rows[face > 0 ? "R" : "L"] = row;
      for (let i = 0; i < n; i++) {
        const C = paint(D, poses[i], face, chains[i]);
        const d = rotateCell(C.d, ((poses[i].spin || 0) * (face > 0 ? 1 : 3)) % 4);
        frames.push({ d, col: i % COLS, row: row + Math.floor(i / COLS) });
      }
      row += rowsUsed;
    }
    meta.anims[name] = { frames: n, fps, loop: !!loop, mode: mode || "time", cycle, rows, ...(durs ? { durs } : {}) };
  }
  meta.rows = row;
  if (opts.raw) return { frames, meta };
  const cv = document.createElement("canvas");
  cv.width = COLS * CELL; cv.height = Math.max(1, row) * CELL;
  const ctx = cv.getContext("2d");
  const img = ctx.createImageData(CELL, CELL), u32 = new Uint32Array(img.data.buffer);
  for (const f of frames) { u32.set(f.d); ctx.putImageData(img, f.col * CELL, f.row * CELL); }
  return { canvas: cv, meta };
}

/** which frame of an animation is showing `ms` after it started (honors per-frame hold times) */
export function frameAt(meta, anim, ms) {
  const a = meta.anims[anim];
  if (!a) return 0;
  if (!a.durs) { const f = Math.floor((ms / 1000) * a.fps); return a.loop ? f % a.frames : Math.min(a.frames - 1, f); }
  const total = a.durs.reduce((x, y) => x + y, 0);
  let t = a.loop ? ms % total : Math.min(ms, total - 1);
  for (let i = 0; i < a.durs.length; i++) { if (t < a.durs[i]) return i; t -= a.durs[i]; }
  return a.frames - 1;
}

/** draw one frame of a baked sheet at a world feet position (screen coords already applied) */
export function drawFrame(ctx, sheet, anim, frame, facing, sx, sy, alpha = 1) {
  const a = sheet.meta.anims[anim] || sheet.meta.anims.idle;
  const n = a.frames, i = ((frame % n) + n) % n;
  const row = a.rows[facing > 0 ? "R" : "L"] + Math.floor(i / COLS), col = i % COLS;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(sheet.canvas, col * CELL, row * CELL, CELL, CELL, Math.round(sx) - FX, Math.round(sy) - FY, CELL, CELL);
  if (alpha !== 1) ctx.globalAlpha = 1;
}
