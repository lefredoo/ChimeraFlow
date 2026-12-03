"""Generate ChimeraFlow logo assets from the source image.

Removes the near-white background of the source logo and exports:
- frontend/public/logo-full.png (icon + wordmark, transparent)
- frontend/public/logo-icon.png (icon only, square 512x512)
- frontend/public/favicon.ico (16/32/48)
- frontend/public/favicon-32.png
- frontend/public/apple-touch-icon.png (180x180)

The source JPEG is the repo-local copy .agents/tmp/logo-src.jpg
(from Gemini_Generated_Image_482ida482ida482i.jpg, 628x382).
"""

from pathlib import Path

from PIL import Image, ImageFilter

SOURCE = Path(__file__).resolve().parent.parent / ".agents" / "tmp" / "logo-src.jpg"
OUT_DIR = Path(__file__).resolve().parent.parent / "frontend" / "public"

# Icon band (content rows) and wordmark band detected with scripts/probe_logo.py.
ICON_BOX = (73, 0, 572, 263)  # left, upper, right, lower (exclusive lower)


def remove_background(img: Image.Image) -> Image.Image:
    """Set near-white pixels to transparent, with a feathered alpha edge."""
    rgba = img.convert("RGBA")
    src = rgba.convert("RGB")
    mask = Image.new("L", rgba.size, 0)
    mask_px = mask.load()
    src_px = src.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            r, g, b = src_px[x, y]
            mask_px[x, y] = 0 if (r > 230 and g > 230 and b > 230) else 255
    # Feather the mask edge (antialiasing against the removed background).
    mask = mask.filter(ImageFilter.GaussianBlur(1))
    rgba.putalpha(mask)
    return rgba


def square_pad(img: Image.Image, size: int, inner: int) -> Image.Image:
    """Scale img to fit `inner` px inside a transparent `size`x`size` canvas."""
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    scaled = img.copy()
    scaled.thumbnail((inner, inner), Image.LANCZOS)
    offset = ((size - scaled.width) // 2, (size - scaled.height) // 2)
    canvas.paste(scaled, offset, scaled)
    return canvas


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    full = remove_background(Image.open(SOURCE))
    full.save(OUT_DIR / "logo-full.png")

    icon = full.crop(ICON_BOX)
    icon_512 = square_pad(icon, 512, 448)
    icon_512.save(OUT_DIR / "logo-icon.png")

    favicon_src = icon_512.copy()
    favicon_src.save(
        OUT_DIR / "favicon.ico",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )
    favicon_src.resize((32, 32), Image.LANCZOS).save(OUT_DIR / "favicon-32.png")
    favicon_src.resize((180, 180), Image.LANCZOS).save(
        OUT_DIR / "apple-touch-icon.png"
    )

    for name in (
        "logo-full.png",
        "logo-icon.png",
        "favicon.ico",
        "favicon-32.png",
        "apple-touch-icon.png",
    ):
        path = OUT_DIR / name
        print(f"{name}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
