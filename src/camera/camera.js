// Side-scrolling camera: smooth follow with look-ahead in the direction of travel, vertical dead zone,
// area bounds, focus shots (show a place or an event first), shake and zoom. Kept gentle to avoid motion sickness.

import { W, H, clamp, damp, lerp } from "../core/util.js";

export class Camera {
  constructor() {
    this.x = 0; this.y = 0; this.zoom = 1; this.targetZoom = 1;
    this.look = 0;                     // look-ahead offset
    this.shakeT = 0; this.shakeA = 0; this.ox = 0; this.oy = 0;
    this.focus = null;                 // { x, y, t, hold, ease }
    this.bounds = { x0: 0, y0: 0, x1: W, y1: H };
    this.intensity = 1;                // settings: camera motion strength (0.3..1)
    this.interior = false;
  }
  setBounds(x0, y0, x1, y1) { this.bounds = { x0, y0, x1: Math.max(x1, x0 + W), y1: Math.max(y1, y0 + H) }; }
  viewW() { return W / this.zoom; }
  viewH() { return H / this.zoom; }
  snap(px, py) {
    this.look = 0;
    const [tx, ty] = this.desired(px, py, 0);
    this.x = tx; this.y = ty; this.clampToBounds();
  }
  desired(px, py, vx) {
    const vw = this.viewW(), vh = this.viewH();
    const ahead = this.interior ? 24 : 70;
    const look = clamp(vx / 140, -1, 1) * ahead * this.intensity;
    return [px - vw / 2 + this.look, py - vh * (this.interior ? 0.6 : 0.62)];
  }
  /** show a point for a while, then return. hold seconds; called by cutscenes and discoveries */
  show(x, y, hold = 1.6, speed = 1.6) { this.focus = { x, y, hold, t: 0, speed }; }
  shake(a = 2, t = 0.25) { if (this.intensity < 0.5) a *= 0.4; this.shakeA = Math.max(this.shakeA, a); this.shakeT = Math.max(this.shakeT, t); }
  update(dt, p) {
    const vx = p.vx || 0;
    // look-ahead eases toward the travel direction; faster travel shows more space ahead
    const targetLook = Math.abs(vx) > 20 ? Math.sign(vx) * Math.min(1, Math.abs(vx) / 150) * (this.interior ? 24 : 70) * this.intensity : this.look * 0.98;
    this.look = damp(this.look, targetLook, 1.6, dt);
    this.zoom = damp(this.zoom, this.targetZoom, 3, dt);
    let [tx, ty] = this.desired(p.x, p.y - 12, vx);
    // vertical: only follow when the player leaves a band, or lands (prevents bobbing on jumps)
    const vh = this.viewH();
    const bandTop = this.y + vh * 0.28, bandBot = this.y + vh * 0.72;
    const py = p.y - 12;
    let wantY = this.y;
    if (p.onGround || p.climbing || p.swimming) wantY = ty;
    else if (py < bandTop) wantY = py - vh * 0.28;
    else if (py > bandBot) wantY = py - vh * 0.72;
    if (this.focus) {
      const f = this.focus;
      f.t += dt;
      const k = f.t < f.hold ? 1 : Math.max(0, 1 - (f.t - f.hold) * f.speed);
      tx = lerp(tx, f.x - this.viewW() / 2, k);
      wantY = lerp(wantY, f.y - vh / 2, k);
      if (k <= 0) this.focus = null;
    }
    this.x = damp(this.x, tx, this.focus ? 2.2 : 5.5, dt);
    this.y = damp(this.y, wantY, p.onGround ? 4 : 6, dt);
    this.clampToBounds();
    // shake
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeA * Math.min(1, this.shakeT * 6);
      this.ox = (Math.random() * 2 - 1) * a; this.oy = (Math.random() * 2 - 1) * a;
      if (this.shakeT <= 0) { this.shakeA = 0; this.ox = this.oy = 0; }
    }
  }
  clampToBounds() {
    const b = this.bounds, vw = this.viewW(), vh = this.viewH();
    this.x = clamp(this.x, b.x0, b.x1 - vw);
    this.y = clamp(this.y, b.y0, b.y1 - vh);
  }
  get sx() { return Math.round(this.x + this.ox); }
  get sy() { return Math.round(this.y + this.oy); }
}
