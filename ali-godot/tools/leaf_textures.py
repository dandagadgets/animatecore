"""Draw leaf-card textures (RGBA) for the trees: neem sprigs, ashoka leaves, date palm frond.
  python3 tools/leaf_textures.py assets/textures/trees
"""
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1]
SS = 2  # supersample

def leaflet(d, cx, cy, ang, ln, wd, col, vein):
    pts = []
    for k in range(25):
        t = k / 24
        r = math.sin(math.pi * t) ** 0.8 * wd * (1.0 - 0.25 * t)
        pts.append((t * ln, r))
    pts += [(x, -y) for x, y in reversed(pts)]
    ca, sa = math.cos(ang), math.sin(ang)
    poly = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]
    d.polygon(poly, fill=col)
    d.line([(cx, cy), (cx + ln * 0.9 * ca, cy + ln * 0.9 * sa)], fill=vein, width=max(1, int(wd * 0.12)))

def green(rng, base=(58, 96, 34), var=22):
    return tuple(max(0, min(255, int(c + rng.uniform(-var, var)))) for c in base) + (255,)

def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)

def neem(path, n=512, seed=1):
    rng = random.Random(seed)
    S = n * SS
    im = Image.new("RGBA", (S, S), (60, 90, 40, 0))
    d = ImageDraw.Draw(im)
    for leaf in range(16):
        # compound leaf: rachis from near the bottom centre, fanning out
        ang = -math.pi / 2 + rng.uniform(-0.85, 0.85)
        x0, y0 = S * 0.5 + rng.uniform(-0.06, 0.06) * S, S * 0.96
        ln = S * rng.uniform(0.5, 0.78)
        col = green(rng)
        rach = shade(col, 0.7)
        steps = 11
        for k in range(steps):
            t = 0.12 + 0.86 * k / steps
            px = x0 + math.cos(ang) * ln * t
            py = y0 + math.sin(ang) * ln * t
            size = S * 0.075 * (1.0 - 0.35 * t)
            for sd in (-1, 1):
                a2 = ang + sd * rng.uniform(0.9, 1.25)
                leaflet(d, px, py, a2, size * 1.6, size * 0.33, shade(col, rng.uniform(0.85, 1.15)), shade(col, 0.75))
        leaflet(d, x0 + math.cos(ang) * ln, y0 + math.sin(ang) * ln, ang, S * 0.07, S * 0.018, col, rach)
        d.line([(x0, y0), (x0 + math.cos(ang) * ln, y0 + math.sin(ang) * ln)], fill=rach, width=SS * 2)
    im = im.resize((n, n), Image.LANCZOS)
    im.save(path)

def ashoka(path, n=512, seed=2):
    rng = random.Random(seed)
    S = n * SS
    im = Image.new("RGBA", (S, S), (40, 80, 30, 0))
    d = ImageDraw.Draw(im)
    for k in range(26):
        x0 = S * rng.uniform(0.1, 0.9)
        y0 = S * rng.uniform(0.0, 0.25)
        ang = math.pi / 2 + rng.uniform(-0.35, 0.35)  # hanging down
        ln = S * rng.uniform(0.45, 0.7)
        wd = S * rng.uniform(0.035, 0.05)
        col = green(rng, (44, 92, 34), 18)
        # wavy edge: draw as several overlapping leaflets along the length
        leaflet(d, x0, y0, ang, ln, wd, col, shade(col, 0.72))
    im = im.resize((n, n), Image.LANCZOS)
    im.save(path)

def palm(path, w=256, h=1024, seed=3):
    rng = random.Random(seed)
    W, H = w * SS, h * SS
    im = Image.new("RGBA", (W, H), (70, 100, 50, 0))
    d = ImageDraw.Draw(im)
    cx = W / 2
    col = (78, 110, 52, 255)
    for k in range(70):
        t = k / 70
        y = H * (0.02 + 0.96 * t)
        ln = W * 0.48 * math.sin(math.pi * (0.15 + 0.85 * t)) ** 0.6
        for sd in (-1, 1):
            c = shade(col, rng.uniform(0.8, 1.15))
            a = math.pi / 2 + sd * (math.pi / 2 - 0.55)
            # leaflets angled towards the tip (up the texture)
            ang = -math.pi / 2 + sd * 1.05
            leaflet(d, cx, y, ang if sd > 0 else math.pi - (ang + math.pi), ln, W * 0.022, c, shade(c, 0.8))
    d.line([(cx, 0), (cx, H)], fill=(96, 98, 50, 255), width=SS * 5)
    im = im.resize((w, h), Image.LANCZOS)
    im.save(path)

os.makedirs(OUT, exist_ok=True)
neem(os.path.join(OUT, "neem_leaves.png"))
ashoka(os.path.join(OUT, "ashoka_leaves.png"))
palm(os.path.join(OUT, "palm_frond.png"))
print("ok")
