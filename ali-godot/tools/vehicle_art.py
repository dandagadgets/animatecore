"""Paint Pakistani truck-art panels and number plates for the vehicles (original artwork).
  python3 tools/vehicle_art.py assets/textures/vehicles
"""
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
URDU = os.path.join(HERE, "..", "assets", "fonts", "NotoNastaliqUrdu-Bold.woff2")
LATIN = os.path.join(HERE, "..", "assets", "fonts", "Baloo2-ExtraBold.woff2")
PAL = ["#e6007e", "#ffcc00", "#00a19a", "#ff6a00", "#2b59c3", "#d7263d", "#7ac943", "#ffffff", "#8e2c8e"]
SLOGANS = ["ماں کی دعا", "دیکھ مگر پیار سے", "پھر ملیں گے", "علی", "جل نہ دوست", "سفر خیر"]
SS = 2

def rosette(d, cx, cy, r, petals, cols):
    for k in range(petals):
        a = 2 * math.pi * k / petals
        px, py = cx + math.cos(a) * r * 0.55, cy + math.sin(a) * r * 0.55
        d.ellipse([px - r * 0.45, py - r * 0.45, px + r * 0.45, py + r * 0.45], fill=cols[0], outline=cols[2], width=max(1, int(r * 0.06)))
    d.ellipse([cx - r * 0.38, cy - r * 0.38, cx + r * 0.38, cy + r * 0.38], fill=cols[1], outline=cols[2], width=max(1, int(r * 0.06)))
    d.ellipse([cx - r * 0.15, cy - r * 0.15, cx + r * 0.15, cy + r * 0.15], fill=cols[2])

def leaf(d, cx, cy, ang, ln, wd, col, edge):
    pts = []
    for k in range(21):
        t = k / 20
        pts.append((t * ln, math.sin(math.pi * t) * wd))
    pts += [(x, -y) for x, y in reversed(pts)]
    ca, sa = math.cos(ang), math.sin(ang)
    d.polygon([(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts], fill=col, outline=edge)

def border(d, x0, y0, x1, y1, rng, h):
    # stacked colour bands with a row of triangles and dots
    y = y0
    for k in range(3):
        d.rectangle([x0, y, x1, y + h * 0.18], fill=PAL[(k * 3 + rng.randint(0, 8)) % len(PAL)])
        y += h * 0.18
    w = h * 0.55
    x = x0
    i = 0
    while x < x1:
        d.polygon([(x, y + h * 0.45), (x + w / 2, y), (x + w, y + h * 0.45)], fill=PAL[i % len(PAL)], outline="#111111")
        x += w; i += 1
    x = x0 + w / 2
    while x < x1:
        d.ellipse([x - h * 0.06, y + h * 0.3, x + h * 0.06, y + h * 0.42], fill="#ffffff")
        x += w

def mirror_tiles(d, x0, y0, x1, y1, rng):
    # little mirror / chamak patti tiles
    s = (y1 - y0)
    x = x0
    while x < x1:
        c = rng.choice(PAL)
        d.polygon([(x + s / 2, y0), (x + s, y0 + s / 2), (x + s / 2, y1), (x, y0 + s / 2)], fill=c, outline="#fff8dc")
        d.polygon([(x + s / 2, y0 + s * 0.3), (x + s * 0.7, y0 + s / 2), (x + s / 2, y1 - s * 0.3), (x + s * 0.3, y0 + s / 2)], fill="#e8f4ff")
        x += s

def panel(path, seed, bg, w=1024, h=512, text=True):
    rng = random.Random(seed)
    W, H = w * SS, h * SS
    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)
    border(d, 0, 0, W, H * 0.12, rng, H * 0.12)
    mirror_tiles(d, 0, H * 0.86, W, H, rng)
    # vines and rosettes
    for k in range(7):
        cx = W * (0.07 + 0.86 * k / 6) + rng.uniform(-20, 20)
        cy = H * rng.uniform(0.52, 0.72)
        for j in range(5):
            a = rng.uniform(0, 2 * math.pi)
            leaf(d, cx, cy, a, H * 0.13, H * 0.035, "#1f8f3a" if j % 2 else "#7ac943", "#0b3d12")
        cols = rng.sample(PAL, 3)
        rosette(d, cx, cy, H * rng.uniform(0.08, 0.12), rng.choice([6, 8, 10]), cols)
    for k in range(18):
        cx, cy = W * rng.random(), H * rng.uniform(0.42, 0.82)
        r = H * rng.uniform(0.015, 0.03)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=rng.choice(PAL), outline="#111111")
    if text:
        try:
            f = ImageFont.truetype(URDU, int(H * 0.15))
            s = rng.choice(SLOGANS)
            tw = d.textlength(s, font=f, direction="rtl", language="ur")
            bx0, bx1 = W / 2 - tw / 2 - H * 0.06, W / 2 + tw / 2 + H * 0.06
            d.rounded_rectangle([bx0, H * 0.15, bx1, H * 0.4], radius=H * 0.05, fill="#111111", outline="#ffcc00", width=SS * 3)
            d.text((W / 2, H * 0.27), s, font=f, fill="#ffcc00", anchor="mm", direction="rtl", language="ur")
        except Exception as e:
            print("text skipped:", e)
    im = im.resize((w, h), Image.LANCZOS)
    im.save(path)

def plate(path, text="ALI 786"):  # made-up plate, not a real registration
    W, H = 512 * SS, 128 * SS
    im = Image.new("RGB", (W, H), "#f4f4ee")
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W * 0.16, H], fill="#0b6b2e")
    d.rectangle([0, 0, W - 1, H - 1], outline="#111111", width=SS * 6)
    f = ImageFont.truetype(LATIN, int(H * 0.72))
    d.text((W * 0.58, H * 0.56), text, font=f, fill="#111111", anchor="mm")
    im.resize((512, 128), Image.LANCZOS).save(path)

# crown, doors and tailgate (2:1) and the long cargo sides (4:1), drawn at high resolution so they stay sharp
for k, bg in enumerate(["#ffcc00", "#e6007e", "#ff6a00"]):
    panel(os.path.join(OUT, "truck_art_%d.png" % k), k + 1, bg, 2048, 1024)
    panel(os.path.join(OUT, "truck_side_%d.png" % k), k + 11, bg, 2048, 512)
panel(os.path.join(OUT, "rickshaw_art.png"), 4, "#111111", 1024, 256, text=False)
plate(os.path.join(OUT, "plate.png"))
print("ok")
