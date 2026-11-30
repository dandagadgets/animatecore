"""Redraw the shop-sign atlas at 4x resolution with properly shaped Urdu (same 4 x 8 layout as the web version).
  python3 tools/sign_atlas.py assets/textures/sign_atlas.png
"""
import sys, os
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
URDU = os.path.join(HERE, "..", "assets", "fonts", "NotoNastaliqUrdu-Bold.woff2")
LATIN = os.path.join(HERE, "..", "assets", "fonts", "Baloo2-ExtraBold.woff2")
SIGNS = [
    ['تنور', 'TANDOOR', '#d7263d'], ['چائے', 'CHAI', '#00a19a'], ['درزی', 'DARZI', '#2b59c3'], ['مٹھائی', 'SWEETS', '#e6007e'],
    ['کباب', 'KABAB HOUSE', '#ff6a00'], ['لسی', 'LASSI', '#7ac943'], ['حلوہ پوری', 'HALWA PURI', '#ffb000'], ['بریانی', 'BIRYANI', '#8e2c8e'],
    ['جلیبی', 'JALEBI', '#ff8c1a'], ['پان', 'PAAN SHOP', '#0f7b3e'], ['کپڑا ہاؤس', 'CLOTH HOUSE', '#c2185b'], ['جوس', 'JUICE CORNER', '#f9a825'],
    ['موبائل', 'MOBILE SHOP', '#1565c0'], ['دواخانہ', 'PHARMACY', '#2e7d32'], ['جنرل سٹور', 'GENERAL STORE', '#6d4c41'], ['نان چنے', 'NAAN CHANAY', '#e65100'],
    ['انارکلی بازار', 'ANARKALI BAZAAR', '#01411c'], ['دہلی دروازہ', 'DELHI GATE', '#8d3b2b'], ['بھاٹی دروازہ', 'BHATI GATE', '#8d3b2b'], ['لوہاری دروازہ', 'LOHARI GATE', '#8d3b2b'],
    ['رکشہ سٹینڈ', 'RICKSHAW STAND', '#ffcc00'], ['علی کا گھر', 'ALI KA GHAR', '#00a19a'], ['شاہی قلعہ', 'SHAHI QILA', '#8d3b2b'], ['مینار پاکستان', 'MINAR-E-PAKISTAN', '#01411c'],
    ['بادشاہی مسجد', 'BADSHAHI MASJID', '#8d3b2b'], ['کشمیری دروازہ', 'KASHMIRI GATE', '#8d3b2b'], ['پکوڑے', 'PAKORAY', '#ff6a00'], ['گول گپے', 'GOL GAPPAY', '#e6007e'],
    ['ٹائر شاپ', 'TYRE SHOP', '#37474f'], ['بیکری', 'BAKERY', '#a1887f'], ['نہر', 'CANAL ROAD', '#01411c'], ['ہیئر کٹ', 'HAIR SALON', '#5e35b1'],
]
CW, CH = 1024, 384  # 4 x the web cell (256 x 96)
im = Image.new("RGB", (CW * 4, CH * 8), "#222222")
d = ImageDraw.Draw(im)

def fit(font_path, text, max_w, max_h, start, **kw):
    size = start
    while size > 10:
        f = ImageFont.truetype(font_path, size)
        l, t, r, b = d.textbbox((0, 0), text, font=f, **kw)
        if r - l <= max_w and b - t <= max_h:
            return f, (l, t, r, b)
        size -= 4
    return ImageFont.truetype(font_path, 10), (0, 0, 0, 0)

for i, (ur, en, bg) in enumerate(SIGNS):
    X, Y = (i % 4) * CW, (i // 4) * CH
    d.rectangle([X, Y, X + CW - 1, Y + CH - 1], fill=bg)
    d.rectangle([X + 16, Y + 14, X + CW - 17, Y + 24], fill="#ffffff")
    d.rectangle([X + 16, Y + CH - 25, X + CW - 17, Y + CH - 15], fill="#ffffff")
    light = bg in ("#ffcc00", "#f9a825", "#ffb000")
    ink = "#1a1a1a" if light else "#ffffff"
    # Urdu in the top 62 %, English in its own band below: no overlap
    fu, bu = fit(URDU, ur, CW - 120, int(CH * 0.5), 190, direction="rtl", language="ur")
    cx = X + CW / 2
    top_band = (Y + 30, Y + int(CH * 0.66))
    ty = (top_band[0] + top_band[1]) / 2 - (bu[1] + bu[3]) / 2
    d.text((cx - (bu[0] + bu[2]) / 2, ty), ur, font=fu, fill=ink, direction="rtl", language="ur")
    fe, be = fit(LATIN, en, CW - 140, int(CH * 0.2), 84)
    ey = Y + int(CH * 0.8) - (be[1] + be[3]) / 2
    d.text((cx - (be[0] + be[2]) / 2, ey), en, font=fe, fill=ink)
im.save(OUT)
print("ok", im.size)
