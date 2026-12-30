#!/usr/bin/env python3
"""Generate Android launcher icons (ic_launcher, ic_launcher_round, ic_launcher_foreground)
from public/app-logo.png across all standard mipmap densities."""

from pathlib import Path
import sys

try:
    from PIL import Image, ImageDraw
except ImportError:
    print("Pillow is required. Install with: pip install pillow", file=sys.stderr)
    sys.exit(1)

SRC = Path("public/app-logo.png")
RES = Path("android/app/src/main/res")

if not SRC.exists():
    print(f"Source logo not found at {SRC}", file=sys.stderr)
    sys.exit(1)

SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

FOREGROUND_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}

logo = Image.open(SRC).convert("RGBA")
w, h = logo.size
side = min(w, h)
left = (w - side) // 2
top = (h - side) // 2
square = logo.crop((left, top, left + side, top + side))

for folder, size in SIZES.items():
    out_dir = RES / folder
    out_dir.mkdir(parents=True, exist_ok=True)

    # Standard square launcher icon
    resized = square.resize((size, size), Image.Resampling.LANCZOS)
    resized.save(out_dir / "ic_launcher.png", "PNG")

    # Circular ic_launcher_round icon
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    round_icon = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    round_icon.paste(resized, (0, 0), mask)
    round_icon.save(out_dir / "ic_launcher_round.png", "PNG")

# Adaptive icon foreground (centered with safe zone padding)
for folder, size in FOREGROUND_SIZES.items():
    out_dir = RES / folder
    out_dir.mkdir(parents=True, exist_ok=True)
    canvas = Image.new("RGBA", (size, size), (9, 13, 18, 255))
    inner = int(size * 0.72)
    fg = square.resize((inner, inner), Image.Resampling.LANCZOS)
    offset = (size - inner) // 2
    canvas.paste(fg, (offset, offset), fg)
    canvas.save(out_dir / "ic_launcher_foreground.png", "PNG")

# Adaptive icon background color matching Apex Run dark theme
values_dir = RES / "values"
values_dir.mkdir(parents=True, exist_ok=True)
bg_xml = values_dir / "ic_launcher_background.xml"
bg_xml.write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<resources>\n'
    '    <color name="ic_launcher_background">#090D12</color>\n'
    '</resources>\n',
    encoding="utf-8",
)

print("Generated Android ic_launcher & ic_launcher_round icons from public/app-logo.png")
