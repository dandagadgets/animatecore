"""Bake looping walk / run / idle cycles from CMU motion capture (BVH) for the game's people.

  python3 tools/mocap_bake.py <bvh folder> assets/data/mocap.json

Each clip stores, for every frame, the world-space rotation of each body part relative to the BVH rest
pose (Y up, facing +Z, character's left at +X: the same axes as Godot), plus the hip height as a fraction
of leg length. person.gd lines these up with the MakeHuman game rig at run time.
CMU data: http://mocap.cs.cmu.edu (free to use in games; BVH conversion by B. Hahne).
"""
import sys, os, json, math
import numpy as np
from bvh import BVH

SRC, OUT = sys.argv[1], sys.argv[2]
SAMPLES = 40

# game rig bone -> BVH joint
MAP = {"pelvis": "Hips", "spine_01": "LowerBack", "spine_02": "Spine", "spine_03": "Spine1", "neck_01": "Neck",
       "head": "Head", "clavicle_l": "LeftShoulder", "upperarm_l": "LeftArm", "lowerarm_l": "LeftForeArm",
       "hand_l": "LeftHand", "clavicle_r": "RightShoulder", "upperarm_r": "RightArm", "lowerarm_r": "RightForeArm",
       "hand_r": "RightHand", "thigh_l": "LeftUpLeg", "calf_l": "LeftLeg", "foot_l": "LeftFoot", "ball_l": "LeftToeBase",
       "thigh_r": "RightUpLeg", "calf_r": "RightLeg", "foot_r": "RightFoot", "ball_r": "RightToeBase"}
# direction of each bone in the rest pose = towards this joint
DIR_TO = {"clavicle_l": "LeftArm", "upperarm_l": "LeftForeArm", "lowerarm_l": "LeftHand", "hand_l": "LeftFingerBase",
          "clavicle_r": "RightArm", "upperarm_r": "RightForeArm", "lowerarm_r": "RightHand", "hand_r": "RightFingerBase",
          "thigh_l": "LeftLeg", "calf_l": "LeftFoot", "foot_l": "LeftToeBase",
          "thigh_r": "RightLeg", "calf_r": "RightFoot", "foot_r": "RightToeBase"}

def m2q(m):
    t = np.trace(m)
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s]
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        q = [0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        q = [(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
    else:
        s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        q = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s]
    q = np.array(q)
    return q / np.linalg.norm(q)

def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz])

def qinv(q):
    return np.array([-q[0], -q[1], -q[2], q[3]])

def slerp(a, b, t):
    d = float(np.dot(a, b))
    if d < 0:
        b = -b; d = -d
    if d > 0.9995:
        r = a + (b - a) * t
        return r / np.linalg.norm(r)
    th = math.acos(d)
    return (math.sin((1 - t) * th) * a + math.sin(t * th) * b) / math.sin(th)

def yaw_q(a):
    return np.array([0.0, math.sin(a / 2), 0.0, math.cos(a / 2)])

def axis_angle_scale(q, k):
    """q^k for a unit quaternion."""
    if q[3] < 0:
        q = -q
    ang = 2 * math.acos(min(1.0, q[3]))
    if ang < 1e-6:
        return np.array([0, 0, 0, 1.0])
    ax = q[:3] / math.sin(ang / 2)
    a2 = ang * k
    return np.array([*(ax * math.sin(a2 / 2)), math.cos(a2 / 2)])

def load(name):
    b = BVH(os.path.join(SRC, name + ".bvh"))
    rest = b.rest_positions()
    I = b.idx
    hip_h = rest[I["Hips"]][1] - min(rest[I["LeftToeBase"]][1], rest[I["RightToeBase"]][1]) + 0.35  # + sole/toe end
    frames = []
    for f in range(len(b.data)):
        R, P = b.fk(f)
        frames.append((R, P))
    ground = min(min(P[I["LeftToeBase"]][1], P[I["RightToeBase"]][1], P[I["LeftFoot"]][1] - 0.4, P[I["RightFoot"]][1] - 0.4) for R, P in frames)
    return b, rest, hip_h, frames, ground

def bake(name, kind, start=None, length=None):
    b, rest, hip_h, frames, ground = load(name)
    I = b.idx
    n = len(frames)
    hips = np.array([P[I["Hips"]] for R, P in frames])
    if kind == "idle":
        f0, f1 = start, start + length
        yaw = 0.0
        # face along the hips' own forward direction at the start
        fwd = frames[f0][0][I["Hips"]] @ np.array([0, 0, 1.0])
        yaw = math.atan2(fwd[0], fwd[2])
    else:
        # one full stride: from a left heel strike to the next one (left foot furthest ahead)
        mid = n // 2
        travel = hips[min(n - 1, mid + 30)] - hips[max(0, mid - 30)]
        yaw = math.atan2(travel[0], travel[2])
        c, s = math.cos(-yaw), math.sin(-yaw)
        def ahead(f):
            d = frames[f][1][I["LeftFoot"]] - frames[f][1][I["Hips"]]
            return s * d[0] + c * d[2]  # forward component after removing yaw
        a = [ahead(f) for f in range(n)]
        peaks = [f for f in range(3, n - 3) if a[f] == max(a[f - 3:f + 4]) and a[f] > 0]
        peaks = [p for p in peaks if 0.1 * n < p < 0.97 * n] or peaks
        best = None
        for i in range(len(peaks) - 1):
            ln = peaks[i + 1] - peaks[i]
            if ln > 20 and (best is None or abs(peaks[i] - n * 0.45) < abs(best[0] - n * 0.45)):
                best = (peaks[i], peaks[i + 1])
        f0, f1 = best
    cyc = (f1 - f0) * b.dt
    unyaw = yaw_q(-yaw)
    # resample
    out_rot = {k: [] for k in MAP}
    out_y = []
    for k in range(SAMPLES + 1):
        x = f0 + (f1 - f0) * k / SAMPLES
        i0 = int(math.floor(x)); i1 = min(i0 + 1, n - 1); t = x - i0
        for tb, jb in MAP.items():
            q0 = qmul(unyaw, m2q(frames[i0][0][I[jb]]))
            q1 = qmul(unyaw, m2q(frames[i1][0][I[jb]]))
            out_rot[tb].append(slerp(q0, q1, t))
        y = (hips[i0][1] * (1 - t) + hips[i1][1] * t - ground) / hip_h - 1.0
        out_y.append(y)
    # close the loop: spread the end-to-start mismatch over the cycle
    for tb in MAP:
        seq = out_rot[tb]
        err = qmul(seq[0], qinv(seq[-1]))
        for k in range(SAMPLES + 1):
            seq[k] = qmul(axis_angle_scale(err, k / SAMPLES), seq[k])
            seq[k] /= np.linalg.norm(seq[k])
        out_rot[tb] = seq[:SAMPLES]
    dy = out_y[0] - out_y[-1]
    out_y = [out_y[k] + dy * k / SAMPLES for k in range(SAMPLES)]
    dist = 0.0
    if kind != "idle":
        d = hips[f1] - hips[f0]
        dist = math.hypot(d[0], d[2]) / hip_h  # stride length in leg lengths
    # rest directions of the BVH skeleton (what the rotations are relative to)
    dirs = {}
    for tb, to in DIR_TO.items():
        v = rest[I[to]] - rest[I[MAP[tb]]]
        if np.linalg.norm(v) < 1e-6:  # zero-length joint (CMU hands): use the forearm direction
            v = rest[I[MAP[tb]]] - rest[b.parent[I[MAP[tb]]]]
        dirs[tb] = [float(c) for c in v / np.linalg.norm(v)]
    print(name, kind, "frames", f0, f1, "cycle %.2fs" % cyc, "stride %.2f legs" % dist, "yaw %.0f" % math.degrees(yaw))
    return {"duration": cyc, "stride": dist,
            "rot": {tb: [[round(float(c), 4) for c in q] for q in seq] for tb, seq in out_rot.items()},
            "y": [round(float(v), 4) for v in out_y]}, dirs

def find_idle(name, secs=2.5):
    b, rest, hip_h, frames, ground = load(name)
    I = b.idx
    hips = np.array([P[I["Hips"]] for R, P in frames])
    w = int(secs / b.dt)
    best = None
    for f in range(0, len(frames) - w, 20):
        sp = np.linalg.norm(hips[f + w][[0, 2]] - hips[f][[0, 2]]) + np.abs(np.diff(hips[f:f + w, 0])).sum() + np.abs(np.diff(hips[f:f + w, 2])).sum()
        # both feet down and legs straight-ish: hips high; arms relaxed at the sides (hands well below the hips' top)
        h = hips[f:f + w, 1].mean()
        hands = 0.0
        for k in range(f, f + w, 15):
            R, P = b.fk(k)
            for hn in ("LeftHand", "RightHand"):
                hands += max(0.0, P[I[hn]][1] - (P[I["Hips"]][1] - 0.25 * hip_h))
        score = sp - h * 0.5 + hands * 2.0
        if best is None or score < best[0]:
            best = (score, f)
    return best[1], w

clips, dirs = {}, None
clips["walk"], dirs = bake("35_01", "walk")
clips["run"], _ = bake("35_22", "run")
f, w = find_idle("86_01")
clips["idle"], _ = bake("86_01", "idle", f, w)
json.dump({"samples": SAMPLES, "dirs": dirs, "clips": clips}, open(OUT, "w"), separators=(",", ":"))
print("wrote", OUT, os.path.getsize(OUT) // 1024, "KB")
