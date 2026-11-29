// ALI - people: Ali, pedestrians, shopkeepers, kids, pigeons and speech bubbles.
'use strict';

const Chars = {
  cache: {},
  mat(c) { return this.cache[c] || (this.cache[c] = new THREE.MeshLambertMaterial({ color: c })); },
  G: null,
  initGeo() {
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const torso = new THREE.CylinderGeometry(0.24, 0.32, 0.95, 4, 1); torso.rotateY(Math.PI / 4); torso.scale(1, 1, 0.7);
    const vest = new THREE.CylinderGeometry(0.255, 0.28, 0.5, 4, 1); vest.rotateY(Math.PI / 4); vest.scale(1, 1, 0.74);
    const kurtaLong = new THREE.CylinderGeometry(0.24, 0.36, 1.05, 4, 1); kurtaLong.rotateY(Math.PI / 4); kurtaLong.scale(1, 1, 0.7);
    this.G = {
      leg: box(0.2, 0.8, 0.22).translate(0, -0.4, 0), foot: box(0.13, 0.07, 0.27).translate(0, -0.86, 0.05),
      torso, vest, kurtaLong, sleeve: box(0.12, 0.5, 0.13).translate(0, -0.25, 0), hand: box(0.1, 0.11, 0.1).translate(0, -0.56, 0),
      neck: new THREE.CylinderGeometry(0.06, 0.07, 0.1, 6), head: box(0.26, 0.29, 0.27), hairTop: box(0.28, 0.09, 0.29), hairBack: box(0.28, 0.2, 0.06),
      eye: box(0.045, 0.045, 0.012), white: box(0.075, 0.05, 0.008), brow: box(0.08, 0.02, 0.015), nose: box(0.05, 0.07, 0.05), ear: box(0.03, 0.08, 0.06), mouth: box(0.07, 0.015, 0.01), quiff: box(0.22, 0.07, 0.12), sideHair: box(0.03, 0.12, 0.2), stache: box(0.13, 0.03, 0.02), beard: box(0.24, 0.12, 0.06), topi: new THREE.CylinderGeometry(0.14, 0.145, 0.09, 10),
      dupHead: box(0.31, 0.06, 0.31), dupBack: box(0.36, 0.55, 0.05), dupFront: box(0.52, 0.11, 0.05), hairLong: box(0.24, 0.42, 0.05),
      bat: box(0.09, 0.7, 0.035).translate(0, -0.45, 0), handle: new THREE.CylinderGeometry(0.02, 0.02, 0.2, 5).translate(0, -0.05, 0),
      pagri: new THREE.CylinderGeometry(0.17, 0.16, 0.13, 10),
    };
  },
  SKIN: ['#dcab80', '#cc996c', '#e6b88f', '#bf8a5e', '#efc7a0', '#b07a52'],
  KAMEEZ: ['#f2f2ee', '#9fd0f0', '#e8d9b0', '#c9c9c9', '#7fa7c9', '#b6d7a8', '#d8b4a0', '#4c6b8a', '#8b6e4e', '#2e3b4e', '#ddd0f0', '#f4c27a', '#a33b3b', '#335c3e'],
  WOMEN: ['#e6007e', '#ffb000', '#00a19a', '#8e2c8e', '#d7263d', '#2b59c3', '#ff7f50', '#5aa469', '#f7d046', '#c2185b'],
  vmat: null,
  make(o = {}) {
    if (!this.G) this.initGeo();
    if (!this.vmat) this.vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const G = this.G, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const skin = o.skin || U.pick(this.SKIN), kameez = o.kameez || U.pick(this.KAMEEZ), shalwar = o.shalwar || (U.R() < 0.6 ? kameez : U.pick(['#f2f2ee', '#c9c9c9', '#2e2e2e']));
    const part = (parent, fill, x = 0, y = 0, z = 0) => { const gb = new GeoBuilder(); fill(gb); const m = new THREE.Mesh(gb.build(), this.vmat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const put = (gb, g, c, x = 0, y = 0, z = 0, rx = 0, rz = 0) => gb.add(g, c, U.mat(x, y, z, 0, rx, rz));
    const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
    const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.x = 0.11; legR.position.x = -0.11; hips.add(legL, legR);
    for (const L of [legL, legR]) part(L, gb => { put(gb, G.leg, shalwar); put(gb, G.foot, o.shoes || '#5a3a22'); });
    const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(0.31, 1.4, 0); armR.position.set(-0.31, 1.4, 0); body.add(armL, armR);
    for (const A of [armL, armR]) part(A, gb => { put(gb, G.sleeve, kameez); put(gb, G.hand, skin); });
    part(body, gb => { put(gb, o.female ? G.kurtaLong : G.torso, kameez, 0, o.female ? 0.95 : 0.98, 0); if (o.vest) put(gb, G.vest, o.vest, 0, 1.2, 0);
      if (o.female) { const dc = o.dupatta || U.pick(this.WOMEN); put(gb, G.dupFront, dc, 0, 1.33, 0.19, 0, 0.35); } });
    const head = new THREE.Group(); head.position.y = 1.5; body.add(head);
    const hair = o.hair || (o.old ? '#d8d8d8' : '#1d1612');
    part(head, gb => {
      put(gb, G.neck, skin); put(gb, G.head, skin, 0, 0.17, 0);
      if (!o.female) { put(gb, G.hairTop, hair, 0, 0.33, -0.005); put(gb, G.hairBack, hair, 0, 0.22, -0.12); put(gb, G.sideHair, hair, 0.135, 0.27, -0.03); put(gb, G.sideHair, hair, -0.135, 0.27, -0.03); if (o.quiff) put(gb, G.quiff, hair, 0, 0.385, 0.06, -0.25); }
      put(gb, G.white, '#f4f1ea', 0.062, 0.2, 0.136); put(gb, G.white, '#f4f1ea', -0.062, 0.2, 0.136);
      put(gb, G.eye, '#1a1410', 0.066, 0.2, 0.142); put(gb, G.eye, '#1a1410', -0.058, 0.2, 0.142);
      put(gb, G.brow, hair === '#d8d8d8' ? '#bbb' : '#1d1612', 0.062, 0.245, 0.138); put(gb, G.brow, hair === '#d8d8d8' ? '#bbb' : '#1d1612', -0.062, 0.245, 0.138);
      put(gb, G.nose, skin, 0, 0.15, 0.15); put(gb, G.ear, skin, 0.14, 0.18, 0); put(gb, G.ear, skin, -0.14, 0.18, 0);
      if (!o.stache && !o.beard) put(gb, G.mouth, '#7a3b2e', 0, 0.075, 0.137);
      if (o.stache) put(gb, G.stache, hair, 0, 0.1, 0.138);
      if (o.beard) put(gb, G.beard, hair, 0, 0.05, 0.12);
      if (o.topi) put(gb, G.topi, '#f4f4f0', 0, 0.36, 0);
      if (o.pagri) put(gb, G.pagri, o.pagri, 0, 0.37, 0);
      if (o.female) { const dc = o.dupColor || (o.dupColor = o.dupatta || U.pick(this.WOMEN)); put(gb, G.hairLong, '#1d1612', 0, 0.06, -0.14); put(gb, G.dupHead, dc, 0, 0.33, 0); put(gb, G.dupBack, dc, 0, 0.06, -0.16, 0.08); }
    });
    let bat = null;
    if (o.bat) { bat = new THREE.Group(); bat.add(new THREE.Mesh(G.bat, Chars.mat('#d9b37a')), new THREE.Mesh(G.handle, Chars.mat('#333'))); bat.position.set(0, -0.56, 0.04); armR.add(bat); }
    const s = o.kid ? 0.66 : (o.scale || U.rand(0.95, 1.05));
    root.scale.setScalar(s);
    return { root, body, hips, legL, legR, armL, armR, head, bat, opts: o, phase: U.rand(0, 6), scale: s };
  },
  // Bake a posed person into a GeoBuilder (for drivers/passengers that never animate).
  bake(p, gb, matrix) {
    p.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(p.root.matrixWorld).invert();
    p.root.traverse(m => { if (!m.isMesh || !m.geometry.attributes.color) return; const g = m.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(matrix, p.root.matrix)); gb.parts.push(g); });
  },
  // pose: 'walk' (speed), 'sit', 'drive', 'wave', 'idle', 'fall', 'bat'
  animate(p, dt, speed, pose = 'walk', t = 0) {
    const r = p;
    r.body.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0); r.hips.position.y = 0.92; r.head.rotation.set(0, 0, 0);
    r.armL.rotation.set(0, 0, 0); r.armR.rotation.set(0, 0, 0); r.legL.rotation.set(0, 0, 0); r.legR.rotation.set(0, 0, 0);
    if (pose === 'sit' || pose === 'drive') {
      r.body.position.y = -0.42; r.legL.rotation.x = r.legR.rotation.x = -1.45;
      if (pose === 'drive') { r.armL.rotation.x = r.armR.rotation.x = -1.15; r.armL.rotation.z = -0.15; r.armR.rotation.z = 0.15; }
      else { r.armL.rotation.x = r.armR.rotation.x = -0.4 + Math.sin(t * 1.3 + r.phase) * 0.08; r.head.rotation.y = Math.sin(t * 0.5 + r.phase) * 0.4; }
      return;
    }
    if (pose === 'fall') { r.body.rotation.x = -1.5; r.body.position.y = 0.2; r.armL.rotation.z = 1.2; r.armR.rotation.z = -1.2; return; }
    if (pose === 'bat') return;
    const amp = U.clamp(speed / 4, 0, 1.15);
    r.phase += dt * (2.2 + speed * 1.55);
    const sw = Math.sin(r.phase) * 0.75 * amp;
    r.legL.rotation.x = sw; r.legR.rotation.x = -sw;
    r.armL.rotation.x = -sw * 0.85; r.armR.rotation.x = sw * 0.85;
    r.armL.rotation.z = 0.06; r.armR.rotation.z = -0.06;
    r.body.position.y = Math.abs(Math.cos(r.phase)) * 0.05 * amp;
    r.body.rotation.x = 0.06 * amp;
    if (amp < 0.05) { r.body.position.y = Math.sin(t * 2 + r.phase) * 0.006; r.armL.rotation.z = 0.08 + Math.sin(t * 2 + r.phase) * 0.02; r.armR.rotation.z = -0.08; }
    if (pose === 'wave') { r.armR.rotation.z = -2.6 + Math.sin(t * 9) * 0.35; r.armR.rotation.x = 0; }
    if (pose === 'talk') { r.armR.rotation.x = -0.6 + Math.sin(t * 4 + r.phase) * 0.3; r.armL.rotation.x = -0.3 + Math.sin(t * 3) * 0.15; r.head.rotation.y = Math.sin(t * 1.5) * 0.15; }
    if (pose === 'jump') { r.legL.rotation.x = -0.6; r.legR.rotation.x = 0.3; r.armL.rotation.z = 0.9; r.armR.rotation.z = -0.9; }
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
        if (d < (running ? 7 : 3.2)) { b.state = 'fly'; const a = Math.atan2(b.x - px, b.z - pz) + U.rand(-0.6, 0.6); b.vx = Math.sin(a) * 6; b.vz = Math.cos(a) * 6; b.vy = U.rand(5, 8); b.h = a; b.t = U.rand(7, 11); if (i % 10 === 0) Sfx.noise(0.6, 2400, 0.8, 0.12); }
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
