#!/usr/bin/env python3
"""Generate build/icon.png (1024x1024): the original torlink icon
(baairon/torlink, MIT) — pixel terminal glyph (box + > + _) in the lavender
gradient on a #050409 rounded tile.
Run automatically in CI before packaging; locally: npm run icon (needs Pillow).
"""
import os
from PIL import Image, ImageDraw

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([40, 40, S - 40, S - 40], radius=210, fill=(5, 4, 9, 255))
d.rounded_rectangle([40, 40, S - 40, S - 40], radius=210,
                    outline=(255, 255, 255, 20), width=4)

# Glyph rects in original 24x22 units (from torlink's favicon path).
RECTS = [
    (4, 18, 20, 20), (2, 4, 4, 18), (20, 4, 22, 18), (4, 2, 20, 4),  # box
    (6, 10, 8, 12), (8, 12, 10, 14), (6, 14, 8, 16),                # >
    (12, 14, 16, 16),                                               # _
]
SCALE = 36
X0 = (S - 20 * SCALE) // 2 - 2 * SCALE
Y0 = (S - 18 * SCALE) // 2 - 2 * SCALE
TOP, BOTTOM = (250, 245, 255), (125, 93, 215)


def grad(y):
    t = max(0.0, min(1.0, (y - Y0) / (22 * SCALE)))
    return tuple(round(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)) + (255,)


for x1, y1, x2, y2 in RECTS:
    # Horizontal bands so the gradient flows through tall rects.
    for y in range(Y0 + y1 * SCALE, Y0 + y2 * SCALE, 8):
        d.rectangle([X0 + x1 * SCALE, y, X0 + x2 * SCALE - 1,
                     min(y + 8, Y0 + y2 * SCALE) - 1], fill=grad(y))

os.makedirs("build", exist_ok=True)
img.save("build/icon.png")
print("Wrote build/icon.png")
