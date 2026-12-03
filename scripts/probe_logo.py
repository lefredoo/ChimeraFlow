from PIL import Image

im = Image.open("C:/Users/Fredy/Downloads/Gemini_Generated_Image_482ida482ida482i.jpg").convert("RGB")
w, h = im.size
px = im.load()
bands = []
s = None
for y in range(h):
    has = any(
        not (px[x, y][0] > 230 and px[x, y][1] > 230 and px[x, y][2] > 230)
        for x in range(0, w, 2)
    )
    if has and s is None:
        s = y
    elif not has and s is not None:
        bands.append((s, y - 1))
        s = None
if s is not None:
    bands.append((s, h - 1))
print("size", (w, h))
print("bands", bands)
# horizontal extent of first band
b0 = bands[0]
xs = [x for x in range(w) if any(not (px[x, y][0] > 230 and px[x, y][1] > 230 and px[x, y][2] > 230) for y in range(b0[0], b0[1] + 1, 2))]
print("icon x range", min(xs), max(xs))
