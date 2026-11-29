// ALI - game loop, player, camera, input (keyboard, mouse, touch), HUD, minimap, saving, title screen.
'use strict';

const KAMEEZ_SET = [['#f2f2ee', '#1f2a3a'], ['#9fd0f0', null], ['#2e3b4e', null], ['#e8d9b0', '#5d4037'], ['#b6d7a8', null], ['#a33b3b', '#1f1f1f'], ['#f4c27a', null], ['#1d1d1d', '#7a1f1f'], ['#ddd0f0', '#2b3a55']];

const Game = {
  mode: 'loading', time: 0, hour: 9, money: 500, chaiT: 0, kameezI: 0, saveT: 0,
  player: { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, heading: 0, model: null, vehicle: null },
  cam: { yaw: 0, pitch: 0.3, dist: 5.6, manualT: 0, shake: 0, k: 1 },

  init(hot) {
    const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.mobile = mobile; document.body.classList.toggle('touch', mobile);
    this.quality = { shadows: !mobile, peds: mobile ? 45 : 85, traffic: mobile ? 16 : 24 };
    Gfx.tier = mobile ? 'low' : 'high';
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: mobile, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75)); r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = this.quality.shadows; r.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('view').appendChild(r.domElement);
    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 1400);
    Sky.build(scene); Sky.setShadows(this.quality.shadows, 2048);
    Gfx.initPost(r, scene, this.camera);
    World.build(scene, this.quality);
    Vehicles.scene = scene; Vehicles.initArt();
    Peds.spawn(scene, this.quality.peds);
    Traffic.spawn(this.quality.traffic);
    Pigeons.build(scene, World.pigeonSpots);
    this.spawnParked();
    this.makeAli();
    Bubbles.init(document.getElementById('bubbles')); Dialog.init(); HUD.init(this); Missions.init(scene, this);
    Input.init(this); Minimap.init();
    this.steam = Steam.build(scene, World.places.dhaba.steam);
    this.load(hot);
    addEventListener('resize', () => this.resize());
    window.claude?.hot?.snapshot?.(() => this.saveState());
    this.mode = 'title'; Title.show(this);
    this.last = performance.now();
    const loop = now => { requestAnimationFrame(loop); if (window.__aliFreeze) { this.last = now; return; } const raw = (now - this.last) / 1000, dt = Math.min(0.05, raw); this.last = now; this.adapt(raw); this.frame(dt); };
    requestAnimationFrame(loop);
    document.getElementById('loading').hidden = true;
  },
  // adaptive quality: if frames are slow, drop bloom/MSAA, then shadows, then resolution
  adapt(raw) {
    const P = this.perf || (this.perf = { warm: 0, acc: 0, n: 0, level: 0 });
    if (this.mode !== 'play' || Pause.open) return;
    P.warm += raw; if (P.warm < 4) return;
    P.acc += raw; P.n++;
    if (P.acc < 3) return;
    const avg = P.acc / P.n; P.acc = 0; P.n = 0;
    if (avg < 1 / 30 || P.level >= 3) return;
    P.level++;
    if (P.level === 1 && Gfx.composer) Gfx.composer = null;
    else if (P.level <= 2 && Sky.sun.castShadow) { Sky.sun.castShadow = false; P.level = 2; }
    else { this.renderer.setPixelRatio(Math.max(0.75, this.renderer.getPixelRatio() * 0.75)); this.resize(); }
  },
  resize() { this.renderer.setSize(innerWidth, innerHeight); Gfx.resize(innerWidth, innerHeight, this.renderer); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); },
  spawnParked() {
    const H = World.homeDoor, spots = [
      ['bike', H.x + 4, 132, Math.PI / 2, '#c62828', {}],
      ['rickshaw', -131, 111, Math.PI, '#1f8f3a', { trim: '#ffcc00' }], ['rickshaw', -125.5, 111, Math.PI, '#1d5fb8', { trim: '#ffffff', art: 1 }],
      ['rickshaw', 101, 84, 0, '#151515', { trim: '#ffcc00', art: 2 }], ['rickshaw', 60, -95, Math.PI / 2, '#0b7a75', { trim: '#ff6a00' }],
      ['rickshaw', 16, 10, Math.PI / 2, '#1f8f3a', { trim: '#ffffff', art: 1 }], ['bike', -28, 116, 0, '#1565c0', {}], ['car', -232, 134, Math.PI / 2, '#f0f0f0', {}],
      ['bike', 120, -88, Math.PI / 2, '#222', {}], ['rickshaw', -128, -140, 0, '#1f8f3a', { trim: '#ffcc00' }],
    ];
    for (const [t, x, z, h, c, o] of spots) { const [fx, fz] = World.freeSpot(x, z, 1.2); Vehicles.add(t, fx, fz, h, c, o); }
  },
  makeAli() {
    const p = this.player, old = p.model, [k, v] = KAMEEZ_SET[this.kameezI % KAMEEZ_SET.length];
    const m = Chars.make({ kameez: k, shalwar: k, vest: v, skin: '#d9a678', scale: 1, shoes: '#6b3f1f', quiff: true });
    if (old) { const par = old.root.parent; par.remove(old.root); par.add(m.root); m.root.position.copy(old.root.position); m.root.rotation.copy(old.root.rotation); }
    else this.scene.add(m.root);
    p.model = m;
  },
  newGame() { this.money = 500; this.hour = 9; this.hourSaved = 9; Missions.done = {}; Kites.applySave([]); for (const k of Kites.pickups) { k.got = false; k.g.visible = true; } this.kameezI = 0; this.makeAli(); this.placeAtHome(); this.save(); },
  placeAtHome() { const H = World.homeDoor, p = this.player; if (p.vehicle) this.exitVehicle(true); p.x = H.x + 8; p.z = H.z + 2.4; p.heading = -Math.PI / 2 - 0.25; this.cam.yaw = p.heading; },
  saveState() { const p = this.player, v = p.vehicle; return { v: 1, money: this.money, hour: this.hour, done: Missions.done, kites: Kites.found.slice(), kameez: this.kameezI, x: v ? v.x : p.x, z: v ? v.z : p.z }; },
  save() { try { localStorage.setItem('ali-save-v1', JSON.stringify(this.saveState())); } catch (e) { } },
  load(hot) {
    let d = hot && hot.v ? hot : null;
    if (!d) try { d = JSON.parse(localStorage.getItem('ali-save-v1') || 'null'); } catch (e) { d = null; }
    this.hasSave = !!d;
    this.placeAtHome();
    if (!d) return;
    this.money = d.money ?? 500; this.hour = d.hour ?? 9; Missions.done = d.done || {}; Kites.applySave(d.kites || []); this.kameezI = d.kameez || 0; this.makeAli();
    if (typeof d.x === 'number') { const [x, z] = World.freeSpot(d.x, d.z, 0.5); this.player.x = x; this.player.z = z; }
  },
  addMoney(n) { this.money = Math.max(0, this.money + n); HUD.money(this.money, n); if (n > 0) Sfx.coin(); },
  shake(a) { this.cam.shake = Math.max(this.cam.shake, a); },
  onCrash(i) { Missions.onCrash(i); },
  onPedHit() { },

  enterVehicle(v) {
    const p = this.player; p.vehicle = v; v.parked = false; v.occupied = true; v.speed = 0;
    this.scene.remove(p.model.root); v.group.add(p.model.root);
    p.model.root.position.set(...v.def.seat); p.model.root.rotation.set(0, 0, 0);
    Chars.animate(p.model, 0, 0, 'drive', 0); this.cam.yaw = v.heading; Sfx.horn(v.def.horn, 0.6);
    HUD.toast(v.type === 'rickshaw' ? 'Rickshaw' : v.type === 'bike' ? 'Motorcycle' : 'Gaari', this.mobile ? 'Joystick se chalao · Brake button' : 'W/S chalao · A/D mudo · Space brake · H horn · E utro', '#ffcc00', 2.2);
  },
  exitVehicle(force) {
    const p = this.player, v = p.vehicle; if (!v) return;
    if (!force && Math.abs(v.speed) > 5) return;
    v.group.remove(p.model.root); this.scene.add(p.model.root);
    const lx = Math.cos(v.heading), lz = -Math.sin(v.heading), off = v.def.wid / 2 + 0.7;
    let [x, z] = [v.x + lx * off, v.z + lz * off];
    if (World.blocked(x, z, 0.4)) [x, z] = [v.x - lx * off, v.z - lz * off];
    [x, z] = World.freeSpot(x, z, 0.4);
    p.x = x; p.z = z; p.heading = v.heading; p.vx = p.vz = 0;
    v.speed = 0; v.parked = true; v.occupied = false; p.vehicle = null; Sfx.engineSet(false, 0, v.type);
    if (Missions.active && Missions.active.k === 'rickshaw' && Missions.active.pass && v.group.children.includes(Missions.active.pass.root)) { /* passenger waits in the rickshaw */ }
  },

  // ---------- interactions ----------
  interactions() {
    const p = this.player, out = Missions.interactions(p), P = World.places;
    out.push({ x: P.dhaba.x, z: P.dhaba.z, r: 3, label: 'Chai piyo (Rs 30)', act: () => this.buy(30, () => { this.chaiT = 60; HUD.toast('Kadak chai!', 'Ali ki raftaar tez · 60s', '#00a19a'); Bubbles.say(v => v.set(p.x, 2.4, p.z), 'Waah! Mazaa aa gaya!', 'Wow, that hits the spot!'); }) });
    out.push({ x: P.darzi.x, z: P.darzi.z, r: 3, label: 'Naya jora silwao (Rs 150)', act: () => this.buy(150, () => { this.kameezI++; this.makeAli(); Sfx.pickup(); HUD.toast('Naya jora!', 'Kya baat hai, dulha lag rahe ho!', '#2b59c3'); this.save(); }) });
    out.push({ x: P.minar.x, z: P.minar.z, r: 4, label: 'Minar ke upar jao (Rs 50)', act: () => this.buy(50, () => { this.mode = 'cine'; this.cineT = 0; HUD.toast('Minar-e-Pakistan', 'Lahore ka nazara', '#01411c', 2.5); }) });
    if (!p.vehicle) for (const v of Vehicles.list) if (!v.traffic && !v.occupied && U.dist2(v.x, v.z, p.x, p.z) < v.def.len / 2 + 1.6)
      out.push({ x: v.x, z: v.z, r: 99, label: v.type === 'rickshaw' ? 'Rickshaw chalao' : v.type === 'bike' ? 'Motorcycle chalao' : 'Gaari chalao', act: () => this.enterVehicle(v), veh: false, d: U.dist2(v.x, v.z, p.x, p.z) - 1 });
    return out;
  },
  buy(cost, fn) { if (this.money < cost) { HUD.toast('Paise kam hain!', 'Not enough rupees: kuch kamao pehle', '#d7263d'); Sfx.fail(); return; } this.addMoney(-cost); fn(); },
  pickInteraction() {
    const p = this.player, v = p.vehicle, x = v ? v.x : p.x, z = v ? v.z : p.z;
    let best = null, bd = 1e9;
    for (const c of this.interactions()) {
      if (v && !c.veh) continue;
      const d = c.d ?? U.dist2(c.x, c.z, x, z); if (d < (c.r === 99 ? 9 : c.r) && d < bd) { bd = d; best = c; }
    }
    if (!best && v) best = Math.abs(v.speed) < 5 ? { label: 'Utro', act: () => this.exitVehicle() } : null;
    return best;
  },
  action() {
    Sfx.resume();
    if (Dialog.open) return Dialog.next();
    if (performance.now() - (Dialog.closedAt || 0) < 450) return;
    if (this.mode === 'cricket') return Cricket.swing();
    if (this.mode !== 'play') return;
    const c = this.pickInteraction(); if (c) c.act();
  },
  horn() {
    const p = this.player;
    if (p.vehicle) Sfx.horn(p.vehicle.def.horn);
    else { Bubbles.say(v => v.set(p.x, 2.35, p.z), U.pick(['Oye!', 'Oye hoye!', 'Chalo bhai!']), ''); Sfx.tone(900, 0.25, 'sine', 0.12, 0, 300); }
  },

  // ---------- frame ----------
  frame(dt) {
    this.time += dt; const t = this.time, p = this.player, I = Input.s;
    if (this.mode === 'play' || this.mode === 'cricket' || this.mode === 'cine') { this.hour = (this.hour + dt * 24 / 720) % 24; }
    if (this.mode === 'play' && !Dialog.open && !Pause.open) {
      if (p.vehicle) {
        const v = p.vehicle;
        Vehicles.drive(v, { f: I.f || I.joyY > 0.3, b: I.b || I.joyY < -0.3, l: I.l, r: I.r, steer: -I.joyX, brake: I.jump }, dt, this);
        p.x = v.x; p.z = v.z; Sfx.engineSet(true, v.speed, v.type);
        Chars.animate(p.model, dt, 0, 'drive', t);
      } else this.updateFoot(dt);
    } else if (p.vehicle) { p.vehicle.speed = U.damp(p.vehicle.speed, 0, 3, dt); Sfx.engineSet(false, 0, p.vehicle.type); }
    else if (this.mode !== 'cricket') { Chars.animate(p.model, dt, 0, 'idle', t); p.model.root.position.set(p.x, 0.06, p.z); p.model.root.rotation.y = p.heading; }
    for (const v of Vehicles.list) if (!v.traffic) { Vehicles.syncMesh(v, t); }
    Traffic.update(dt, t, this);
    Peds.update(dt, t, this);
    Statics.update(dt, t, this);
    Pigeons.update(dt, t, p.x, p.z, !!p.vehicle || Math.hypot(p.vx, p.vz) > 5);
    World.updateKites(t); World.updateBirds(t);
    Steam.update(dt, t);
    Missions.update(dt, t);
    if (this.mode === 'cricket') { Cricket.update(dt); p.model.root.position.set(p.x, 0.06, p.z); p.model.root.rotation.y = p.heading; }
    this.chaiT = Math.max(0, this.chaiT - dt);
    this.updateCamera(dt);
    const focus = p.vehicle || p;
    Sky.update(this.hour, this.mode === 'title' ? { x: -50, z: 10 } : { x: focus.x, z: focus.z }, t);
    Gfx.updateEnv(this.renderer, this.scene, this.hour, Sky.night);
    if (this.mode !== 'title') { const P = World.places, fx = focus.x, fz = focus.z, near = (q, r) => U.clamp(1 - U.dist2(fx, fz, q.x, q.z) / r, 0, 1);
      Sfx.update(Sky.night, Math.max(near(P.anarkali.x === undefined ? P.tandoor : { x: 105, z: 10 }, 90), near(P.chowk, 80), near(P.dhaba, 40) * 0.6), fx > -260 && fx < 280 && fz > -220 && fz < 210); }
    // HUD
    if (this.mode === 'play' || this.mode === 'cricket') {
      const c = this.mode === 'play' && !Dialog.open ? this.pickInteraction() : null;
      HUD.prompt(c ? c.label : null);
      HUD.update(dt, this);
      Minimap.draw(this);
    }
    Bubbles.update(dt, this.camera, innerWidth, innerHeight);
    this.saveT += dt; if (this.saveT > 8 && this.mode === 'play') { this.saveT = 0; this.save(); }
    if (!this.noRender) Gfx.render(this.renderer, this.scene, this.camera);
  },
  updateFoot(dt) {
    const p = this.player, I = Input.s, yaw = this.cam.yaw;
    let mx = (I.r ? 1 : 0) - (I.l ? 1 : 0) + I.joyX, my = (I.f ? 1 : 0) - (I.b ? 1 : 0) + I.joyY;
    const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const dx = fx * my + rx * mx, dz = fz * my + rz * mx;
    const run = I.run || Input.joyMag > 0.95;
    const spd = (run ? 7.6 : 3.9) * (this.chaiT > 0 ? 1.4 : 1);
    p.vx = U.damp(p.vx, dx * spd, 11, dt); p.vz = U.damp(p.vz, dz * spd, 11, dt);
    const c = World.collide(p.x + p.vx * dt, p.z + p.vz * dt, 0.35); p.x = c.x; p.z = c.z;
    // parked vehicles are solid too
    for (const v of Vehicles.list) if (!v.traffic && !v.occupied && Math.abs(v.x - p.x) < 6 && Math.abs(v.z - p.z) < 6) for (const a of v.circ) { const ddx = p.x - a[0], ddz = p.z - a[1], d = Math.hypot(ddx, ddz), m = a[2] + 0.35; if (d < m && d > 1e-4) { p.x = a[0] + ddx / d * m; p.z = a[1] + ddz / d * m; } }
    const sp = Math.hypot(p.vx, p.vz);
    if (sp > 0.3) p.heading = U.dampAngle(p.heading, Math.atan2(p.vx, p.vz), 12, dt);
    if (I.jumpHit && p.y <= 0.001) { p.vy = 6.3; }
    I.jumpHit = false;
    p.vy -= 20 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (p.y === 0 && p.vy < 0) p.vy = 0;
    p.model.root.position.set(p.x, 0.06 + p.y, p.z); p.model.root.rotation.y = p.heading;
    Chars.animate(p.model, dt, sp, p.y > 0.05 ? 'jump' : 'walk', this.time);
  },
  updateCamera(dt) {
    const cam = this.camera, C = this.cam, p = this.player, v = p.vehicle;
    if (this.mode === 'title') {
      const a = this.time * 0.05; cam.position.set(-50 + Math.sin(a) * 175, 75, 10 + Math.cos(a) * 175); cam.lookAt(-50, 5, 10); return;
    }
    if (this.mode === 'cricket') return Cricket.camera(cam);
    if (this.mode === 'cine') {
      this.cineT += dt; const M = World.minarTop, a = this.cineT * 0.22 + C.yaw, r = 9 + this.cineT * 2.5, k = U.smooth(U.clamp(this.cineT / 2, 0, 1));
      cam.position.set(M.x + Math.sin(a) * r, U.lerp(4, M.y + 4, k), M.z + Math.cos(a) * r); cam.lookAt(M.x - Math.sin(a) * 60, U.lerp(30, 8, k), M.z - Math.cos(a) * 60);
      if (this.cineT > 11) { this.mode = 'play'; }
      return;
    }
    const tx = v ? v.x : p.x, tz = v ? v.z : p.z, ty = v ? 1.7 : 1.45 + p.y * 0.4;
    C.manualT -= dt;
    const moving = v ? Math.abs(v.speed) > 1.5 : Math.hypot(p.vx, p.vz) > 0.6;
    if (C.manualT <= 0 && moving) C.yaw = U.dampAngle(C.yaw, v ? v.heading : p.heading, v ? 2.6 : 0.9, dt);
    const portrait = innerWidth < innerHeight, dist = (v ? v.def.cam + Math.abs(v.speed) * 0.08 : C.dist) * (portrait ? 1.3 : 1), pitch = v ? Math.max(C.pitch, 0.2) : C.pitch;
    const ox = -Math.sin(C.yaw) * Math.cos(pitch) * dist, oz = -Math.cos(C.yaw) * Math.cos(pitch) * dist, oy = Math.sin(pitch) * dist;
    let k = 1;
    for (let i = 1; i <= 10; i++) { const f = i / 10; if (World.camBlocked(tx + ox * f, tz + oz * f, ty + oy * f)) { k = Math.max(0.12, (i - 1.5) / 10); break; } }
    C.k = k < C.k ? k : U.damp(C.k, k, 3, dt);
    C.shake = Math.max(0, C.shake - dt * 2.5); const sh = C.shake * 0.35;
    cam.position.set(tx + ox * C.k + (Math.random() - 0.5) * sh, ty + oy * C.k + 0.2 + (Math.random() - 0.5) * sh, tz + oz * C.k + (Math.random() - 0.5) * sh);
    cam.lookAt(tx, ty, tz);
    const fovT = (innerWidth < innerHeight ? 72 : 60) + (v ? Math.min(14, Math.abs(v.speed) * 0.5) : 0); cam.fov = U.damp(cam.fov, fovT, 3, dt); cam.updateProjectionMatrix();
  }
};

World.camBlocked = function (x, z, y) {
  if (y > 22) return false;
  const a = this.grid.get(Math.floor(x / this.CELL) * 10007 + Math.floor(z / this.CELL)); if (!a) return false;
  for (const c of a) {
    if (c.tag === 'tree' || c.tag === 'pool' || c.tag === 'pond' || c.tag === 'water' || c.tag === 'rail' || c.tag === 'cart' || c.tag === 'charpai' || c.tag === 'npc' || c.tag === 'tandoor' || c.tag === 'counter' || c.tag === 'pav' || c.tag === undefined) continue;
    if (c.t === 'b' ? (x > c.minX - 0.2 && x < c.maxX + 0.2 && z > c.minZ - 0.2 && z < c.maxZ + 0.2) : Math.hypot(x - c.x, z - c.z) < c.r + 0.2) return true;
  }
  return false;
};

// ---------- chai steam ----------
const Steam = {
  build(scene, at) {
    const n = 14, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.5, transparent: true, opacity: 0.5, depthWrite: false, map: Tex.radial(), sizeAttenuation: true }));
    this.at = at; this.n = n; this.ph = Array.from({ length: n }, (_, i) => i / n); scene.add(this.pts); return this;
  },
  update(dt, t) {
    const a = this.pts.geometry.attributes.position;
    for (let i = 0; i < this.n; i++) { const k = (t * 0.35 + this.ph[i]) % 1; a.setXYZ(i, this.at[0] + Math.sin(k * 6 + i) * 0.15 * k, this.at[1] + k * 1.6, this.at[2] + Math.cos(k * 5 + i) * 0.15 * k); }
    a.needsUpdate = true;
  }
};

// ---------- input ----------
const Input = {
  s: { f: false, b: false, l: false, r: false, run: false, jump: false, jumpHit: false, joyX: 0, joyY: 0 }, joyMag: 0,
  init(game) {
    const s = this.s, K = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
    addEventListener('keydown', e => {
      if (game.mode === 'title') { if (e.code === 'Enter' || e.code === 'Space') Title.play(); return; }
      if (K[e.code]) { s[K[e.code]] = true; e.preventDefault(); }
      if (e.repeat) return;
      if (e.code === 'Space') { e.preventDefault(); if (Dialog.open) Dialog.next(); else if (game.mode === 'cricket') Cricket.swing(); else { s.jump = true; s.jumpHit = true; } }
      if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') { e.preventDefault(); game.action(); }
      if (e.code === 'KeyH') game.horn();
      if (e.code === 'KeyM') Minimap.toggleBig();
      if (e.code === 'Escape' || e.code === 'KeyP') { if (Minimap.bigOpen) Minimap.toggleBig(); else Pause.toggle(); }
    });
    addEventListener('keyup', e => { if (K[e.code]) s[K[e.code]] = false; if (e.code === 'Space') s.jump = false; });
    addEventListener('blur', () => { for (const k of ['f', 'b', 'l', 'r', 'run', 'jump']) s[k] = false; });
    const el = game.renderer.domElement; let look = null, joy = null, lx = 0, ly = 0;
    const joyEl = document.getElementById('joy'), knob = joyEl.querySelector('i');
    el.addEventListener('pointerdown', e => {
      Sfx.resume();
      if (game.mode === 'cricket' && !(e.pointerType === 'touch' && e.clientX < innerWidth * 0.4)) { Cricket.swing(); return; }
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && !joy) {
        joy = { id: e.pointerId, x: e.clientX, y: e.clientY }; joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px'; joyEl.classList.add('on');
      } else if (!look) { look = e.pointerId; lx = e.clientX; ly = e.clientY; }
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (joy && e.pointerId === joy.id) {
        let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const d = Math.hypot(dx, dy), R = 52; if (d > R) { dx *= R / d; dy *= R / d; }
        knob.style.transform = `translate(${dx}px,${dy}px)`; s.joyX = dx / R; s.joyY = -dy / R; this.joyMag = Math.min(1, d / R);
      } else if (e.pointerId === look) {
        const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
        const k = e.pointerType === 'touch' ? 0.007 : 0.005;
        game.cam.yaw -= dx * k; game.cam.pitch = U.clamp(game.cam.pitch + dy * k * 0.7, 0.05, 1.15); game.cam.manualT = 2.2;
      }
    });
    const up = e => { if (joy && e.pointerId === joy.id) { joy = null; s.joyX = s.joyY = 0; this.joyMag = 0; knob.style.transform = ''; joyEl.classList.remove('on'); } if (e.pointerId === look) look = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { game.cam.dist = U.clamp(game.cam.dist + e.deltaY * 0.005, 3, 12); }, { passive: true });
    el.addEventListener('contextmenu', e => e.preventDefault());
    const btn = (id, down, upf) => { const b = document.getElementById(id); b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sfx.resume(); b.classList.add('down'); down(); }); const u = () => { b.classList.remove('down'); upf && upf(); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); b.addEventListener('pointerleave', u); };
    btn('tAct', () => game.action());
    btn('tJump', () => { if (Dialog.open) Dialog.next(); else if (game.mode === 'cricket') Cricket.swing(); else { s.jump = true; s.jumpHit = true; } }, () => { s.jump = false; });
    btn('tRun', () => { s.run = true; }, () => { s.run = false; });
    btn('tHorn', () => game.horn());
  }
};

// ---------- HUD ----------
const HUD = {
  init(game) {
    const $ = id => document.getElementById(id); this.g = game; game.hud = this;
    Object.assign(this, { moneyEl: $('money'), clockEl: $('clock'), objEl: $('objective'), arrowEl: $('arrow'), distEl: $('odist'), promptEl: $('prompt'), toastEl: $('toast'), timerEl: $('timer'), kitesEl: $('kites'), boostEl: $('boost'), speedEl: $('speed'), crEl: $('cricket'), crMsg: $('crmsg'), hintEl: $('hint'), jumpLbl: $('tJump') });
    this.queue = []; this.toastT = 0; this.hintT = 0; this.money(game.money, 0);
    $('hud').hidden = true;
    $('btnMap').addEventListener('click', () => Minimap.toggleBig());
    $('btnPause').addEventListener('click', () => Pause.toggle());
    $('bigmap').addEventListener('click', () => Minimap.toggleBig());
  },
  money(v, d) { this.moneyEl.textContent = 'Rs ' + v.toLocaleString('en-PK'); if (d) { this.moneyEl.classList.remove('pop'); void this.moneyEl.offsetWidth; this.moneyEl.classList.add('pop'); } },
  objective(o) {
    this.obj = o; this.objEl.hidden = !o;
    if (o) { this.objEl.querySelector('b').textContent = o.ur; this.objEl.querySelector('i').textContent = o.en; }
  },
  toast(title, sub, color, dur = 2.8) { this.queue.push([title, sub, color, dur]); },
  timer(f, text) { if (f === null || f === undefined) { this.timerEl.hidden = true; return; } this.timerEl.hidden = false; this.timerEl.querySelector('span').style.width = (f * 100).toFixed(1) + '%'; this.timerEl.querySelector('b').textContent = text; this.timerEl.classList.toggle('cold', f < 0.25); },
  hint(ur, en) { this.hintEl.hidden = false; this.hintEl.textContent = ur + ' · ' + en; this.hintT = 0.3; },
  prompt(label) {
    if (label === this.lastPrompt) return; this.lastPrompt = label;
    this.promptEl.hidden = !label; if (label) this.promptEl.querySelector('span').textContent = label;
    document.getElementById('tAct').classList.toggle('ready', !!label);
  },
  cricket(c) {
    this.crEl.hidden = !c; if (!c) { this.crMsg.hidden = true; return; }
    this.crEl.querySelector('.runs').textContent = c.runs + '/' + c.wk;
    this.crEl.querySelector('.need').textContent = Math.max(0, 30 - c.runs) + ' runs chahiye · ' + c.balls + ' gendein baqi';
  },
  cricketMsg(big, small) { this.crMsg.hidden = false; this.crMsg.querySelector('b').textContent = big; this.crMsg.querySelector('i').textContent = small; this.crMsg.classList.remove('show'); void this.crMsg.offsetWidth; this.crMsg.classList.add('show'); clearTimeout(this.crT); this.crT = setTimeout(() => this.crMsg.hidden = true, 2000); },
  update(dt, g) {
    const h = Math.floor(g.hour), m = Math.floor((g.hour - h) * 60), ap = h < 12 ? 'AM' : 'PM', hh = h % 12 || 12;
    const ct = hh + ':' + String(m - m % 5).padStart(2, '0') + ' ' + ap; if (ct !== this.lastClock) { this.lastClock = ct; this.clockEl.textContent = ct; this.clockEl.classList.toggle('night', Sky.night > 0.5); }
    const kt = 'Patang ' + Kites.found.length + '/' + Kites.pickups.length; if (kt !== this.lastK) { this.lastK = kt; this.kitesEl.textContent = kt; }
    this.boostEl.hidden = g.chaiT <= 0; if (g.chaiT > 0) this.boostEl.textContent = 'Chai ' + Math.ceil(g.chaiT) + 's';
    const v = g.player.vehicle; this.speedEl.hidden = !v; if (v) this.speedEl.firstChild.textContent = Math.round(Math.abs(v.speed) * 3.6);
    this.jumpLbl.textContent = g.mode === 'cricket' ? 'Shot' : v ? 'Brake' : 'Jump';
    if (this.obj) {
      const p = v || g.player, dx = this.obj.x - p.x, dz = this.obj.z - p.z, yaw = g.cam.yaw;
      const fx = dx * Math.sin(yaw) + dz * Math.cos(yaw), rx = dx * -Math.cos(yaw) + dz * Math.sin(yaw);
      this.arrowEl.style.transform = `rotate(${Math.atan2(rx, fx)}rad)`; this.distEl.textContent = Math.round(Math.hypot(dx, dz)) + ' m';
    }
    this.hintT -= dt; if (this.hintT <= 0) this.hintEl.hidden = true;
    this.toastT -= dt;
    if (this.toastT <= 0) {
      this.toastEl.classList.remove('show');
      if (this.queue.length && this.toastT < -0.35) {
        const [t, s, c, d] = this.queue.shift(); this.toastEl.querySelector('b').textContent = t; this.toastEl.querySelector('i').textContent = s; this.toastEl.style.setProperty('--tc', c || '#ffcc00');
        this.toastEl.classList.add('show'); this.toastT = d;
      }
    }
  }
};

// ---------- minimap + big map ----------
const Minimap = {
  S: 2, X0: -300, Z0: -245, W: 620, H: 545, bigOpen: false,
  init() {
    const c = this.base = Tex.canvas(this.W * this.S, this.H * this.S), x = c.getContext('2d'), S = this.S;
    const R = (x0, x1, z0, z1, col) => { x.fillStyle = col; x.fillRect((x0 - this.X0) * S, (z0 - this.Z0) * S, (x1 - x0) * S, (z1 - z0) * S); };
    R(this.X0, this.X0 + this.W, this.Z0, this.Z0 + this.H, '#d8c6a2');
    const fill = { water: '#5aa7c2', park: '#93c06a', old: '#cdb48e', gali: '#cbb894', bazaar: '#e8c48a', mosque: '#c9785c', fort: '#d4b98e' };
    for (const s of World.mapShapes) if (fill[s.t]) R(s.x0, s.x1, s.z0, s.z1, fill[s.t]);
    for (const s of World.mapShapes) if (s.t === 'road') R(s.x0, s.x1, s.z0, s.z1, '#56565c');
    x.fillStyle = '#7fae55'; for (const s of World.mapShapes) if (s.t === 'tree') { x.beginPath(); x.arc((s.x - this.X0) * S, (s.z - this.Z0) * S, 2.2 * S, 0, 7); x.fill(); }
    for (const c2 of World.colliders) {
      if (c2.t !== 'b') { if (c2.tag === 'minaret' || c2.tag === 'minar' || c2.tag === 'fort' || c2.tag === 'wall') { x.fillStyle = c2.tag === 'minar' ? '#ffffff' : '#a04a2c'; x.beginPath(); x.arc((c2.x - this.X0) * S, (c2.z - this.Z0) * S, c2.r * S, 0, 7); x.fill(); } continue; }
      const col = c2.tag === 'b' || c2.tag === 'house' ? '#f4ecdc' : c2.tag === 'mosque' || c2.tag === 'fort' || c2.tag === 'wall' || c2.tag === 'gate' ? '#a04a2c' : c2.tag === 'water' ? null : c2.tag === 'pav' || c2.tag === 'mosque2' ? '#e9d9bd' : null;
      if (col) R(c2.minX, c2.maxX, c2.minZ, c2.maxZ, col);
    }
    this.mini = document.getElementById('minimap'); this.mctx = this.mini.getContext('2d');
    this.big = document.getElementById('bigmap'); this.bcan = this.big.querySelector('canvas'); this.bctx = this.bcan.getContext('2d');
  },
  icons(g) {
    const out = [];
    if (!Missions.active) for (const k in Missions.defs) { const d = Missions.defs[k]; out.push({ x: d.at.x, z: d.at.z, c: d.color, l: d.letter, done: Missions.done[k] }); }
    out.push({ x: World.places.dhaba.x, z: World.places.dhaba.z, c: '#00a19a', l: 'Ch', small: true });
    out.push({ x: World.places.darzi.x, z: World.places.darzi.z, c: '#2b59c3', l: 'D', small: true });
    if (Missions.objective) out.push({ x: Missions.objective.x, z: Missions.objective.z, c: '#ffe14d', l: '!', obj: true });
    return out;
  },
  draw(g) {
    if ((this.f = (this.f || 0) + 1) % 2) return;
    const cv = this.mini, ctx = this.mctx, dpr = Math.min(2, devicePixelRatio || 1), size = cv.clientWidth;
    if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
    const W = cv.width, p = g.player.vehicle || g.player, zoom = (g.player.vehicle ? 0.75 : 1.1) * dpr / this.S * 1.0;
    const yaw = g.cam.yaw, rot = -Math.PI / 2 - Math.atan2(Math.cos(yaw), Math.sin(yaw));
    ctx.save(); ctx.clearRect(0, 0, W, W); ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2, 0, 7); ctx.clip();
    ctx.fillStyle = '#d8c6a2'; ctx.fillRect(0, 0, W, W);
    ctx.translate(W / 2, W / 2); ctx.rotate(rot); ctx.scale(zoom, zoom);
    ctx.drawImage(this.base, -(p.x - this.X0) * this.S, -(p.z - this.Z0) * this.S);
    ctx.restore();
    const cos = Math.cos(rot), sin = Math.sin(rot), sc = zoom * this.S;
    for (const ic of this.icons(g)) {
      let dx = (ic.x - p.x) * sc, dy = (ic.z - p.z) * sc, sx = dx * cos - dy * sin, sy = dx * sin + dy * cos;
      const d = Math.hypot(sx, sy), lim = W / 2 - 9 * dpr; if (d > lim) { if (!ic.obj && !ic.l.match(/[NRC]/)) continue; sx *= lim / d; sy *= lim / d; }
      this.icon(ctx, W / 2 + sx, W / 2 + sy, ic, dpr * (ic.small ? 0.8 : 1));
    }
    // player arrow
    const ph = (g.player.vehicle ? g.player.vehicle.heading : g.player.heading) - yaw;
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(-ph); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#01411c'; ctx.lineWidth = 2 * dpr;
    ctx.beginPath(); ctx.moveTo(0, -8 * dpr); ctx.lineTo(6 * dpr, 6 * dpr); ctx.lineTo(0, 3 * dpr); ctx.lineTo(-6 * dpr, 6 * dpr); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    // north marker
    const nx = Math.sin(rot) * (W / 2 - 8 * dpr), ny = -Math.cos(rot) * (W / 2 - 8 * dpr);
    ctx.fillStyle = '#01411c'; ctx.font = `800 ${11 * dpr}px "Baloo 2", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', W / 2 + nx, W / 2 + ny);
  },
  icon(ctx, x, y, ic, s) {
    ctx.beginPath(); ctx.arc(x, y, 8 * s, 0, 7); ctx.fillStyle = ic.c; ctx.fill(); ctx.lineWidth = 2 * s; ctx.strokeStyle = '#1a1a1a'; ctx.stroke();
    ctx.fillStyle = '#111'; ctx.font = `800 ${10 * s}px "Baloo 2", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ic.l, x, y + 0.5 * s);
  },
  toggleBig() {
    this.bigOpen = !this.bigOpen; this.big.hidden = !this.bigOpen; if (!this.bigOpen) return;
    const g = Game, cv = this.bcan, dpr = Math.min(2, devicePixelRatio || 1), box = this.big.getBoundingClientRect();
    const sc = Math.min((box.width - 32) / this.W, (box.height - 90) / this.H);
    cv.style.width = this.W * sc + 'px'; cv.style.height = this.H * sc + 'px'; cv.width = this.W * sc * dpr; cv.height = this.H * sc * dpr;
    const ctx = this.bctx, k = sc * dpr; ctx.drawImage(this.base, 0, 0, cv.width, cv.height);
    const P = (x, z) => [(x - this.X0) * k, (z - this.Z0) * k];
    const labels = [['Badshahi Masjid', -195, -205], ['Shahi Qila', -50, -205], ['Minar-e-Pakistan', 105, -212], ['Androon Shehar', -50, -60], ['Anarkali', 105, -66], ['Ali ka Ghar', World.homeDoor.x, 112], ['Nehar (Canal)', 40, 176], ['Darya-e-Ravi', 0, -238], ['Mall Road', 220, -66], ['Gulberg', 40, 250]];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [n, x, z] of labels) { const [a, b] = P(x, z); ctx.font = `800 ${Math.max(11, 13 * sc) * dpr}px "Baloo 2", sans-serif`; ctx.lineWidth = 4 * dpr; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.strokeText(n, a, b); ctx.fillStyle = '#01411c'; ctx.fillText(n, a, b); }
    for (const ic of this.icons(g)) { const [a, b] = P(ic.x, ic.z); this.icon(ctx, a, b, ic, dpr * 1.1); }
    const p = g.player.vehicle || g.player, [a, b] = P(p.x, p.z), h = g.player.vehicle ? g.player.vehicle.heading : g.player.heading;
    ctx.save(); ctx.translate(a, b); ctx.rotate(Math.PI - h); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#e6007e'; ctx.lineWidth = 3 * dpr;
    ctx.beginPath(); ctx.moveTo(0, -11 * dpr); ctx.lineTo(8 * dpr, 8 * dpr); ctx.lineTo(0, 4 * dpr); ctx.lineTo(-8 * dpr, 8 * dpr); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
};

// ---------- title + pause ----------
const Title = {
  show(g) {
    this.g = g; g.hourSaved = g.hour; g.hour = 17.4;
    const el = document.getElementById('title'); el.hidden = false;
    document.getElementById('play').textContent = g.hasSave ? 'Jaari rakho · Continue' : 'Khelo · Play';
    document.getElementById('newgame').hidden = !g.hasSave;
    document.getElementById('play').onclick = () => this.play();
    document.getElementById('newgame').onclick = () => { g.newGame(); this.play(); };
  },
  play() {
    const g = this.g; if (g.mode !== 'title') return;
    Sfx.init(); Sfx.resume();
    document.getElementById('title').hidden = true; document.getElementById('hud').hidden = false;
    g.hour = g.hasSave ? g.hourSaved : 9; g.mode = 'play'; g.cam.yaw = g.player.heading;
    if (!Missions.done.naan) Missions.setObjective(World.places.home, 'Ammi bula rahi hain, ghar jao', 'Ammi is calling you, go home');
    HUD.toast('Lahore mein khush aamdeed!', g.mobile ? 'Left: chalo · Right: dekho · E: baat karo / gaari' : 'WASD chalo · Shift bhaago · E baat karo / gaari · M naqsha', '#ffcc00', 5);
  }
};
const Pause = {
  open: false,
  toggle() {
    if (Game.mode === 'title') return;
    this.open = !this.open; const el = document.getElementById('pause'); el.hidden = !this.open;
    if (this.open) {
      document.getElementById('pSound').textContent = Sfx.muted ? 'Awaaz: Band · Sound off' : 'Awaaz: On · Sound on';
      const pm = document.getElementById('pMusic'); pm.textContent = Sfx.musicOn ? 'Music: On' : 'Music: Off'; pm.onclick = () => { Sfx.musicOn = !Sfx.musicOn; pm.textContent = Sfx.musicOn ? 'Music: On' : 'Music: Off'; };
      document.getElementById('pResume').onclick = () => this.toggle();
      document.getElementById('pSound').onclick = () => { Sfx.setMuted(!Sfx.muted); document.getElementById('pSound').textContent = Sfx.muted ? 'Awaaz: Band · Sound off' : 'Awaaz: On · Sound on'; };
      const ng = document.getElementById('pNew'); ng.textContent = 'Naya khel · New game'; ng.dataset.sure = '';
      ng.onclick = () => { if (!ng.dataset.sure) { ng.dataset.sure = '1'; ng.textContent = 'Pakka? Sab mit jaye ga · Tap again'; return; } Game.newGame(); this.toggle(); };
    }
  }
};

// ---------- boot ----------
{
  const start = hot => {
    const fonts = document.fonts ? Promise.all([document.fonts.load('38px "Noto Nastaliq Urdu"', 'علی'), document.fonts.load('800 17px "Baloo 2"', 'ALI')]) : Promise.resolve();
    Promise.race([fonts, new Promise(r => setTimeout(r, 3000))]).catch(() => { }).then(() => {
      try { Game.init(hot); } catch (e) { console.error(e); const l = document.getElementById('loading'); l.hidden = false; l.querySelector('b').textContent = 'Oho! Game load nahi hui.'; l.querySelector('i').textContent = 'Your browser needs WebGL to play. Try Chrome or another device.'; }
    });
  };
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
