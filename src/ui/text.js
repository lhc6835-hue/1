// Pixel text: Galmuri (OFL, assets/fonts) at its native pixel sizes, so Korean stays crisp at 480x270.
// "body" = Galmuri11 at 12px (11px glyphs), "small" = Galmuri9 at 10px.

const FONTS = { body: ["Galmuri11", "12px", 13], small: ["Galmuri9", "10px", 11], bold: ["Galmuri11B", "12px", 13] };
let ready = false;

export async function loadFonts(base = "") {
  if (ready || typeof FontFace === "undefined") return;
  const list = [["Galmuri11", "assets/fonts/Galmuri11.woff2"], ["Galmuri9", "assets/fonts/Galmuri9.woff2"], ["Galmuri11B", "assets/fonts/Galmuri11-Bold.woff2"]];
  await Promise.all(list.map(async ([name, url]) => { try { const f = new FontFace(name, `url(${base}${url})`); await f.load(); document.fonts.add(f); } catch (e) { console.warn("font", name, e); } }));
  ready = true;
}

export const lineH = (font = "body") => FONTS[font][2];
function setFont(ctx, font) { const [fam, size] = FONTS[font]; ctx.font = `${size} "${fam}", monospace`; ctx.textBaseline = "top"; }
export function measure(ctx, s, font = "body") { setFont(ctx, font); return Math.ceil(ctx.measureText(s).width); }

/** draw text with an optional 1px drop shadow; returns width */
export function text(ctx, s, x, y, color = "#e8e2d0", font = "body", shadow = "#0c0f0e", align = "left") {
  setFont(ctx, font);
  const w = Math.ceil(ctx.measureText(s).width);
  const ox = align === "center" ? -Math.round(w / 2) : align === "right" ? -w : 0;
  if (shadow) { ctx.fillStyle = shadow; ctx.fillText(s, Math.round(x + ox), Math.round(y + 1)); }
  ctx.fillStyle = color; ctx.fillText(s, Math.round(x + ox), Math.round(y));
  return w;
}

/** wrap Korean/English text to a width: breaks at spaces, and inside long words if it must */
export function wrap(ctx, s, maxW, font = "body") {
  setFont(ctx, font);
  const out = [];
  for (const para of String(s).split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const t = line ? line + " " + word : word;
      if (ctx.measureText(t).width <= maxW) { line = t; continue; }
      if (line) out.push(line);
      line = "";
      let w = "";
      for (const ch of word) { if (ctx.measureText(w + ch).width > maxW && w) { out.push(w); w = ""; } w += ch; }
      line = w;
    }
    out.push(line);
  }
  return out;
}
