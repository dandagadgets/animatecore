"""Minimal BVH reader with forward kinematics (CMU / cgspeed conversion)."""
import numpy as np
import math

def _rot(axis, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a)
    if axis == "X": return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if axis == "Y": return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

class BVH:
    def __init__(self, path):
        toks = open(path).read().split()
        self.names, self.parent, self.offset, self.channels = [], [], [], []
        i = 0; stack = []; last = -1
        while toks[i] != "MOTION":
            t = toks[i]
            if t in ("ROOT", "JOINT"):
                self.names.append(toks[i + 1]); self.parent.append(stack[-1] if stack else -1)
                self.offset.append(None); self.channels.append([]); last = len(self.names) - 1; i += 2
            elif t == "End":
                self.names.append(self.names[stack[-1]] + "_end"); self.parent.append(stack[-1])
                self.offset.append(None); self.channels.append([]); last = len(self.names) - 1; i += 2
            elif t == "{":
                stack.append(last); i += 1
            elif t == "}":
                stack.pop(); i += 1
            elif t == "OFFSET":
                self.offset[last] = np.array([float(x) for x in toks[i + 1:i + 4]]); i += 4
            elif t == "CHANNELS":
                n = int(toks[i + 1]); self.channels[last] = toks[i + 2:i + 2 + n]; i += 2 + n
            else:
                i += 1
        i += 1
        nf = int(toks[i + 1]); self.dt = float(toks[i + 4]); i += 5
        nch = sum(len(c) for c in self.channels)
        self.data = np.array([float(x) for x in toks[i:i + nf * nch]]).reshape(nf, nch)
        self.idx = {n: k for k, n in enumerate(self.names)}

    def fk(self, f):
        """Global rotation matrices and positions of every joint at frame f."""
        row = self.data[f]; c = 0
        R = [None] * len(self.names); P = [None] * len(self.names)
        for j in range(len(self.names)):
            loc = np.eye(3); pos = self.offset[j].copy()
            for ch in self.channels[j]:
                v = row[c]; c += 1
                if ch.endswith("position"):
                    pos["XYZ".index(ch[0])] = v
                else:
                    loc = loc @ _rot(ch[0], v)
            p = self.parent[j]
            if p < 0:
                R[j] = loc; P[j] = pos
            else:
                R[j] = R[p] @ loc; P[j] = P[p] + R[p] @ pos
        return R, P

    def rest_positions(self):
        P = [None] * len(self.names)
        for j in range(len(self.names)):
            p = self.parent[j]
            P[j] = self.offset[j].copy() if p < 0 else P[p] + self.offset[j]
        return P
