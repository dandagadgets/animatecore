// ALI - vehicles: rickshaw, Honda-70 style bike, small car, painted truck. Player driving + traffic AI.
'use strict';

const VDEF = {
  rickshaw: { len: 2.7, wid: 1.4, max: 17, accel: 7.5, brake: 14, turn: 2.1, seat: [0, 0.28, 0.32], pass: [0, 0.22, -0.75], horn: 'rickshaw', cam: 6.5, lean: 0.07 },
  bike: { len: 1.9, wid: 0.7, max: 25, accel: 10, brake: 16, turn: 2.5, seat: [0, 0.33, -0.18], pass: [0, 0.36, -0.6], horn: 'bike', cam: 5.5, lean: 0.32 },
  car: { len: 3.6, wid: 1.55, max: 27, accel: 8.5, brake: 16, turn: 1.8, seat: [-0.35, -0.08, -0.1], pass: [0.35, -0.08, -0.1], horn: 'rickshaw', cam: 7.5, lean: 0.03 },
  truck: { len: 8, wid: 2.5, max: 14, accel: 4, brake: 10, turn: 1.2, seat: [-0.6, 0.9, 2.9], horn: 'truck', cam: 12, lean: 0.02 },
};
for (const k in VDEF) VDEF[k].radius = VDEF[k].wid * 0.55;

const Vehicles = {
  list: [], scene: null, artMats: [],
  // side-profile extrusion: pts are [z, y] pairs, extruded across the width (x), bevelled for rounded edges
  prof(pts, width, bevel = 0.05) {
    const sh = new THREE.Shape(); pts.forEach(([z, y], i) => i ? sh.lineTo(z, y) : sh.moveTo(z, y)); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); return g;
  },
  wheel(B, x, y, z, r, w, spokes) {
    const t = new THREE.TorusGeometry(r * 0.74, r * 0.3, 8, 18); t.rotateY(Math.PI / 2); B.rubber.geo(t, '#1b1b1b', U.mat(x, y, z));
    const rim = new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 0.7, 14); rim.rotateZ(Math.PI / 2); B.chrome.geo(rim, '#cfd3d6', U.mat(x, y, z));
    const hub = new THREE.CylinderGeometry(r * 0.18, r * 0.18, w * 0.9, 8); hub.rotateZ(Math.PI / 2); B.chrome.geo(hub, '#e6e8ea', U.mat(x, y, z));
    if (spokes) for (let i = 0; i < 8; i++) B.chrome.geo(new THREE.BoxGeometry(0.008, r * 1.0, 0.008), '#d0d0d0', U.mat(x, y, z, 0, i * Math.PI / 8));
  },
  build(type, color, opts = {}) {
    const B = { paint: new GeoBuilder(), chrome: new GeoBuilder(), rubber: new GeoBuilder(), glass: new GeoBuilder(), plain: new GeoBuilder(), glow: new GeoBuilder() };
    const group = new THREE.Group(), extra = [];
    if (type === 'rickshaw') {
      const c = color || '#1f8f3a', trim = opts.trim || '#ffcc00', roof = opts.roof || '#141414';
      this.wheel(B, 0, 0.27, 1.05, 0.27, 0.16); this.wheel(B, 0.64, 0.27, -0.8, 0.27, 0.16); this.wheel(B, -0.64, 0.27, -0.8, 0.27, 0.16);
      B.plain.box(0, 0.3, -0.25, 1.2, 0.08, 2.0, '#222');
      B.paint.geo(this.prof([[-1.28, 0.34], [0.5, 0.34], [0.72, 0.5], [0.72, 0.82], [0.4, 0.88], [-1.2, 0.88], [-1.3, 0.6]], 1.34, 0.05), c, null);
      B.paint.geo(this.prof([[0.55, 0.36], [1.22, 0.42], [1.32, 0.72], [1.16, 1.02], [0.78, 1.08], [0.6, 0.88]], 0.66, 0.08), c, null);
      B.paint.geo(this.prof([[-0.95, 0.82], [0.35, 0.82], [0.38, 0.9], [-0.95, 0.9]], 1.36, 0.02), trim, null);
      for (const sx of [1, -1]) B.chrome.box(sx * 0.68, 0.6, -0.3, 0.02, 0.04, 1.75, '#d8dadc');
      for (const sx of [1, -1]) { const mg = new THREE.TorusGeometry(0.33, 0.04, 6, 12, Math.PI); mg.rotateY(Math.PI / 2); B.paint.geo(mg, c, U.mat(sx * 0.64, 0.3, -0.8)); }
      B.chrome.cyl(0, 0.92, 1.28, 0.11, 0.13, 0.12, '#e0e2e4', 14, 0); B.glow.geo(new THREE.CircleGeometry(0.095, 14), '#fff6d0', U.mat(0, 0.98, 1.355, 0, -0.35));
      B.glass.geo(new THREE.BoxGeometry(1.08, 0.58, 0.03), '#9fc4d8', U.mat(0, 1.33, 0.82, 0, -0.18));
      B.chrome.box(0, 1.1, 0.62, 0.78, 0.035, 0.035, '#d0d0d0'); B.plain.box(0.37, 1.085, 0.62, 0.08, 0.06, 0.06, '#222'); B.plain.box(-0.37, 1.085, 0.62, 0.08, 0.06, 0.06, '#222');
      B.chrome.geo(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), '#d0d0d0', U.mat(0, 0.92, 0.75, 0, 0.35));
      for (const [x, z] of [[0.64, 0.72], [-0.64, 0.72], [0.64, -1.18], [-0.64, -1.18]]) B.chrome.cyl(x, 0.86, z, 0.022, 0.022, 1.02, '#cfd3d6', 6);
      const can = new THREE.CylinderGeometry(0.72, 0.72, 2.12, 16, 1, true, -Math.PI / 2, Math.PI); can.rotateX(Math.PI / 2); can.scale(1, 0.32, 1);
      B.plain.geo(can, roof, U.mat(0, 1.86, -0.24)); B.plain.geo(can.clone().scale(1.003, 1.003, 1.003), roof, U.mat(0, 1.86, -0.24, Math.PI));
      B.plain.box(0, 1.82, -0.24, 1.46, 0.05, 2.16, roof);
      for (const sx of [1, -1]) B.chrome.box(sx * 0.73, 1.84, -0.24, 0.03, 0.04, 2.16, '#d8dadc');
      const tc = ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00', '#2b59c3', '#7ac943'];
      for (let i = 0; i < 13; i++) B.plain.geo(new THREE.ConeGeometry(0.035, 0.14, 4), tc[i % tc.length], U.mat(-0.66 + i * 0.11, 1.72, 0.85, 0, Math.PI));
      B.plain.box(0, 0.68, -0.78, 1.16, 0.12, 0.6, '#7d1a1a'); B.plain.box(0, 0.8, -1.06, 1.16, 0.5, 0.1, '#7d1a1a');
      B.plain.box(0, 0.7, 0.34, 0.5, 0.1, 0.42, '#1f1f1f');
      B.chrome.box(0, 0.45, -1.33, 1.3, 0.06, 0.06, '#d8dadc'); B.plain.box(0, 0.36, -1.32, 0.38, 0.13, 0.02, '#f4f4f4');
      B.glow.box(0.48, 0.62, -1.315, 0.16, 0.1, 0.02, '#ff3030'); B.glow.box(-0.48, 0.62, -1.315, 0.16, 0.1, 0.02, '#ff3030');
      for (const sx of [1, -1]) { B.chrome.cyl(sx * 0.5, 1.15, 0.66, 0.008, 0.008, 0.28, '#ccc', 4); B.chrome.cyl(sx * 0.5, 1.43, 0.66, 0.05, 0.05, 0.02, '#ddd', 10); }
      extra.push(this.artPlane(1.1, 0.42, U.mat(0, 0.66, -1.335, Math.PI), opts.art ?? 0));
    } else if (type === 'bike') {
      const c = color || '#c62828';
      this.wheel(B, 0, 0.31, 0.66, 0.31, 0.08, true); this.wheel(B, 0, 0.31, -0.6, 0.31, 0.08, true);
      for (const z of [0.66, -0.6]) { const f = new THREE.TorusGeometry(0.36, 0.035, 6, 12, Math.PI * 0.7); f.rotateY(Math.PI / 2); B.paint.geo(f, c, U.mat(0, 0.31, z, 0, z > 0 ? 0.6 : -0.3)); }
      B.plain.geo(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6), '#222', U.mat(0, 0.55, -0.02, 0, Math.PI / 2 - 0.25));
      B.plain.box(0, 0.22, 0.02, 0.26, 0.28, 0.4, '#6e6e6e'); for (let i = 0; i < 5; i++) B.chrome.box(0, 0.38 + i * 0.03, 0.18, 0.3, 0.012, 0.16, '#b8b8b8');
      const tank = new THREE.CapsuleGeometry(0.15, 0.3, 4, 10); tank.rotateX(Math.PI / 2 - 0.15); tank.scale(0.9, 0.75, 1); B.paint.geo(tank, c, U.mat(0, 0.8, 0.2));
      B.chrome.box(0.135, 0.8, 0.22, 0.01, 0.05, 0.16, '#e0e0e0'); B.chrome.box(-0.135, 0.8, 0.22, 0.01, 0.05, 0.16, '#e0e0e0');
      const seat = new THREE.CapsuleGeometry(0.11, 0.48, 4, 10); seat.rotateX(Math.PI / 2); seat.scale(1.1, 0.55, 1); B.plain.geo(seat, '#151515', U.mat(0, 0.8, -0.3));
      for (const sx of [1, -1]) B.chrome.geo(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6), '#d6d6d6', U.mat(sx * 0.07, 0.62, 0.6, 0, -0.3));
      B.chrome.box(0, 1.02, 0.5, 0.72, 0.03, 0.03, '#d6d6d6'); B.plain.box(0.33, 1.02, 0.5, 0.1, 0.045, 0.045, '#222'); B.plain.box(-0.33, 1.02, 0.5, 0.1, 0.045, 0.045, '#222');
      B.chrome.cyl(0, 0.88, 0.7, 0.085, 0.1, 0.12, '#e2e4e6', 14); B.glow.geo(new THREE.CircleGeometry(0.075, 14), '#fff6d0', U.mat(0, 0.88, 0.765, 0, -Math.PI / 2 + Math.PI / 2));
      const ex = new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, 0.28, 0.15), new THREE.Vector3(0.16, 0.2, -0.1), new THREE.Vector3(0.17, 0.26, -0.65)]);
      B.chrome.geo(new THREE.TubeGeometry(ex, 8, 0.035, 6), '#cfcfcf', null);
      B.chrome.box(0, 0.86, -0.72, 0.24, 0.025, 0.32, '#cfcfcf'); B.paint.box(0.12, 0.52, -0.3, 0.02, 0.18, 0.3, c);
      B.glow.box(0, 0.7, -0.92, 0.12, 0.07, 0.03, '#ff3030');
    } else if (type === 'car') {
      const c = color || '#f0f0f0';
      for (const [x, z] of [[0.7, 1.12], [-0.7, 1.12], [0.7, -1.08], [-0.7, -1.08]]) this.wheel(B, x, 0.29, z, 0.29, 0.2);
      B.paint.geo(this.prof([[-1.78, 0.28], [-1.8, 0.76], [-1.25, 0.84], [-0.98, 1.46], [0.42, 1.48], [0.95, 0.9], [1.76, 0.8], [1.82, 0.36], [1.6, 0.22], [-1.6, 0.22]], 1.5, 0.08), c, null);
      B.glass.geo(this.prof([[-1.17, 0.88], [-0.93, 1.43], [0.4, 1.45], [0.88, 0.92]], 1.53, 0.0), '#2c3d4a', null);
      for (const sx of [1, -1]) { B.paint.box(sx * 0.765, 0.88, -0.2, 0.02, 0.44, 0.1, c); B.plain.box(sx * 0.7, 0.29, 1.12, 0.06, 0.62, 0.66, '#151515'); B.plain.box(sx * 0.7, 0.29, -1.08, 0.06, 0.62, 0.66, '#151515'); }
      B.chrome.box(0, 0.33, 1.86, 1.5, 0.14, 0.1, '#c8ccd0'); B.chrome.box(0, 0.33, -1.84, 1.5, 0.14, 0.1, '#c8ccd0');
      B.plain.box(0, 0.6, 1.83, 0.7, 0.16, 0.04, '#1d1d1d'); B.plain.box(0, 0.38, 1.92, 0.46, 0.13, 0.02, '#f5f5f5'); B.plain.box(0, 0.5, -1.86, 0.46, 0.13, 0.02, '#f5f5f5');
      for (const sx of [1, -1]) { B.chrome.box(sx * 0.82, 0.98, 0.78, 0.12, 0.08, 0.05, '#d6d6d6'); B.glass.box(sx * 0.83, 0.98, 0.758, 0.1, 0.06, 0.01, '#9fc4d8'); }
      B.glow.box(0.56, 0.62, 1.82, 0.3, 0.14, 0.04, '#fff6d0'); B.glow.box(-0.56, 0.62, 1.82, 0.3, 0.14, 0.04, '#fff6d0');
      B.glow.box(0.6, 0.62, -1.8, 0.26, 0.13, 0.04, '#ff3030'); B.glow.box(-0.6, 0.62, -1.8, 0.26, 0.13, 0.04, '#ff3030');
    } else if (type === 'truck') {
      const c = color || '#f2a900';
      for (const z of [2.6, -1.6, -2.9]) for (const x of [1.05, -1.05]) this.wheel(B, x, 0.52, z, 0.52, 0.36);
      B.plain.box(0, 0.5, 0, 2.2, 0.32, 7.6, '#262626');
      B.paint.geo(this.prof([[2.05, 0.75], [3.75, 0.75], [3.85, 1.4], [3.55, 2.45], [2.05, 2.45]], 2.32, 0.1), c, null);
      B.glass.geo(new THREE.BoxGeometry(2.0, 0.62, 0.04), '#2c3d4a', U.mat(0, 2.05, 3.66, 0, 0.32));
      for (const sx of [1, -1]) B.glass.box(sx * 1.17, 1.75, 2.85, 0.02, 0.55, 0.9, '#2c3d4a');
      B.plain.box(0, 2.45, 3.0, 2.34, 1.5, 0.22, '#5a3418');
      B.paint.box(0, 0.88, -1.0, 2.5, 0.3, 5.4, '#7a4f2a');
      B.plain.box(0, 1.18, -1.0, 2.5, 2.0, 5.4, '#6b4325'); B.plain.box(0, 3.18, -1.0, 2.56, 0.12, 5.46, '#4e2f19');
      B.chrome.box(0, 0.48, 3.92, 2.44, 0.28, 0.16, '#d8dadc');
      for (let i = 0; i < 14; i++) B.chrome.box(-1.15 + i * 0.177, 0.2, 3.95, 0.04, 0.26, 0.02, '#e8e8e8');
      for (let i = 0; i < 12; i++) B.plain.geo(new THREE.ConeGeometry(0.05, 0.16, 4), ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00'][i % 4], U.mat(-1.1 + i * 0.2, 3.92, 3.13, 0, Math.PI));
      B.glow.box(0.82, 1.0, 3.86, 0.36, 0.26, 0.05, '#fff6d0'); B.glow.box(-0.82, 1.0, 3.86, 0.36, 0.26, 0.05, '#fff6d0');
      B.glow.box(1.0, 1.1, -3.72, 0.2, 0.2, 0.03, '#ff3030'); B.glow.box(-1.0, 1.1, -3.72, 0.2, 0.2, 0.03, '#ff3030');
      for (const sx of [1, -1]) B.plain.box(sx * 1.05, 0.62, -3.35, 0.5, 0.6, 0.03, '#d7263d');
      const a = opts.art ?? 0;
      extra.push(this.artPlane(2.3, 1.3, U.mat(0, 2.45, 3.12), a));
      extra.push(this.artPlane(5.2, 1.95, U.mat(1.26, 2.15, -1.0, Math.PI / 2), (a + 1) % 3));
      extra.push(this.artPlane(5.2, 1.95, U.mat(-1.26, 2.15, -1.0, -Math.PI / 2), (a + 2) % 3));
      extra.push(this.artPlane(2.3, 1.95, U.mat(0, 2.15, -3.71, Math.PI), a));
    }
    if (opts.driver) Chars.bake(opts.driver, B.plain, U.mat(...VDEF[type].seat));
    const G = Gfx.mats, meshes = { paint: G.paint, chrome: G.chrome, rubber: G.rubber, glass: G.glass, plain: G.cloth, glow: G.glow };
    for (const k in B) { if (!B[k].parts.length) continue; const m = new THREE.Mesh(B[k].build(), meshes[k]); m.castShadow = k !== 'glow' && k !== 'glass'; group.add(m); }
    if (extra.length) group.add(...extra);
    return group;
  },
  artPlane(w, h, m, i) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.artMats[i % this.artMats.length]);
    mesh.applyMatrix4(m); return mesh;
  },
  initArt() {
    const lines = ['ماں کی دعا جنت کی ہوا', 'پپو یار تنگ نہ کر', 'دیکھ مگر پیار سے'];
    this.artMats = lines.map((l, i) => Gfx.M({ map: Tex.truckArt(i * 3 + 1, l), vertexColors: false, side: THREE.DoubleSide, roughness: 0.45, metalness: 0.1 }));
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
