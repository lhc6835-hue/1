"""Draws the launcher icons (adaptive foreground + legacy) into res/mipmap-*."""
import os
import sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
SS = 4  # supersampling


def symbol(d, cx, cy, r, w):
    """Crosshair target with a red 'record' dot."""
    white = (255, 255, 255, 255)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=white, width=w)
    g = r * 0.42
    ext = r * 1.32
    for (x1, y1, x2, y2) in [(cx, cy - ext, cx, cy - g), (cx, cy + g, cx, cy + ext),
                             (cx - ext, cy, cx - g, cy), (cx + g, cy, cx + ext, cy)]:
        d.line([x1, y1, x2, y2], fill=white, width=w)
        for (px, py) in [(x1, y1), (x2, y2)]:
            d.ellipse([px - w / 2, py - w / 2, px + w / 2, py + w / 2], fill=white)
    c = r * 0.2
    d.ellipse([cx - c, cy - c, cx + c, cy + c], fill=white)
    br = r * 0.36
    bx, by = cx + r * 0.78, cy - r * 0.78
    d.ellipse([bx - br - w * 0.6, by - br - w * 0.6, bx + br + w * 0.6, by + br + w * 0.6], fill=(84, 102, 240, 255))
    d.ellipse([bx - br, by - br, bx + br, by + br], fill=(255, 77, 94, 255))


def gradient(size):
    img = Image.new("RGBA", (size, size))
    a, b = (124, 92, 255), (79, 139, 255)
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)
    return img


def foreground(px):
    s = px * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    symbol(d, s / 2, s / 2, s * 0.2, max(2, int(s * 0.035)))
    return img.resize((px, px), Image.LANCZOS)


def legacy(px):
    s = px * SS
    bg = gradient(s)
    mask = Image.new("L", (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([s * 0.04, s * 0.04, s * 0.96, s * 0.96], radius=s * 0.24, fill=255)
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    symbol(d, s / 2, s / 2, s * 0.25, max(2, int(s * 0.05)))
    return img.resize((px, px), Image.LANCZOS)


for name, k in DENS.items():
    out = os.path.join(ROOT, "res", "mipmap-" + name)
    os.makedirs(out, exist_ok=True)
    foreground(int(108 * k)).save(os.path.join(out, "ic_fg.png"))
    legacy(int(48 * k)).save(os.path.join(out, "ic_launcher.png"))
if len(sys.argv) > 1:
    legacy(512).save(sys.argv[1])
print("icons done")
