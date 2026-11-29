// ALI - people: Ali, pedestrians, shopkeepers, kids, pigeons and speech bubbles.
'use strict';

const Chars = {
  cache: {},
  mat(c) { return this.cache[c] || (this.cache[c] = new THREE.MeshLambertMaterial({ color: c })); },
  G: null, vmat: null,
  initGeo() {
    this.G = {
      bat: new THREE.BoxGeometry(0.09, 0.7, 0.035).translate(0, -0.5, 0), handle: new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6).translate(0, -0.06, 0),
    };
  },
  SKIN: ['#d9a77c', '#c99569', '#e3b48a', '#b9845a', '#edc39b', '#a87550'],
  KAMEEZ: ['#f2f2ee', '#9fd0f0', '#e8d9b0', '#c9c9c9', '#7fa7c9', '#b6d7a8', '#d8b4a0', '#4c6b8a', '#8b6e4e', '#2e3b4e', '#ddd0f0', '#f4c27a', '#a33b3b', '#335c3e'],
  WOMEN: ['#e6007e', '#ffb000', '#00a19a', '#8e2c8e', '#d7263d', '#2b59c3', '#ff7f50', '#5aa469', '#f7d046', '#c2185b'],
  ORDER: ['body', 'hips', 'legL', 'shinL', 'legR', 'shinR', 'torso', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'head'],
  shade(c, k) { const col = new THREE.Color(c); col.multiplyScalar(k); return '#' + col.getHexString(); },
  // One skinned mesh per person: rigid parts bound to a small bone rig (one draw call each).
  make(o = {}) {
    if (!this.G) this.initGeo();
    if (!this.vmat) this.vmat = Gfx.M({ roughness: 0.78 });
    const skin = o.skin || U.pick(this.SKIN), kameez = o.kameez || U.pick(this.KAMEEZ), shalwar = o.shalwar || (U.R() < 0.6 ? kameez : U.pick(['#f2f2ee', '#c9c9c9', '#2e2e2e']));
    const hair = o.hair || (o.old ? '#d6d6d6' : '#1d1612'), kd = this.shade(kameez, 0.85), dup = o.female ? (o.dupColor = o.dupColor || o.dupatta || U.pick(this.WOMEN)) : null;
    const B = {}, bone = (n, par, x, y, z) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); if (par) B[par].add(b); B[n] = b; };
    bone('body', null, 0, 0, 0); bone('hips', 'body', 0, 0.95, 0);
    bone('legL', 'hips', 0.1, 0, 0); bone('shinL', 'legL', 0, -0.44, 0); bone('legR', 'hips', -0.1, 0, 0); bone('shinR', 'legR', 0, -0.44, 0);
    bone('torso', 'body', 0, 0.95, 0);
    bone('armL', 'torso', 0.235, 0.47, 0); bone('foreL', 'armL', 0, -0.29, 0); bone('handL', 'foreL', 0, -0.25, 0);
    bone('armR', 'torso', -0.235, 0.47, 0); bone('foreR', 'armR', 0, -0.29, 0); bone('handR', 'foreR', 0, -0.25, 0);
    bone('head', 'torso', 0, 0.6, 0);
    B.body.updateMatrixWorld(true);
    const parts = [], ORD = this.ORDER;
    const add = (g, color, bn, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(U.mat(x, y, z, ry, rx, rz, sx, sy, sz)); g.applyMatrix4(B[bn].matrixWorld); parts.push([g, color, ORD.indexOf(bn)]);
    };
    const cap = (r, l, s = 7) => new THREE.CapsuleGeometry(r, l, 2, s), sph = (r, ws = 9, hs = 7, t0 = 0, tl = Math.PI) => new THREE.SphereGeometry(r, Math.min(ws, 14), Math.min(hs, 10), 0, Math.PI * 2, t0, tl);
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 12);
    // legs: shalwar (baggy) + chappal
    for (const [L, S] of [['legL', 'shinL'], ['legR', 'shinR']]) {
      add(cap(0.088, 0.26), shalwar, L, 0, -0.2, 0);
      add(new THREE.CylinderGeometry(0.098, 0.072, 0.38, 10), shalwar, S, 0, -0.19, 0);
      add(new THREE.CylinderGeometry(0.068, 0.068, 0.04, 10), this.shade(shalwar, 0.9), S, 0, -0.38, 0);
      add(cap(0.038, 0.1, 6), skin, S, 0, -0.425, 0.045, Math.PI / 2);
      add(new THREE.BoxGeometry(0.11, 0.022, 0.25), o.shoes || '#5a3a22', S, 0, -0.455, 0.05);
      add(new THREE.BoxGeometry(0.1, 0.02, 0.05), o.shoes || '#5a3a22', S, 0, -0.425, 0.08);
    }
    // kameez body (lathe), collar, placket, optional waistcoat
    const hem = o.female ? -0.5 : -0.42;
    add(lathe([[0.001, hem], [o.female ? 0.33 : 0.3, hem], [0.27, -0.2], [0.232, 0.0], [0.205, 0.12], [0.214, 0.3], [0.208, 0.42], [0.165, 0.5], [0.06, 0.56], [0.001, 0.56]]), kameez, 'torso', 0, 0, 0, 0, 0, 0, 1, 1, 0.72);
    add(new THREE.CylinderGeometry(0.068, 0.078, 0.05, 12), kd, 'torso', 0, 0.55, 0);
    if (!o.female) { add(new THREE.BoxGeometry(0.035, 0.22, 0.01), kd, 'torso', 0, 0.38, 0.152); for (let i = 0; i < 3; i++) add(sph(0.009, 6, 4), '#f6f2e6', 'torso', 0, 0.45 - i * 0.07, 0.158); }
    if (o.vest) { add(lathe([[0.226, 0.04], [0.224, 0.3], [0.218, 0.42], [0.18, 0.5], [0.12, 0.535]]), o.vest, 'torso', 0, 0, 0, 0, 0, 0, 1, 1, 0.76); for (let i = 0; i < 4; i++) add(sph(0.011, 6, 4), '#d9b45a', 'torso', 0, 0.42 - i * 0.09, 0.168); }
    add(new THREE.CylinderGeometry(0.05, 0.056, 0.1, 10), skin, 'torso', 0, 0.6, 0);
    if (o.female) { add(new THREE.BoxGeometry(0.3, 0.6, 0.02), dup, 'torso', 0, 0.22, -0.165, 0.05); add(new THREE.TorusGeometry(0.2, 0.032, 6, 14, Math.PI), dup, 'torso', 0, 0.36, 0.02, 0.35, 0, Math.PI, 1, 1, 0.8); }
    // arms: sleeve, elbow, cuff, hand
    for (const [A, F, H] of [['armL', 'foreL', 'handL'], ['armR', 'foreR', 'handR']]) {
      add(cap(0.064, 0.2), kameez, A, 0, -0.14, 0);
      add(cap(0.058, 0.15), kameez, F, 0, -0.1, 0);
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 10), kd, F, 0, -0.2, 0);
      add(sph(0.048, 10, 8), skin, H, 0, -0.04, 0.005, 0, 0, 0, 0.78, 1.15, 0.6);
      add(cap(0.016, 0.04, 5), skin, H, A === 'armL' ? -0.03 : 0.03, -0.02, 0.03, 0.4);
    }
    // head
    const hs = o.kid ? 1.12 : 1;
    const H = (g, c, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => add(g, c, 'head', x * hs, y * hs, z * hs, rx, ry, rz, sx * hs, sy * hs, sz * hs);
    H(sph(0.118, 18, 14), skin, 0, 0.14, 0, 0, 0, 0, 1, 1.1, 1.04);
    H(sph(0.088, 12, 8), skin, 0, 0.075, 0.025, 0, 0, 0, 1, 0.82, 1);
    for (const sx of [1, -1]) {
      H(sph(0.03, 8, 6), skin, sx * 0.117, 0.135, 0, 0, 0, 0, 0.5, 1, 0.8);
      H(sph(0.021, 10, 8), '#f6f3ea', sx * 0.042, 0.152, 0.098);
      H(sph(0.012, 8, 6), '#2a1a10', sx * 0.042, 0.152, 0.115);
      H(new THREE.BoxGeometry(0.05, 0.012, 0.012), hair === '#d6d6d6' ? '#bdbdbd' : '#22180f', sx * 0.044, 0.187, 0.111, 0, 0, sx * -0.12);
    }
    H(sph(0.022, 8, 6), this.shade(skin, 0.97), 0, 0.118, 0.12, 0, 0, 0, 0.9, 1.35, 1);
    if (!o.stache && !o.beard) H(new THREE.BoxGeometry(0.046, 0.01, 0.01), '#8a4235', 0, 0.072, 0.108);
    if (!o.female) {
      H(sph(0.126, 16, 10, 0, 1.25), hair, 0, 0.152, -0.008, -0.28, 0, 0, 1, 1.08, 1.08);
      for (const sx of [1, -1]) H(new THREE.BoxGeometry(0.018, 0.06, 0.05), hair, sx * 0.112, 0.13, -0.005);
      if (o.quiff) H(sph(0.06, 10, 8), hair, 0, 0.255, 0.05, -0.3, 0, 0, 1.55, 0.7, 1.2);
    }
    if (o.stache) H(cap(0.013, 0.065, 5), hair, 0, 0.092, 0.113, 0, 0, Math.PI / 2);
    if (o.beard) H(sph(0.112, 14, 8, Math.PI * 0.52, Math.PI * 0.48), hair, 0, 0.13, 0.01, 0, 0, 0, 1.03, 1.12, 1.08);
    if (o.topi) { H(new THREE.CylinderGeometry(0.112, 0.118, 0.07, 16), '#f4f4f0', 0, 0.262, -0.005); }
    if (o.pagri) { H(new THREE.TorusGeometry(0.11, 0.045, 8, 18), o.pagri, 0, 0.245, 0, Math.PI / 2); H(sph(0.1, 12, 8, 0, Math.PI / 2), o.pagri, 0, 0.255, 0); }
    if (o.female) {
      H(sph(0.126, 16, 10, 0, 1.4), '#1d1612', 0, 0.15, -0.01, -0.3, 0, 0, 1, 1.06, 1.06);
      H(sph(0.148, 18, 12, 0, 2.15), dup, 0, 0.13, -0.02, -0.62, 0, 0, 1.06, 1.12, 1.14);
      H(new THREE.BoxGeometry(0.3, 0.32, 0.02), dup, 0, -0.08, -0.12, 0.18);
      H(cap(0.05, 0.24, 6), '#1d1612', 0, -0.04, -0.1, 0.12);
    }
    // merge into one skinned geometry
    let n = 0; for (const [g] of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    let off = 0; const c = new THREE.Color();
    for (const [g, color, bi] of parts) {
      const k = g.attributes.position.count; pos.set(g.attributes.position.array, off * 3); nor.set(g.attributes.normal.array, off * 3); c.set(color);
      for (let i = 0; i < k; i++) { const j = off + i; col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b; si[j * 4] = bi; sw[j * 4] = 1; }
      off += k; g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4);
    const mesh = new THREE.SkinnedMesh(geo, this.vmat); mesh.add(B.body); mesh.bind(new THREE.Skeleton(ORD.map(k => B[k])));
    mesh.castShadow = true; mesh.receiveShadow = false;
    const root = new THREE.Group(); root.add(mesh);
    const s = o.kid ? 0.66 : (o.scale || U.rand(0.95, 1.05));
    root.scale.setScalar(s);
    return Object.assign({ root, mesh, opts: o, phase: U.rand(0, 6), scale: s }, B);
  },
  // Bake a posed person into a GeoBuilder (drivers/passengers that never animate).
  bake(p, gb, matrix) {
    p.root.updateMatrixWorld(true); const sk = p.mesh.skeleton, geo = p.mesh.geometry;
    const rootInv = new THREE.Matrix4().copy(p.root.matrixWorld).invert(), fin = new THREE.Matrix4().multiplyMatrices(matrix, p.root.matrix);
    const mats = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(fin, new THREE.Matrix4().multiplyMatrices(rootInv, new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]))));
    const nms = mats.map(m => new THREE.Matrix3().getNormalMatrix(m));
    const P = geo.attributes.position, N = geo.attributes.normal, SI = geo.attributes.skinIndex, n = P.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const b = SI.getX(i); v.fromBufferAttribute(P, i).applyMatrix4(mats[b]); pos.set([v.x, v.y, v.z], i * 3); v.fromBufferAttribute(N, i).applyMatrix3(nms[b]).normalize(); nor.set([v.x, v.y, v.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', geo.attributes.color.clone()); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(0.01), 2));
    gb.parts.push(g);
  },
  // pose: 'walk' (speed), 'idle', 'sit', 'drive', 'wave', 'talk', 'jump', 'fall'
  animate(p, dt, speed, pose = 'walk', t = 0) {
    const r = p;
    r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0); r.torso.rotation.set(0, 0, 0); r.hips.rotation.set(0, 0, 0); r.head.rotation.set(0, 0, 0);
    for (const k of ['legL', 'legR', 'shinL', 'shinR', 'armL', 'armR', 'foreL', 'foreR']) r[k].rotation.set(0, 0, 0);
    r.armL.rotation.z = 0.07; r.armR.rotation.z = -0.07; r.foreL.rotation.x = r.foreR.rotation.x = -0.15;
    if (pose === 'sit' || pose === 'drive') {
      r.body.position.y = -0.4; r.legL.rotation.x = r.legR.rotation.x = -1.5; r.shinL.rotation.x = r.shinR.rotation.x = 1.45;
      r.legL.rotation.z = 0.08; r.legR.rotation.z = -0.08;
      if (pose === 'drive') { r.armL.rotation.x = r.armR.rotation.x = -0.75; r.foreL.rotation.x = r.foreR.rotation.x = -0.75; r.armL.rotation.z = -0.1; r.armR.rotation.z = 0.1; }
      else { r.armL.rotation.x = r.armR.rotation.x = -0.25; r.foreL.rotation.x = r.foreR.rotation.x = -0.9 + Math.sin(t * 1.3 + r.phase) * 0.1; r.head.rotation.y = Math.sin(t * 0.5 + r.phase) * 0.4; }
      return;
    }
    if (pose === 'fall') { r.body.rotation.x = -1.5; r.body.position.y = 0.2; r.armL.rotation.z = 1.2; r.armR.rotation.z = -1.2; r.legL.rotation.x = -0.3; r.shinL.rotation.x = 0.6; return; }
    if (pose === 'jump') { r.legL.rotation.x = -0.7; r.shinL.rotation.x = 1.1; r.legR.rotation.x = 0.2; r.shinR.rotation.x = 0.7; r.armL.rotation.z = 0.9; r.armR.rotation.z = -0.9; r.foreL.rotation.x = r.foreR.rotation.x = -0.6; return; }
    const amp = U.clamp(speed / 4, 0, 1.2), run = U.clamp((speed - 4) / 3, 0, 1);
    r.phase += dt * (2.4 + speed * 1.5);
    const ph = r.phase, sw = Math.sin(ph) * (0.55 + run * 0.25) * amp;
    r.legL.rotation.x = sw; r.legR.rotation.x = -sw;
    r.shinL.rotation.x = Math.max(0, Math.sin(ph - 1.3)) * (0.75 + run * 0.6) * amp + 0.05 * amp;
    r.shinR.rotation.x = Math.max(0, Math.sin(ph + Math.PI - 1.3)) * (0.75 + run * 0.6) * amp + 0.05 * amp;
    r.armL.rotation.x = -sw * 0.85; r.armR.rotation.x = sw * 0.85;
    r.foreL.rotation.x = -0.2 - Math.max(0, sw) * 0.5 - run * 0.7; r.foreR.rotation.x = -0.2 - Math.max(0, -sw) * 0.5 - run * 0.7;
    r.torso.rotation.y = Math.sin(ph) * 0.09 * amp; r.hips.rotation.y = -Math.sin(ph) * 0.07 * amp;
    r.torso.rotation.x = 0.04 * amp + run * 0.12;
    r.body.position.y = (Math.abs(Math.cos(ph)) - 0.6) * 0.06 * amp;
    if (amp < 0.05) { const b = Math.sin(t * 1.8 + r.phase); r.torso.rotation.x = b * 0.012; r.armL.rotation.z = 0.08 + b * 0.015; r.armR.rotation.z = -0.08 - b * 0.015; r.head.rotation.y = Math.sin(t * 0.4 + r.phase) * 0.25; }
    if (pose === 'wave') { r.armR.rotation.z = -2.5; r.armR.rotation.x = 0; r.foreR.rotation.z = -0.4 + Math.sin(t * 9) * 0.45; r.foreR.rotation.x = 0; }
    if (pose === 'talk') { r.armR.rotation.x = -0.4 + Math.sin(t * 4 + r.phase) * 0.2; r.foreR.rotation.x = -0.9; r.armL.rotation.x = -0.2; r.foreL.rotation.x = -0.6 + Math.sin(t * 3) * 0.15; r.head.rotation.y = Math.sin(t * 1.5) * 0.15; r.head.rotation.x = Math.sin(t * 5) * 0.04; }
  }
};

// ---------- speech bubbles (HTML over the canvas) ----------
const Bubbles = {
  list: [], el: null,
  init(el) { this.el = el; },
  say(getPos, text, en, dur = 3.2) {
    if (this.list.length > 5) this.remove(this.list[0]);
    const d = document.createElement('div'); d.className = 'bubble';
    const a = document.createElement('b'); a.textContent = text; d.appendChild(a);
    if (en) { const e = document.createElement('i'); e.textContent = en; d.appendChild(e); }
    this.el.appendChild(d);
    const b = { d, getPos, t: dur }; this.list.push(b); return b;
  },
  remove(b) { b.d.remove(); this.list = this.list.filter(x => x !== b); },
  update(dt, cam, w, h) {
    const v = new THREE.Vector3();
    for (const b of this.list.slice()) {
      b.t -= dt; if (b.t <= 0) { this.remove(b); continue; }
      b.getPos(v); const dist = v.distanceTo(cam.position); v.project(cam);
      const show = v.z < 1 && dist < 45 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      b.d.style.display = show ? '' : 'none';
      if (show) { b.d.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-100%) scale(${U.clamp(14 / dist, 0.7, 1)})`; b.d.style.opacity = U.clamp(b.t * 2, 0, 1); }
    }
  }
};

const LINES = {
  greet: [['Assalam-o-Alaikum, Ali!', 'Peace be upon you, Ali!'], ['Kya haal hai, jawan?', "How's it going, young man?"], ['Garmi bohat hai aaj!', "It's so hot today!"],
    ['Bijli phir chali gayi yaar!', "The power's gone out again!"], ['Chai pi lo, thakaawat utar jaye gi.', 'Have some chai, it will refresh you.'],
    ['Kal match dekha? Kamaal tha!', 'Did you watch the match yesterday? Amazing!'], ['Lahore Lahore aye!', 'Lahore is Lahore!'],
    ['Oye Ali, cricket kab khelo ge?', 'Hey Ali, when are you playing cricket?'], ['Aaj aasmaan patangon se bhara hai!', 'The sky is full of kites today!'],
    ['Bhai, Anarkali kidhar hai?', 'Brother, which way to Anarkali?'], ['Aaj to biryani khaani hai.', "I'm having biryani today."], ['Khuda hafiz!', 'Goodbye!'],
    ['Pehle aap, pehle aap!', 'After you, after you!'], ['Traffic dekho zara, tauba!', 'Look at this traffic, my goodness!'], ['Petrol phir mehenga ho gaya!', 'Petrol got pricier again!'],
    ['Shaadi pe zaroor aana!', 'Do come to the wedding!'], ['Mashallah, kya mausam hai!', 'Mashallah, what weather!'], ['Beta, padhai kaisi chal rahi hai?', 'Son, how are your studies going?']],
  dodge: [['Oye! Dekh ke chalao!', 'Hey! Watch where you drive!'], ['Andha hai kya?!', 'Are you blind?!'], ['Aaram se, bhai!', 'Easy, brother!'], ['Meri jooti!', 'My shoe!'], ['Ammi ko bataun ga!', "I'll tell your mum!"]],
  hit: [['Haye! Meri kamar!', 'Ouch! My back!'], ['Tauba tauba!', 'Good grief!'], ['Police bulaun?!', 'Shall I call the police?!'], ['Licence hai bhi?!', 'Do you even have a licence?!']],
};

// ---------- pedestrians ----------
const Peds = {
  list: [], scene: null, sayCool: 0,
  spawn(scene, n) {
    this.scene = scene;
    const segs = World.walkSegs.filter(s => Math.hypot(s[2] - s[0], s[3] - s[1]) > 6);
    const weights = segs.map(s => { const L = Math.hypot(s[2] - s[0], s[3] - s[1]); const bz = Math.abs(s[0] - 105) < 4 ? 5 : (s[0] > -130 && s[0] < 30 && s[1] > -70 && s[1] < 90) ? 2.5 : 1; return L * bz; });
    const total = weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      let r = U.R() * total, k = 0; while (r > weights[k] && k < segs.length - 1) r -= weights[k++];
      const seg = segs[k], female = U.R() < 0.35, kid = !female && U.R() < 0.12, old = !kid && U.R() < 0.2;
      const p = Chars.make({ female, kid, old, beard: !female && !kid && U.R() < 0.4, stache: !female && !kid && U.R() < 0.5, topi: !female && !kid && U.R() < 0.2, pagri: !female && !kid && U.R() < 0.06 ? U.pick(['#f4f4f0', '#d9b44a', '#5b8fd1']) : null, vest: !female && U.R() < 0.15 ? U.pick(['#2e2e2e', '#5d4037', '#2b3a55']) : null });
      scene.add(p.root);
      const L = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]);
      const q = { p, seg, L, t: U.R(), dir: U.R() < 0.5 ? 1 : -1, speed: kid ? U.rand(1.6, 2.2) : old ? U.rand(0.8, 1.1) : U.rand(1.1, 1.6), lat: U.rand(-0.7, 0.7), pause: 0, cool: 0, state: 'walk', vx: 0, vy: 0, vz: 0, y: 0, x: 0, z: 0, heading: 0, kid, timer: 0, spin: 0 };
      [q.x, q.z, q.heading] = this.segPos(q); p.root.position.set(q.x, 0, q.z); this.list.push(q);
    }
  },
  segPos(q) {
    const s = q.seg, dx = (s[2] - s[0]) / q.L, dz = (s[3] - s[1]) / q.L, t = U.clamp(q.t, 0, 1);
    return [s[0] + (s[2] - s[0]) * t - dz * q.lat, s[1] + (s[3] - s[1]) * t + dx * q.lat, Math.atan2(dx * q.dir, dz * q.dir)];
  },
  update(dt, time, game) {
    this.sayCool -= dt;
    const pl = game.player, px = pl.x, pz = pl.z, veh = game.player.vehicle;
    for (const q of this.list) {
      const near = Math.abs(q.x - px) < 150 && Math.abs(q.z - pz) < 150;
      q.p.root.visible = Math.abs(q.x - px) < 130 && Math.abs(q.z - pz) < 130;
      if (!near) continue;
      q.cool -= dt;
      if (q.state === 'walk') {
        if (q.pause > 0) q.pause -= dt; else {
          q.t += q.dir * q.speed * dt / q.L;
          if (q.t > 1 || q.t < 0) { q.t = U.clamp(q.t, 0, 1); q.dir *= -1; if (U.R() < 0.5) q.pause = U.rand(1, 4); }
          else if (U.R() < dt * 0.03) q.pause = U.rand(2, 6);
        }
        const [x, z, h] = this.segPos(q);
        // stop for the player standing in the way
        const dp = U.dist2(x, z, px, pz);
        if (!veh && dp < 1.1) q.pause = Math.max(q.pause, 0.6);
        q.x = x; q.z = z; q.heading = U.dampAngle(q.heading, h, 8, dt); q.y = 0;
        // greet the player
        if (!veh && dp < 3.5 && q.cool <= 0 && this.sayCool <= 0) {
          const l = U.pick(LINES.greet); Bubbles.say(v => v.set(q.x, 2.3 * q.p.scale, q.z), l[0], l[1]); q.cool = 25; this.sayCool = 3.5;
          q.lookT = 2;
        }
        if (q.lookT > 0) { q.lookT -= dt; q.heading = U.dampAngle(q.heading, Math.atan2(px - q.x, pz - q.z), 6, dt); }
        // danger from the player's vehicle
        if (veh && Math.abs(veh.speed) > 4) {
          const d = U.dist2(q.x, q.z, veh.x, veh.z), fx = Math.sin(veh.heading) * Math.sign(veh.speed), fz = Math.cos(veh.heading) * Math.sign(veh.speed);
          const ahead = (q.x - veh.x) * fx + (q.z - veh.z) * fz, side = Math.abs((q.x - veh.x) * fz - (q.z - veh.z) * fx);
          if (d < veh.def.radius + 0.5) this.knock(q, veh);
          else if (ahead > 0 && ahead < 9 && side < 2.2 && q.cool < 20) {
            q.state = 'dodge'; q.timer = 0.45; const s = ((q.x - veh.x) * fz - (q.z - veh.z) * fx) > 0 ? 1 : -1;
            q.vx = fz * s * 7; q.vz = -fx * s * 7; q.vy = 4.5;
            const l = U.pick(LINES.dodge); Bubbles.say(v => v.set(q.x, 2.3 * q.p.scale, q.z), l[0], l[1]); q.cool = 25; game.onPedScare && game.onPedScare();
          }
        }
        Chars.animate(q.p, dt, q.pause > 0 ? 0 : q.speed, (q.lookT > 0 && q.pause > 0) ? 'talk' : 'walk', time);
      } else if (q.state === 'dodge' || q.state === 'fly') {
        q.vy -= 18 * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.y += q.vy * dt;
        const c = World.collide(q.x, q.z, 0.3); q.x = c.x; q.z = c.z;
        if (q.state === 'fly') q.spin += dt * 9;
        if (q.y <= 0) { q.y = 0; q.vy = 0; q.vx *= 0.5; q.vz *= 0.5; if (q.state === 'fly') { q.state = 'down'; q.timer = 1.6; } else { q.state = 'return'; } }
        Chars.animate(q.p, dt, 0, q.state === 'fly' ? 'fall' : 'jump', time);
      } else if (q.state === 'down') {
        q.timer -= dt; Chars.animate(q.p, dt, 0, 'fall', time); if (q.timer <= 0) { q.state = 'return'; q.spin = 0; }
      } else if (q.state === 'return') {
        const [x, z] = this.segPos(q), d = U.dist2(q.x, q.z, x, z);
        if (d < 0.2) q.state = 'walk';
        else { const k = Math.min(1, q.speed * 1.4 * dt / d); q.x += (x - q.x) * k; q.z += (z - q.z) * k; q.heading = U.dampAngle(q.heading, Math.atan2(x - q.x, z - q.z), 8, dt); }
        Chars.animate(q.p, dt, q.speed * 1.4, 'walk', time);
      }
      q.p.root.position.set(q.x, q.y, q.z);
      q.p.root.rotation.set(q.state === 'fly' ? Math.sin(q.spin) * 0.6 : 0, q.heading, 0);
    }
  },
  knock(q, veh) {
    q.state = 'fly'; const sp = Math.abs(veh.speed);
    q.vx = Math.sin(veh.heading) * Math.sign(veh.speed) * sp * 0.55; q.vz = Math.cos(veh.heading) * Math.sign(veh.speed) * sp * 0.55; q.vy = 3 + sp * 0.25;
    q.spin = 0; veh.speed *= 0.6; Sfx.noise(0.15, 500, 1, 0.4);
    const l = U.pick(LINES.hit); Bubbles.say(v => v.set(q.x, 2.3 * q.p.scale, q.z), l[0], l[1]); q.cool = 25;
    Game.onPedHit && Game.onPedHit();
  }
};

// ---------- standing / sitting NPCs ----------
const Statics = {
  list: [],
  add(scene, opts, x, z, heading, pose = 'idle', lines = null) {
    const p = Chars.make(opts); p.root.position.set(x, 0, z); p.root.rotation.y = heading; scene.add(p.root);
    const s = { p, x, z, heading, base: heading, pose, lines, cool: U.rand(0, 5), name: opts.name };
    this.list.push(s); World.addCircle(x, z, 0.35, 'npc'); return s;
  },
  update(dt, time, game) {
    const px = game.player.x, pz = game.player.z;
    for (const s of this.list) {
      const d = U.dist2(s.x, s.z, px, pz); s.p.root.visible = d < 140; if (d > 140 || s.busy) continue;
      if (s.pose !== 'sit' && d < 7) s.heading = U.dampAngle(s.heading, Math.atan2(px - s.x, pz - s.z), 4, dt);
      else s.heading = U.dampAngle(s.heading, s.base, 2, dt);
      s.p.root.rotation.y = s.heading;
      s.cool -= dt;
      if (s.lines && d < 9 && s.cool <= 0 && !game.player.vehicle && !Dialog.open) { const l = U.pick(s.lines); Bubbles.say(v => v.set(s.x, 2.35 * s.p.scale, s.z), l[0], l[1]); s.cool = U.rand(10, 18); s.talkT = 2.2; }
      if (s.talkT > 0) s.talkT -= dt;
      Chars.animate(s.p, dt, 0, s.pose === 'sit' ? 'sit' : s.pose === 'wave' ? 'wave' : s.talkT > 0 ? 'talk' : 'idle', time);
    }
  }
};

// ---------- pigeons (kabootar) that scatter when you run at them ----------
const Pigeons = {
  list: [], mesh: null,
  build(scene, spots) {
    const gb = new GeoBuilder();
    gb.box(0, 0, 0, 0.16, 0.14, 0.3, '#8a8f99'); gb.box(0, 0.12, 0.13, 0.1, 0.1, 0.1, '#6d7480'); gb.box(0, 0.05, -0.18, 0.12, 0.04, 0.12, '#555b66');
    gb.box(0.11, 0.08, 0, 0.08, 0.03, 0.22, '#a3a8b1'); gb.box(-0.11, 0.08, 0, 0.08, 0.03, 0.22, '#a3a8b1');
    const g = gb.build(); const n = spots.length * 10;
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }), n); scene.add(this.mesh);
    for (const [sx, sz] of spots) for (let i = 0; i < 10; i++) {
      const hx = sx + U.rand(-3, 3), hz = sz + U.rand(-3, 3);
      this.list.push({ hx, hz, x: hx, y: 0.05, z: hz, vx: 0, vy: 0, vz: 0, h: U.rand(0, 6), state: 'peck', t: U.rand(0, 3) });
    }
    this.mesh.count = this.list.length;
  },
  update(dt, time, px, pz, running) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    this.list.forEach((b, i) => {
      const d = U.dist2(b.x, b.z, px, pz);
      if (b.state === 'peck') {
        b.t -= dt; if (b.t < 0) { b.t = U.rand(0.4, 2); b.h += U.rand(-1.5, 1.5); }
        const bob = Math.max(0, Math.sin(time * 9 + i)) * 0.03; v.set(b.x, b.y + bob, b.z);
        if (d < (running ? 7 : 3.2)) { b.state = 'fly'; const a = Math.atan2(b.x - px, b.z - pz) + U.rand(-0.6, 0.6); b.vx = Math.sin(a) * 6; b.vz = Math.cos(a) * 6; b.vy = U.rand(5, 8); b.h = a; b.t = U.rand(7, 11); if (i % 10 === 0) Sfx.flap(); }
        e.set(0, b.h, 0);
      } else {
        b.t -= dt; b.vy -= 1.2 * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt;
        if (b.t < 0) { // glide home
          b.x = U.damp(b.x, b.hx, 0.8, dt); b.z = U.damp(b.z, b.hz, 0.8, dt); b.y = U.damp(b.y, 0.05, 1.2, dt);
          if (U.dist2(b.x, b.z, b.hx, b.hz) < 0.4 && b.y < 0.15) { b.state = 'peck'; b.y = 0.05; }
        }
        v.set(b.x, b.y, b.z); e.set(0, b.h, Math.sin(time * 30 + i) * 0.5);
      }
      q.setFromEuler(e); m.compose(v, q, s); this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
};
