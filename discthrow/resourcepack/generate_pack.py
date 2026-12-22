#!/usr/bin/env python3
"""Builds the Discthrow resource pack: a new 16x16 texture for every music disc,
each with a label colour and icon that show the disc's throwing power.

    python3 generate_pack.py          # writes DiscThrow-Pack/ and DiscThrow-Pack.zip next to this script

Needs Pillow (pip install pillow). The pack replaces the vanilla disc textures, so the discs
look the same in inventories, item frames and while they spin through the air.
"""
import hashlib
import json
import math
import os
import shutil
import zipfile

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PACK = os.path.join(HERE, "DiscThrow-Pack")
ZIP = os.path.join(HERE, "DiscThrow-Pack.zip")

# 6x6 icons drawn on the disc label. '.' = label colour, 'a' = icon colour, 'b' = second icon colour.
ICONS = {
    "echo": [".aaaa.", "a....a", "a.bb.a", "a.bb.a", "a....a", ".aaaa."],
    "ricochet": ["aaaa..", "...a..", "..a...", ".a....", ".aaaab", ".....b"],
    "quake": ["bbbbbb", "b.a..b", "ba.a.b", "b...ab", "b.a..b", "bbbbbb"],
    "updraft": ["..aa..", ".aaaa.", "aaaaaa", "..aa..", "..aa..", "..bb.."],
    "longshot": ["..aa..", ".a..a.", "aabbaa", "aabbaa", ".a..a.", "..aa.."],
    "magnet": ["bb..bb", "aa..aa", "aa..aa", "aa..aa", ".aaaa.", "..aa.."],
    "lullaby": ["...aa.", "...a.a", "...a..", "...a..", ".aaa..", ".aa..."],
    "shadow": ["......", ".aaaa.", "aabbaa", "aabbaa", ".aaaa.", "......"],
    "triple": ["a.a.a.", "a.a.a.", ".aaa..", "..a...", "..a...", "..b..."],
    "guardian": ["aaaaaa", "abbbba", "abbbba", "abbbba", ".abba.", "..aa.."],
    "shatter": ["a..a..", ".aaaa.", "aabbaa", ".abba.", ".aaaa.", "a..a.a"],
    "frostbite": ["a.aa.a", ".a..a.", "a.bb.a", "a.bb.a", ".a..a.", "a.aa.a"],
    "blink": [".aaaa.", "abbbba", "ab..ba", "ab..ba", "abbbba", ".aaaa."],
    "sonic": ["a..a..", ".a..a.", ".ab.ab", ".ab.ab", ".a..a.", "a..a.."],
    "inferno": ["..a...", "..aa..", ".aaa.a", ".abaaa", "aabbaa", ".abba."],
    "lifesteal": ["aa..aa", "aaaaaa", "aabbaa", ".aaaa.", "..aa..", "......"],
    "thunder": ["...aa.", "..aa..", ".aaaa.", "...aa.", "..aa..", ".aa..."],
    "harmony": ["..aa..", "..aa..", "aabbaa", "aabbaa", "..aa..", "..aa.."],
    "gale": [".aaaa.", "a....a", "a.aa..", "a.a..a", "a..aa.", ".a...."],
    "sorrow": ["..a...", "..aa..", ".aaaa.", "aabaaa", "aaaaaa", ".aaaa."],
    "hotwings": ["...aa.", "..aaaa", ".aaaa.", "abaa..", "bb....", "b....."],
}

# texture name -> (icon, label colour, icon colour, second icon colour)
DISCS = {
    "music_disc_13": ("echo", "0b3a40", "2fd6c8", "b8fff8"),
    "music_disc_cat": ("ricochet", "2d5a18", "b8ff7a", "ffffff"),
    "music_disc_blocks": ("quake", "6a2a14", "ffb08a", "a0522d"),
    "music_disc_chirp": ("updraft", "7a1a1a", "ffffff", "ffb0b0"),
    "music_disc_far": ("longshot", "4a6a14", "eaffb0", "ff3030"),
    "music_disc_mall": ("magnet", "3a2470", "e04040", "e8e8e8"),
    "music_disc_mellohi": ("lullaby", "5a2a70", "f4d0ff", "ffffff"),
    "music_disc_stal": ("shadow", "18181e", "8a8aa0", "000000"),
    "music_disc_strad": ("triple", "8a8a8a", "ffffff", "ffd040"),
    "music_disc_ward": ("guardian", "144a2a", "c0c0c0", "3ab86a"),
    "music_disc_11": ("shatter", "3a3a3a", "ffb040", "fff4c0"),
    "music_disc_wait": ("frostbite", "1a4a6a", "e8f8ff", "7fd4ff"),
    "music_disc_otherside": ("blink", "1e0a30", "b04aff", "3ae0c0"),
    "music_disc_5": ("sonic", "0a2a30", "2a9db0", "a8f4ff"),
    "music_disc_pigstep": ("inferno", "3a1a0a", "ff7a1a", "ffe040"),
    "music_disc_relic": ("lifesteal", "3a0a14", "e0405a", "ff9aa8"),
    "music_disc_creator": ("thunder", "4a3a0a", "ffe040", "ffffff"),
    "music_disc_creator_music_box": ("harmony", "6a2a4a", "ff9ad0", "ffffff"),
    "music_disc_precipice": ("gale", "3a5a66", "e8f8ff", "ffffff"),
    "music_disc_tears": ("sorrow", "1a2a4a", "9ac8ff", "ffffff"),
    "music_disc_lava_chicken": ("hotwings", "4a1a0a", "ffd8a0", "ff4a1a"),
}


def hex_rgba(h, a=255):
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix(c1, c2, t):
    return tuple(round(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)) + (255,)


def disc_texture(icon, label, fg, fg2):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    label_c, fg_c, fg2_c = hex_rgba(label), hex_rgba(fg), hex_rgba(fg2)
    rim = mix(fg_c, (40, 40, 40), 0.45)
    cx = cy = 8.0
    for y in range(16):
        for x in range(16):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            d = math.hypot(dx, dy)
            if d > 7.9:
                continue
            ang = math.degrees(math.atan2(-dy, dx))  # 0 = east, 90 = north
            if d > 6.7:
                c = rim  # coloured rim shows the power from the edge too
                if -45 <= ang <= 135:
                    c = mix(c, (255, 255, 255), 0.25)  # light from the top left
                else:
                    c = mix(c, (0, 0, 0), 0.25)
            elif d > 4.3:
                groove = int((d - 4.3) / 1.0) % 2
                c = (30, 30, 34, 255) if groove else (40, 40, 46, 255)
                if 100 <= ang <= 170 and 5.0 <= d <= 6.4:
                    c = (78, 78, 86, 255)  # shine
                if -80 <= ang <= -10 and 5.0 <= d <= 6.4:
                    c = (52, 52, 58, 255)
            else:
                c = label_c
                if d > 3.6:
                    c = mix(label_c, (0, 0, 0), 0.35)
            px[x, y] = c
    for row, line in enumerate(ICONS[icon]):
        for col, ch in enumerate(line):
            if ch == "a":
                px[5 + col, 5 + row] = fg_c
            elif ch == "b":
                px[5 + col, 5 + row] = fg2_c
    return img


def main():
    if os.path.isdir(PACK):
        shutil.rmtree(PACK)
    tex_dir = os.path.join(PACK, "assets", "minecraft", "textures", "item")
    os.makedirs(tex_dir)

    images = {}
    for name, (icon, label, fg, fg2) in DISCS.items():
        img = disc_texture(icon, label, fg, fg2)
        img.save(os.path.join(tex_dir, name + ".png"))
        images[name] = img

    # pack.png: the 21 discs in a 5x5 grid (scaled up), shown in the resource pack menu.
    names = list(DISCS)
    icon = Image.new("RGBA", (128, 128), (24, 24, 28, 255))
    for i, name in enumerate(names):
        tile = images[name].resize((24, 24), Image.NEAREST)
        icon.alpha_composite(tile, (2 + (i % 5) * 25, 2 + (i // 5) * 25))
    icon.save(os.path.join(PACK, "pack.png"))

    # Formats: 46 = 1.21.4 ... 75 = 1.21.11. min/max_format are read by 1.21.9+,
    # pack_format/supported_formats by older clients.
    mcmeta = {
        "pack": {
            "description": "\u00a76Discthrow\u00a77 - every disc shows its throwing power",
            "pack_format": 46,
            "supported_formats": {"min_inclusive": 46, "max_inclusive": 75},
            "min_format": 46,
            "max_format": 75,
        }
    }
    with open(os.path.join(PACK, "pack.mcmeta"), "w", encoding="utf-8") as f:
        json.dump(mcmeta, f, indent=2, ensure_ascii=False)
        f.write("\n")

    if os.path.exists(ZIP):
        os.remove(ZIP)
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as z:
        for root, _, files in os.walk(PACK):
            for fn in sorted(files):
                full = os.path.join(root, fn)
                z.write(full, os.path.relpath(full, PACK))
    with open(ZIP, "rb") as f:
        sha1 = hashlib.sha1(f.read()).hexdigest()
    print(f"Wrote {len(DISCS)} disc textures to {PACK}")
    print(f"Wrote {ZIP}")
    print(f"SHA-1 (for resource-pack.sha1 in config.yml): {sha1}")


if __name__ == "__main__":
    main()
