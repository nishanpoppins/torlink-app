#!/usr/bin/env python3
"""Generate build/icon.png (1024x1024) in the original torlink brand identity:
near-black purple (#0a0810) rounded square, pixel alien (👾) in the lavender
gradient (#faf5ff -> #a78bfa -> #7d5dd7), sprout-green (#5ae87a) eyes.
Run automatically in CI before packaging; locally: npm run icon (needs Pillow).
"""
import os
from PIL import Image, ImageDraw

S = 1024
img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# Rounded-square background + hairline border, like the original splash.
d.rounded_rectangle([40, 40, S - 40, S - 40], radius=210, fill=(10, 8, 16, 255))
d.rounded_rectangle([40, 40, S - 40, S - 40], radius=210, outline=(45, 43, 49, 255), width=4)

# Pixel alien, 11 x 8 grid.
ALIEN = [
    "..X.....X..",
    "...X...X...",
    "..XXXXXXX..",
    ".XX.XXX.XX.",
    "XXXXXXXXXXX",
    "X.XXXXXXX.X",
    "X.X.....X.X",
    "...XX.XX...",
]
# Lavender gradient ramp, top (near-white) to bottom (deep purple).
RAMP = [(250, 245, 255), (230, 207, 254), (216, 180, 254), (196, 164, 252),
        (167, 139, 250), (147, 117, 233), (133, 96, 222), (125, 93, 215)]
SPROUT = (90, 232, 122, 255)

cell = 62
grid_w = cell * len(ALIEN[0])
grid_h = cell * len(ALIEN)
x0 = (S - grid_w) // 2
y0 = (S - grid_h) // 2 + 30

for row, line in enumerate(ALIEN):
    color = RAMP[row] + (255,)
    for col, ch in enumerate(line):
        if ch == "X":
            x, y = x0 + col * cell, y0 + row * cell
            d.rectangle([x, y, x + cell - 4, y + cell - 4], fill=color)

# Sprout-green eyes (the two gaps in row 3).
for col in (3, 7):
    x, y = x0 + col * cell, y0 + 3 * cell
    d.rectangle([x + 10, y + 10, x + cell - 14, y + cell - 14], fill=SPROUT)

# Little green sprout above the alien, like the one over the logo's "i".
sx, sy = S // 2, y0 - 78
d.line([(sx, sy + 46), (sx, sy + 8)], fill=SPROUT, width=13)
d.ellipse([sx - 52, sy - 26, sx - 2, sy + 16], fill=SPROUT)
d.ellipse([sx + 2, sy - 26, sx + 52, sy + 16], fill=SPROUT)

os.makedirs("build", exist_ok=True)
img.save("build/icon.png")
print("Wrote build/icon.png")
