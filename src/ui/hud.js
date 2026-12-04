// On-screen UI at 480x270: interaction prompt, dialogue box, toasts, clock, area banner, fades, title and pause.
// Panels are dark, slightly green-tinted glass with a thin warm rim, so they sit with the forest palette.
import { W, H, clamp } from "../core/util.js";
import { text, wrap, lineH, measure } from "./text.js";
import { dateLabel, timeName } from "../time/clock.js";

const C = { bg: "rgba(10,16,14,0.86)", rim: "#6a5a3a", rimLit: "#a8905a", ink: "#ece4cf", dim: "#a8a08a", name: "#e2c27a", key: "#1a1410", keyBg: "#d8c8a0" };

export function panel(ctx, x, y, w, h) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = C.bg; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = C.rim; ctx.fillRect(x + 1, y, w - 2, 1); ctx.fillRect(x + 1, y + h - 1, w - 2, 1); ctx.fillRect(x, y + 1, 1, h - 2); ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
  ctx.fillStyle = C.rimLit; ctx.fillRect(x + 2, y, Math.min(14, w - 4), 1);
}
function keyCap(ctx, label, x, y) {
  const w = Math.max(9, measure(ctx, label, "small") + 4);
  ctx.fillStyle = C.keyBg; ctx.fillRect(x, y, w, 10); ctx.fillStyle = "#8a7a56"; ctx.fillRect(x, y + 10, w, 1);
  text(ctx, label, x + w / 2, y, C.key, "small", null, "center");
  return w;
}

export class HUD {
  constructor(g) { this.g = g; this.toasts = []; this.banner = null; this.fade = 0; this.fadeTo = 0; }
  toast(msg) { this.toasts.push({ msg, t: 0 }); if (this.toasts.length > 4) this.toasts.shift(); }
  showBanner(name, sub) { this.banner = { name, sub, t: 0 }; }
  update(dt) {
    for (const t of this.toasts) t.t += dt;
    this.toasts = this.toasts.filter((t) => t.t < 3.2);
    if (this.banner && !this.g.dialogue) { this.banner.t += dt; if (this.banner.t > 3.6) this.banner = null; }
    this.fade += clamp(this.fadeTo - this.fade, -dt * 3, dt * 3);
  }
  /** "[E] 말 걸기" above whatever the player would interact with */
  prompt(ctx, target, cam) {
    if (!target) return;
    const label = this.g.input.label("interact");
    const s = target.verb, w = measure(ctx, s, "small") + measure(ctx, label, "small") + 14;
    const x = Math.round(target.x - cam.x - w / 2), y = Math.round(target.y - cam.y - (target.h || 34) - 16);
    panel(ctx, x, y, w, 14);
    const kw = keyCap(ctx, label, x + 3, y + 2);
    text(ctx, s, x + 6 + kw, y + 2, C.ink, "small", null);
  }
  dialogue(ctx, d) {
    if (!d || d.done) return;
    // the box moves to the top when the speakers stand where it would cover them
    const pl = this.g.player, feet = pl ? pl.y - this.g.camView.y : 0;
    const x = 20, w = W - 40, h = 62, y = feet > H - h - 14 ? 30 : H - h - 8;
    if (d.line) {
      panel(ctx, x, y, w, h);
      if (d.line.name && !d.line.narration) {
        const nw = measure(ctx, d.line.name, "bold") + 12;
        panel(ctx, x + 8, y - 10, nw, 15);
        text(ctx, d.line.name, x + 14, y - 8, d.line.who === "p" ? "#9ad0c0" : C.name, "bold");
      }
      const shown = d.line.text.slice(0, Math.floor(d.shown));
      const lines = wrap(ctx, shown, w - 24, "body");
      lines.slice(0, 3).forEach((l, i) => text(ctx, l, x + 12, y + 10 + i * (lineH("body") + 2), d.line.narration ? C.dim : C.ink));
      if (d.shown >= d.line.text.length && Math.sin(performance.now() / 180) > -0.3) { ctx.fillStyle = C.rimLit; ctx.fillRect(x + w - 14, y + h - 10, 5, 1); ctx.fillRect(x + w - 13, y + h - 9, 3, 1); ctx.fillRect(x + w - 12, y + h - 8, 1, 1); }
    }
    if (d.choice) {
      const lh = lineH("body") + 4, cw = Math.max(...d.choice.map((c) => measure(ctx, c[0], "body"))) + 30, ch = d.choice.length * lh + 10;
      const cx = W - cw - 20, cy = y < H / 2 ? y + h + 6 : H - ch - 8;
      panel(ctx, cx, cy, cw, ch);
      d.choice.forEach((c, i) => {
        const sel = i === d.sel;
        if (sel) { ctx.fillStyle = "rgba(226,194,122,0.14)"; ctx.fillRect(cx + 3, cy + 5 + i * lh - 1, cw - 6, lh); ctx.fillStyle = C.name; ctx.fillRect(cx + 8, cy + 5 + i * lh + 5, 3, 3); }
        text(ctx, c[0], cx + 16, cy + 5 + i * lh, sel ? C.ink : C.dim, "body");
      });
    }
  }
  clock(ctx) {
    const s = this.g.state, hr = s.time / 60, hh = Math.floor(hr), mm = Math.floor((s.time % 60) / 10) * 10;
    const str = `${dateLabel(s.day)} · ${timeName(hr)} ${hh}:${String(mm).padStart(2, "0")}`;
    const w = measure(ctx, str, "small") + 12;
    panel(ctx, W - w - 6, 6, w, 14);
    text(ctx, str, W - w, 8, C.ink, "small", null);
  }
  draw(ctx) {
    const g = this.g, cam = g.camView;
    if (!g.dialogue && !g.menu && g.target) this.prompt(ctx, g.target, cam);
    if (g.mode === "play") this.clock(ctx);
    this.toasts.forEach((t, i) => {
      const a = clamp(Math.min(t.t * 4, (3.2 - t.t) * 2));
      ctx.globalAlpha = a;
      const w = measure(ctx, t.msg, "body") + 16;
      panel(ctx, (W - w) / 2, 26 + i * 18, w, 16);
      text(ctx, t.msg, W / 2, 28 + i * 18, C.ink, "body", null, "center");
      ctx.globalAlpha = 1;
    });
    if (this.banner && !g.dialogue) {
      const b = this.banner, a = clamp(Math.min(b.t * 1.5, (3.6 - b.t) * 1.5));
      ctx.globalAlpha = a;
      const w = measure(ctx, b.name, "bold") + 40;
      ctx.fillStyle = "rgba(10,16,14,0.5)"; ctx.fillRect((W - w) / 2, 48, w, 30);
      ctx.fillStyle = C.rimLit; ctx.fillRect((W - w) / 2 + 10, 49, w - 20, 1); ctx.fillRect((W - w) / 2 + 10, 77, w - 20, 1);
      text(ctx, b.name, W / 2, 52, C.ink, "bold", "#0a0c0b", "center");
      if (b.sub) text(ctx, b.sub, W / 2, 65, C.dim, "small", "#0a0c0b", "center");
      ctx.globalAlpha = 1;
    }
    this.dialogue(ctx, g.dialogue);
    if (g.menu) this.menu(ctx, g.menu);
    if (this.fade > 0.001) { ctx.fillStyle = `rgba(4,6,5,${this.fade})`; ctx.fillRect(0, 0, W, H); }
  }
  /** title screen and pause menu share one list style */
  menu(ctx, m) {
    if (m.kind === "title") {
      ctx.fillStyle = "rgba(6,10,9,0.55)"; ctx.fillRect(0, 0, W, H);
      text(ctx, "ELENDIR", W / 2, 70, "#e8dcb8", "bold", "#0a0c0b", "center");
      text(ctx, "엘렌디르 · 이끼의 약속", W / 2, 86, C.dim, "small", "#0a0c0b", "center");
    } else { ctx.fillStyle = "rgba(6,10,9,0.5)"; ctx.fillRect(0, 0, W, H); }
    const lh = lineH("body") + 6, w = 140, h = m.items.length * lh + 12, x = (W - w) / 2, y = m.kind === "title" ? 120 : (H - h) / 2;
    panel(ctx, x, y, w, h);
    m.items.forEach((it, i) => {
      const sel = i === m.sel, off = it.disabled;
      if (sel) { ctx.fillStyle = "rgba(226,194,122,0.14)"; ctx.fillRect(x + 3, y + 6 + i * lh - 2, w - 6, lh); }
      text(ctx, it.label, W / 2, y + 6 + i * lh, off ? "#5e5a50" : sel ? C.ink : C.dim, "body", null, "center");
    });
    if (m.note) text(ctx, m.note, W / 2, y + h + 6, C.dim, "small", "#0a0c0b", "center");
  }
}
