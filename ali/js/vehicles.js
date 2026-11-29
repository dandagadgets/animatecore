// ALI - vehicles: rickshaw, Honda-70 style bike, small car, painted truck. Player driving + traffic AI.
'use strict';

const VDEF = {
  rickshaw: { len: 2.7, wid: 1.4, max: 17, accel: 7.5, brake: 14, turn: 2.1, seat: [0, 0.38, 0.32], pass: [0, 0.32, -0.75], horn: 'rickshaw', cam: 6.5, lean: 0.07 },
  bike: { len: 1.9, wid: 0.7, max: 25, accel: 10, brake: 16, turn: 2.5, seat: [0, 0.22, -0.18], pass: [0, 0.25, -0.65], horn: 'bike', cam: 5.5, lean: 0.32 },
  car: { len: 3.6, wid: 1.55, max: 27, accel: 8.5, brake: 16, turn: 1.8, seat: [-0.35, 0.05, -0.1], pass: [0.35, 0.05, -0.1], horn: 'rickshaw', cam: 7.5, lean: 0.03 },
  truck: { len: 8, wid: 2.5, max: 14, accel: 4, brake: 10, turn: 1.2, seat: [-0.6, 0.9, 2.9], horn: 'truck', cam: 12, lean: 0.02 },
};
for (const k in VDEF) VDEF[k].radius = VDEF[k].wid * 0.55;

const Vehicles = {
  list: [], scene: null, artMats: [],
  wheel(gb, x, y, z, r, w) {
    const g = new THREE.CylinderGeometry(r, r, w, 12); g.rotateZ(Math.PI / 2); gb.geo(g, '#1c1c1c', U.mat(x, y, z));
    const h = new THREE.CylinderGeometry(r * 0.5, r * 0.5, w + 0.02, 8); h.rotateZ(Math.PI / 2); gb.geo(h, '#b0b0b0', U.mat(x, y, z));
  },
  build(type, color, opts = {}) {
    const gb = new GeoBuilder(), gl = new GeoBuilder(), group = new THREE.Group(), extra = [];
    if (type === 'rickshaw') {
      const c = color || '#1f8f3a', trim = opts.trim || '#ffcc00', roof = opts.roof || '#151515';
      this.wheel(gb, 0, 0.25, 1.0, 0.25, 0.14); this.wheel(gb, 0.62, 0.25, -0.78, 0.25, 0.14); this.wheel(gb, -0.62, 0.25, -0.78, 0.25, 0.14);
      gb.box(0, 0.32, -0.25, 1.3, 0.12, 1.9, '#2a2a2a');
      gb.box(0, 0.3, 0.95, 0.6, 0.95, 0.5, c); gb.box(0, 1.25, 0.9, 0.62, 0.08, 0.55, trim);
      gb.box(0.64, 0.44, -0.4, 0.06, 0.55, 1.6, c); gb.box(-0.64, 0.44, -0.4, 0.06, 0.55, 1.6, c);
      gb.box(0.65, 0.8, -0.4, 0.07, 0.1, 1.6, trim); gb.box(-0.65, 0.8, -0.4, 0.07, 0.1, 1.6, trim);
      gb.box(0, 0.44, -1.15, 1.3, 0.7, 0.2, c);
      gb.box(0, 0.72, -0.75, 1.18, 0.14, 0.62, '#8b1e1e'); gb.box(0, 0.86, -1.02, 1.18, 0.55, 0.1, '#8b1e1e');
      gb.box(0, 0.72, 0.35, 0.5, 0.12, 0.42, '#222');
      gb.box(0, 1.15, 0.72, 0.8, 0.05, 0.05, '#999'); gb.box(0, 0.9, 0.82, 0.05, 0.3, 0.05, '#999');
      gb.box(0, 1.05, 0.98, 0.9, 0.75, 0.04, '#a8d0e6');
      for (const [x, z] of [[0.64, 0.75], [-0.64, 0.75], [0.64, -1.2], [-0.64, -1.2]]) gb.box(x, 0.9, z, 0.06, 0.95, 0.06, '#333');
      gb.box(0, 1.84, -0.22, 1.42, 0.1, 2.15, roof);
      const arc = new THREE.CylinderGeometry(0.71, 0.71, 2.15, 10, 1, false, -Math.PI / 2, Math.PI); arc.rotateX(Math.PI / 2); arc.scale(1, 0.28, 1);
      gb.geo(arc, roof, U.mat(0, 1.9, -0.22));
      const tc = ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00', '#2b59c3', '#7ac943'];
      for (let i = 0; i < 9; i++) gb.box(-0.64 + i * 0.16, 1.62, 0.86, 0.07, 0.2, 0.03, tc[i % tc.length]);
      gl.box(0, 1.05, 1.21, 0.22, 0.16, 0.05, '#fff6d0'); gl.box(0.45, 0.6, -1.26, 0.16, 0.1, 0.03, '#ff3030'); gl.box(-0.45, 0.6, -1.26, 0.16, 0.1, 0.03, '#ff3030');
      extra.push(this.artPlane(1.2, 0.5, U.mat(0, 0.72, -1.262, Math.PI), opts.art ?? 0));
    } else if (type === 'bike') {
      const c = color || '#c62828';
      this.wheel(gb, 0, 0.3, 0.68, 0.3, 0.09); this.wheel(gb, 0, 0.3, -0.62, 0.3, 0.09);
      gb.box(0, 0.45, 0, 0.1, 0.1, 1.15, '#222'); gb.box(0, 0.32, 0.05, 0.26, 0.3, 0.42, '#7a7a7a');
      gb.box(0, 0.72, 0.18, 0.28, 0.2, 0.46, c); gb.box(0, 0.75, -0.3, 0.26, 0.1, 0.64, '#1a1a1a');
      gb.geo(new THREE.BoxGeometry(0.06, 0.75, 0.06), '#c0c0c0', U.mat(0, 0.66, 0.6, 0, -0.3));
      gb.box(0, 1.0, 0.52, 0.7, 0.04, 0.04, '#c0c0c0'); gb.box(0, 0.86, 0.68, 0.2, 0.17, 0.12, '#c0c0c0');
      gb.box(0, 0.6, -0.82, 0.24, 0.05, 0.3, '#555'); gb.box(0.18, 0.22, -0.35, 0.07, 0.07, 0.6, '#9a9a9a');
      gb.box(0, 0.55, 0.85, 0.16, 0.05, 0.2, c); gb.box(0, 0.58, -0.88, 0.2, 0.12, 0.08, c);
      gl.box(0, 0.9, 0.75, 0.13, 0.11, 0.03, '#fff6d0'); gl.box(0, 0.62, -0.93, 0.1, 0.06, 0.03, '#ff3030');
    } else if (type === 'car') {
      const c = color || '#f0f0f0';
      for (const [x, z] of [[0.68, 1.15], [-0.68, 1.15], [0.68, -1.1], [-0.68, -1.1]]) this.wheel(gb, x, 0.28, z, 0.28, 0.18);
      gb.box(0, 0.25, 0, 1.52, 0.55, 3.55, c); gb.box(0, 0.8, -0.25, 1.36, 0.5, 1.95, '#2a3a48');
      gb.box(0, 1.3, -0.25, 1.38, 0.07, 1.85, c);
      for (const [x, z] of [[0.66, 0.68], [-0.66, 0.68], [0.66, -1.18], [-0.66, -1.18]]) gb.box(x, 0.8, z, 0.06, 0.5, 0.1, c);
      gb.box(0, 0.18, 1.8, 1.5, 0.18, 0.08, '#bdbdbd'); gb.box(0, 0.18, -1.8, 1.5, 0.18, 0.08, '#bdbdbd');
      gb.box(0, 0.36, 1.82, 0.5, 0.14, 0.02, '#f5f5f5'); gb.box(0, 0.36, -1.82, 0.5, 0.14, 0.02, '#f5f5f5');
      gl.box(0.55, 0.52, 1.78, 0.3, 0.14, 0.03, '#fff6d0'); gl.box(-0.55, 0.52, 1.78, 0.3, 0.14, 0.03, '#fff6d0');
      gl.box(0.58, 0.55, -1.78, 0.25, 0.12, 0.03, '#ff3030'); gl.box(-0.58, 0.55, -1.78, 0.25, 0.12, 0.03, '#ff3030');
    } else if (type === 'truck') {
      const c = color || '#f2a900';
      for (const z of [2.6, -1.6, -2.9]) for (const x of [1.05, -1.05]) this.wheel(gb, x, 0.5, z, 0.5, 0.35);
      gb.box(0, 0.55, 0, 2.2, 0.35, 7.6, '#2a2a2a');
      gb.box(0, 0.9, 2.9, 2.3, 1.6, 1.7, c); gb.box(0, 1.85, 3.3, 2.1, 0.55, 0.9, '#2a3a48');
      gb.box(0, 2.5, 2.9, 2.32, 0.08, 1.72, '#d7263d');
      gb.box(0, 0.9, -1.0, 2.5, 2.3, 5.4, '#7a4f2a'); gb.box(0, 3.2, -1.0, 2.55, 0.12, 5.45, '#5d3a1d');
      gb.box(0, 0.45, 3.8, 2.4, 0.3, 0.2, '#c0c0c0');
      for (let i = 0; i < 12; i++) gb.box(-1.1 + i * 0.2, 0.18, 3.85, 0.05, 0.25, 0.02, ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00'][i % 4]);
      gl.box(0.8, 0.95, 3.76, 0.35, 0.25, 0.05, '#fff6d0'); gl.box(-0.8, 0.95, 3.76, 0.35, 0.25, 0.05, '#fff6d0');
      gl.box(1.0, 1.1, -3.72, 0.2, 0.2, 0.03, '#ff3030'); gl.box(-1.0, 1.1, -3.72, 0.2, 0.2, 0.03, '#ff3030');
      const a = opts.art ?? 0;
      extra.push(this.artPlane(2.3, 1.3, U.mat(0, 3.2, 3.76), a)); // taj (crown) above the cab
      gb.box(0, 2.5, 3.72, 2.3, 1.4, 0.06, '#d7263d');
      extra.push(this.artPlane(5.2, 2.1, U.mat(1.26, 2.05, -1.0, Math.PI / 2), (a + 1) % 3));
      extra.push(this.artPlane(5.2, 2.1, U.mat(-1.26, 2.05, -1.0, -Math.PI / 2), (a + 2) % 3));
      extra.push(this.artPlane(2.3, 2.1, U.mat(0, 2.05, -3.71, Math.PI), a));
    }
    if (opts.driver) Chars.bake(opts.driver, gb, U.mat(...VDEF[type].seat));
    const body = new THREE.Mesh(gb.build(), World.mats.plain); body.castShadow = true; body.receiveShadow = false;
    const glow = new THREE.Mesh(gl.build(), World.mats.glow);
    group.add(body, glow, ...extra);
    return group;
  },
  artPlane(w, h, m, i) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.artMats[i % this.artMats.length]);
    mesh.applyMatrix4(m); return mesh;
  },
  initArt() {
    const lines = ['ماں کی دعا جنت کی ہوا', 'پپو یار تنگ نہ کر', 'دیکھ مگر پیار سے'];
    this.artMats = lines.map((l, i) => new THREE.MeshLambertMaterial({ map: Tex.truckArt(i * 3 + 1, l), side: THREE.DoubleSide }));
  },
  add(type, x, z, heading, color, opts = {}) {
    const def = VDEF[type], group = this.build(type, color, opts);
    group.position.set(x, 0, z); group.rotation.y = heading; this.scene.add(group);
    const v = { type, def, group, x, z, heading, speed: 0, steer: 0, lean: 0, traffic: !!opts.traffic, parked: !opts.traffic, occupied: false, honkT: 0, circ: [] };
    this.list.push(v); this.updateCircles(v); return v;
  },
  updateCircles(v) {
    const n = Math.max(1, Math.round(v.def.len / v.def.wid)), r = v.def.wid * 0.55, fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    v.circ.length = 0;
    for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : (i / (n - 1) - 0.5) * (v.def.len - v.def.wid); v.circ.push([v.x + fx * o, v.z + fz * o, r]); }
  },
  // Player driving physics.
  drive(v, inp, dt, game) {
    const D = v.def, thr = (inp.f ? 1 : 0) - (inp.b ? 1 : 0);
    if (thr > 0) v.speed += D.accel * dt * (v.speed < -0.5 ? 2.5 : 1) * (1 - Math.max(0, v.speed) / (D.max * 1.05));
    else if (thr < 0) v.speed -= (v.speed > 0.5 ? D.brake : D.accel * 0.7) * dt;
    else v.speed = U.damp(v.speed, 0, 0.5, dt);
    if (inp.brake) v.speed = U.damp(v.speed, 0, 2.5, dt);
    v.speed = U.clamp(v.speed, -D.max * 0.35, D.max);
    const st = (inp.l ? 1 : 0) - (inp.r ? 1 : 0) + (inp.steer || 0);
    v.steer = U.damp(v.steer, U.clamp(st, -1, 1), 7, dt);
    const sf = U.clamp(Math.abs(v.speed) / 4, 0, 1) * (1 - Math.abs(v.speed) / (D.max * 2.4)) * (inp.brake ? 1.35 : 1);
    v.heading += v.steer * D.turn * sf * Math.sign(v.speed) * dt;
    let nx = v.x + Math.sin(v.heading) * v.speed * dt, nz = v.z + Math.cos(v.heading) * v.speed * dt;
    // world collision with front & back circles
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading), off = Math.max(0, D.len / 2 - D.wid / 2), r = D.wid * 0.55;
    let hit = false, hnx = 0, hnz = 0;
    for (let it = 0; it < 2; it++) for (const o of off ? [off, -off] : [0]) {
      const cx = nx + fx * o, cz = nz + fz * o, c = World.collide(cx, cz, r);
      if (c.hit) { nx += c.x - cx; nz += c.z - cz; hit = true; hnx += c.nx; hnz += c.nz; }
    }
    // other vehicles
    for (const o of this.list) {
      if (o === v) continue; if (Math.abs(o.x - nx) > 12 || Math.abs(o.z - nz) > 12) continue;
      for (const a of o.circ) for (const oo of off ? [off, -off] : [0]) {
        const cx = nx + fx * oo, cz = nz + fz * oo, dx = cx - a[0], dz = cz - a[1], d = Math.hypot(dx, dz), m = a[2] + r;
        if (d < m && d > 1e-4) { nx += dx / d * (m - d); nz += dz / d * (m - d); hit = true; hnx += dx / d; hnz += dz / d; if (o.traffic) o.bumped = 1.5; }
      }
    }
    if (hit) {
      const l = Math.hypot(hnx, hnz) || 1, impact = -(fx * hnx / l + fz * hnz / l) * v.speed;
      if (impact > 0.5) { v.speed *= impact > 6 ? -0.25 : 0.55; }
      if (impact > 7 && v.crashT <= 0) { Sfx.crash(); game.shake(Math.min(1, impact / 15)); game.onCrash && game.onCrash(impact); v.crashT = 0.6; }
    }
    v.crashT = (v.crashT || 0) - dt;
    v.x = nx; v.z = nz;
    v.lean = U.damp(v.lean, -v.steer * D.lean * U.clamp(Math.abs(v.speed) / 10, 0, 1) * Math.sign(v.speed), 6, dt);
    this.updateCircles(v);
  },
  syncMesh(v, t) {
    v.group.position.set(v.x, 0, v.z); v.group.rotation.set(0, v.heading, 0);
    v.group.rotation.z = v.lean;
    if (v.type === 'rickshaw' && Math.abs(v.speed) > 1) v.group.position.y = Math.abs(Math.sin(t * 22 + v.x)) * 0.025;
  },
};

// ---------- traffic AI: drives on the LEFT (Pakistan), turns randomly at junctions ----------
const Traffic = {
  list: [],
  spawn(n) {
    const N = World.nodes, kinds = ['rickshaw', 'rickshaw', 'rickshaw', 'car', 'car', 'bike', 'bike', 'rickshaw', 'car', 'truck'];
    const rcol = [['#1f8f3a', '#ffcc00'], ['#1d5fb8', '#ffffff'], ['#151515', '#ffcc00'], ['#0b7a75', '#ff6a00'], ['#1f8f3a', '#ffffff']];
    for (let i = 0; i < n; i++) {
      const type = kinds[i % kinds.length], a = i * 7 % N.length, b = N[a].out[i % N[a].out.length];
      const driver = Chars.make({ stache: U.R() < 0.6, beard: U.R() < 0.3, topi: U.R() < 0.2, scale: 1 }); Chars.animate(driver, 0, 0, 'drive', 0);
      let color, opts = { traffic: true, driver, art: i % 3 };
      if (type === 'rickshaw') { const rc = rcol[i % rcol.length]; color = rc[0]; opts.trim = rc[1]; }
      else if (type === 'car') color = U.pick(['#f0f0f0', '#bfc5c9', '#b71c1c', '#1e4fa0', '#222222', '#f0f0f0', '#d9d4c7']);
      else if (type === 'bike') color = U.pick(['#c62828', '#c62828', '#1565c0', '#222']);
      else color = U.pick(['#f2a900', '#e65100', '#00897b']);
      const v = Vehicles.add(type, N[a].x, N[a].z, 0, color, opts);
      const t = { v, from: a, to: b, s: U.rand(0, 40), cruise: type === 'truck' ? U.rand(7, 9) : type === 'bike' ? U.rand(11, 14) : U.rand(9, 12.5), blocked: 0, ghost: 0, honkCool: U.rand(2, 8) };
      this.setEdge(t); const [tx, tz] = this.target(t); v.x = tx; v.z = tz; v.heading = Math.atan2(t.dx, t.dz); Vehicles.updateCircles(v);
      this.list.push(t);
    }
  },
  setEdge(t) { const A = World.nodes[t.from], B = World.nodes[t.to]; t.L = Math.hypot(B.x - A.x, B.z - A.z); t.dx = (B.x - A.x) / t.L; t.dz = (B.z - A.z) / t.L; },
  target(t) {
    const A = World.nodes[t.from], h = Math.atan2(t.dx, t.dz), lx = Math.cos(h), lz = -Math.sin(h), lane = t.v.type === 'bike' ? 4.2 : 3;
    return [A.x + t.dx * t.s + lx * lane, A.z + t.dz * t.s + lz * lane];
  },
  update(dt, time, game) {
    const P = game.player, pv = P.vehicle;
    for (const t of this.list) {
      const v = t.v, fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      let want = t.cruise; if (t.L - t.s < 12) want *= 0.6;
      // look ahead for anything in our way
      let blockD = 99, byPlayer = false;
      const look = 4 + v.def.len / 2 + v.speed * 0.9;
      const check = (x, z, r, isP) => {
        const rx = x - v.x, rz = z - v.z, ah = rx * fx + rz * fz, sd = Math.abs(rx * fz - rz * fx);
        if (ah > 0 && ah < look + r && sd < v.def.wid * 0.5 + r + 0.3) { if (ah < blockD) { blockD = ah; byPlayer = isP; } }
      };
      if (t.ghost <= 0) for (const o of Traffic.list) { if (o === t || Math.abs(o.v.x - v.x) > 30 || Math.abs(o.v.z - v.z) > 30) continue; for (const c of o.v.circ) check(c[0], c[1], c[2], false); }
      if (pv) { for (const c of pv.circ) check(c[0], c[1], c[2], true); } else check(P.x, P.z, 0.5, true);
      for (const o of Vehicles.list) if (o.parked && Math.abs(o.x - v.x) < 25 && Math.abs(o.z - v.z) < 25) for (const c of o.circ) check(c[0], c[1], c[2], false);
      if (blockD < 99) { want = blockD < v.def.len / 2 + 2 ? 0 : want * U.clamp((blockD - v.def.len / 2 - 2) / look, 0, 1); t.blocked += dt; }
      else t.blocked = Math.max(0, t.blocked - dt * 2);
      if (v.bumped > 0) { v.bumped -= dt; want = 0; }
      t.ghost -= dt;
      if (t.blocked > 6 && !byPlayer) { t.ghost = 3; t.blocked = 0; }
      // honk! (very Lahore)
      t.honkCool -= dt;
      if (t.honkCool < 0 && (t.blocked > 1.2 || U.R() < dt * 0.02)) {
        const dd = U.dist2(v.x, v.z, P.x, P.z); if (dd < 70) Sfx.horn(v.def.horn, U.clamp(1 - dd / 70, 0, 1) * 0.8);
        t.honkCool = U.rand(3, 9);
      }
      const acc = want > v.speed ? 3.5 : 9;
      v.speed = U.clamp(v.speed + Math.sign(want - v.speed) * Math.min(Math.abs(want - v.speed), acc * dt), 0, 30);
      t.s += v.speed * dt;
      if (t.s >= t.L) {
        const outs = World.nodes[t.to].out.filter(n => n !== t.from), nxt = outs.length ? U.pick(outs) : t.from;
        t.s -= t.L; t.from = t.to; t.to = nxt; this.setEdge(t);
      }
      const [tx, tz] = this.target(t), ox = v.x, oz = v.z;
      v.x = U.damp(v.x, tx, 4, dt); v.z = U.damp(v.z, tz, 4, dt);
      const mx = v.x - ox, mz = v.z - oz;
      if (mx * mx + mz * mz > 1e-6) v.heading = U.dampAngle(v.heading, Math.atan2(mx, mz), 9, dt);
      v.lean = v.type === 'bike' ? U.damp(v.lean, -U.wrapAngle(Math.atan2(t.dx, t.dz) - v.heading) * 0.6, 4, dt) : 0;
      Vehicles.updateCircles(v);
      // push the player on foot out of the way
      if (!pv) for (const c of v.circ) { const dx = P.x - c[0], dz = P.z - c[1], d = Math.hypot(dx, dz), m = c[2] + 0.4; if (d < m && d > 1e-4) { P.x = c[0] + dx / d * m; P.z = c[1] + dz / d * m; } }
      const vis = Math.abs(v.x - P.x) < 220 && Math.abs(v.z - P.z) < 220; v.group.visible = vis;
      if (vis) Vehicles.syncMesh(v, time);
    }
  }
};
