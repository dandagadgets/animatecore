"""Write one make_person.py config per character (same ids as the old low-poly people)."""
import json, os, random, sys

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
R = random.Random(42)

def hexc(h, k=0.86):
    h = h.lstrip("#")
    return [round(int(h[i:i + 2], 16) / 255 * k, 3) for i in (0, 2, 4)]

TONES = [[0.82, 0.67, 0.55], [0.76, 0.61, 0.5], [0.7, 0.55, 0.45], [0.63, 0.49, 0.39], [0.86, 0.71, 0.59]]
KAMEEZ = ['#f2f2ee', '#9fd0f0', '#e8d9b0', '#c9c9c9', '#7fa7c9', '#b6d7a8', '#d8b4a0', '#4c6b8a', '#8b6e4e', '#2e3b4e', '#ddd0f0', '#f4c27a', '#a33b3b', '#335c3e']
WOMEN = ['#e6007e', '#ffb000', '#00a19a', '#8e2c8e', '#d7263d', '#2b59c3', '#ff7f50', '#5aa469', '#f7d046', '#c2185b']
BLACK_HAIR = [0.16, 0.13, 0.12]
GREY_HAIR = [0.62, 0.61, 0.6]

def person(name, female=False, kid=False, old=False, **kw):
    age = R.uniform(0.15, 0.19) if kid else (R.uniform(0.78, 0.92) if old else R.uniform(0.38, 0.62))
    stage = "young" if age < 0.55 else ("middleage" if age < 0.78 else "old")
    c = {
        "name": name, "gender": 0.0 if female else 1.0, "age": round(age, 3),
        "weight": round(R.uniform(0.35, 0.75), 2), "muscle": round(R.uniform(0.3, 0.65), 2),
        "height": round(R.uniform(0.3, 0.55) if female else R.uniform(0.4, 0.7), 2),
        "skin": "%s_asian_%s" % ("young" if kid else stage, "female" if female else "male"),
        "tone": R.choice(TONES), "eyes": R.choice(["brown", "brown", "brownlight"]),
        "eyebrows": "eyebrow%03d" % R.randint(1, 12), "shoes": R.choice(["shoes01", "shoes01", "shoes04"]),
        "shoe_tint": [1, 1, 1], "hair_tint": GREY_HAIR if old else BLACK_HAIR,
        "hair": R.choice(["braid01", "ponytail01", "long01", "bob02"]) if female else R.choice(["short02", "short01", "short04", "short03"]),
    }
    if female:
        k = kw.pop("kameez", None) or R.choice(WOMEN)
        c["kameez"] = hexc(k)
        c["shalwar"] = hexc(kw.pop("shalwar", None) or R.choice(WOMEN + ['#f2f2ee']))
        c["dupatta"] = hexc(kw.pop("dupatta", None) or R.choice(WOMEN))
        c["dupatta_check"] = R.random() < 0.3
        c["loose"] = 0.7
    else:
        k = kw.pop("kameez", None) or R.choice(KAMEEZ)
        c["kameez"] = hexc(k)
        c["shalwar"] = c["kameez"] if R.random() < 0.6 else hexc(R.choice(['#f2f2ee', '#c9c9c9', '#2e2e2e']))
    if kid:
        c["loose"] = 0.8
    for key in ("vest", "pagri", "dupatta"):
        if isinstance(kw.get(key), str):
            kw[key] = hexc(kw[key])
    kw.pop("vest", None)  # no waistcoats: plain shalwar kameez for everyone
    if kw.get("topi") is True:
        kw["topi"] = hexc('#f4f4f0', 0.92)
    c.update(kw)
    json.dump(c, open(os.path.join(out, name + ".json"), "w"))

# Ali: same man, nine outfits
KZ = [['#f2f2ee', '#1f2a3a'], ['#9fd0f0', None], ['#2e3b4e', None], ['#e8d9b0', '#5d4037'], ['#b6d7a8', None], ['#a33b3b', '#1f1f1f'], ['#f4c27a', None], ['#1d1d1d', '#7a1f1f'], ['#ddd0f0', '#2b3a55']]
for i, (k, v) in enumerate(KZ):
    R.seed(1000)
    person("ali_%d" % i, kameez=k, age=0.42, weight=0.5, muscle=0.6, height=0.58, tone=[0.76, 0.61, 0.5], hair="short02",
           eyebrows="eyebrow001", eyes="brown", shoes="shoes01", shoe_tint=[0.85, 0.75, 0.65], texres=2048,
           shalwar=hexc(k), vest=v, stache=False, beard=False)
R.seed(7)
person("ammi", female=True, kameez='#ffb000', dupatta='#00a19a', age=0.66, skin="middleage_asian_female", weight=0.6, hair="braid01")
person("ustad", old=True, kameez='#8b6e4e', vest='#2e2e2e', pagri='#f4f4f0', beard=True, stache=True, hair="short04")
person("bilal", kid=True, kameez='#00a19a')
person("kid_a", kid=True, kameez='#e8c24a')
person("kid_b", kid=True, kameez='#d65f7a')
person("naanwala", kameez='#f2f2ee', topi=True, beard=True, stache=True, weight=0.72)
person("darzi", old=True, kameez='#2e3b4e', stache=True)
person("chaiwala", kameez='#c9c9c9', vest='#5d4037', stache=True)
meta = json.load(open(os.path.join(os.path.dirname(__file__), "..", "assets", "data", "models.json")))
pm = {p["name"]: p for p in meta["people"]}
for i in range(60):
    m = pm["ped_%d" % i]
    f, kid, old = m["female"], m["kid"], m["old"]
    kw = {}
    if not f and not kid:
        kw["beard"] = R.random() < 0.4
        kw["stache"] = kw["beard"] or R.random() < 0.5
        if R.random() < 0.2:
            kw["topi"] = True
        elif R.random() < 0.07:
            kw["pagri"] = R.choice(['#f4f4f0', '#d9b44a', '#5b8fd1'])
        if R.random() < 0.15:
            kw["vest"] = R.choice(['#2e2e2e', '#5d4037', '#2b3a55'])
    person("ped_%d" % i, female=f, kid=kid, old=old, **kw)
print(len(os.listdir(out)), "configs")
