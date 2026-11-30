// ALI - shared helpers: math, seeded random, merged-geometry builder, canvas textures, synth audio.
'use strict';

const U = {};
U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
U.lerp = (a, b, t) => a + (b - a) * t;
U.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
U.wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
U.dampAngle = (a, b, k, dt) => a + U.wrapAngle(b - a) * (1 - Math.exp(-k * dt));
U.dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); };
U.rng = seed => { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
U.R = U.rng(1947);
U.rand = (a, b) => a + (b - a) * U.R();
U.randi = (a, b) => Math.floor(U.rand(a, b + 1));
U.pick = arr => arr[Math.floor(U.R() * arr.length) % arr.length];
U.smooth = t => t * t * (3 - 2 * t);

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
U.mat = (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _v.set(x, y, z); _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_v, _q, _s);
};

// Collects many small primitives into one vertex-coloured BufferGeometry (one draw call).
class GeoBuilder {
  constructor(tile = 0) { this.parts = []; this.tile = tile; }
  add(geo, color, matrix, uvFn) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g === geo) g = geo.clone();
    if (uvFn) uvFn(g);
    if (matrix) g.applyMatrix4(matrix);
    const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(0.01), 2));
    this.parts.push(g);
    geo.dispose && geo !== g && geo.dispose();
    return g;
  }
  // Box sitting on y (bottom at y). Plain colour, no facade texture.
  box(x, y, z, w, h, d, color, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (this.tile) boxUV(g, w, h, d, this.tile); else plainUV(g);
    return this.add(g, color, U.mat(x, y + h / 2, z, ry));
  }
  // Box with repeating facade texture on the walls; roof stays plain.
  facade(x, y, z, w, h, d, color, ry = 0, off = 0) {
    (GeoBuilder.facades = GeoBuilder.facades || []).push([x, y, z, w, h, d, ry, off]);
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, sizes = [[d, h], [d, h], null, null, [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k, s = sizes[f];
      if (!s) { uv.setXY(i, 0.01, 0.01); continue; }
      uv.setXY(i, uv.getX(i) * s[0] / 16 + off, uv.getY(i) * s[1] / 14);
    }
    return this.add(g, color, U.mat(x, y + h / 2, z, ry));
  }
  cyl(x, y, z, rt, rb, h, color, seg = 10, ry = 0, open = false) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open); this.tile ? scaleUV(g, Math.PI * (rt + rb) / this.tile, h / this.tile) : plainUV(g);
    return this.add(g, color, U.mat(x, y + h / 2, z, ry));
  }
  sphere(x, y, z, r, color, sy = 1, wseg = 12, hseg = 8, thetaLen = Math.PI) {
    const g = new THREE.SphereGeometry(r, wseg, hseg, 0, Math.PI * 2, 0, thetaLen); this.tile ? scaleUV(g, Math.PI * 2 * r / this.tile, Math.PI * r / this.tile) : plainUV(g);
    return this.add(g, color, U.mat(x, y, z, 0, 0, 0, 1, sy, 1));
  }
  cone(x, y, z, r, h, color, seg = 10) {
    const g = new THREE.ConeGeometry(r, h, seg); this.tile ? scaleUV(g, Math.PI * r / this.tile, h / this.tile) : plainUV(g);
    return this.add(g, color, U.mat(x, y + h / 2, z));
  }
  // uvs: undefined = geometry UVs are in metres; number or [u,v] = metres spanned by the 0..1 UV range
  geo(g, color, matrix, uvs) {
    if (!this.tile || !g.attributes.uv) plainUV(g);
    else if (Array.isArray(uvs)) scaleUV(g, uvs[0] / this.tile, uvs[1] / this.tile);
    else scaleUV(g, (uvs || 1) / this.tile, (uvs || 1) / this.tile);
    return this.add(g, color, matrix);
  }
  // Flat quad with an atlas region: rect = [u0,v0,u1,v1]
  quad(matrix, w, h, rect, color = 0xffffff) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, U.lerp(rect[0], rect[2], uv.getX(i)), U.lerp(rect[1], rect[3], uv.getY(i)));
    return this.add(g, color, matrix);
  }
  build() {
    let n = 0; for (const p of this.parts) n += p.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const p of this.parts) {
      const c = p.attributes.position.count;
      pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3);
      col.set(p.attributes.color.array, o * 3); uv.set(p.attributes.uv.array, o * 2);
      o += c; p.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeBoundingSphere();
    this.parts = [];
    return g;
  }
  mesh(material, shadows = true) {
    const m = new THREE.Mesh(this.build(), material);
    m.castShadow = shadows; m.receiveShadow = shadows; m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}
function plainUV(g) { const uv = g.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.01, 0.01); }
function scaleUV(g, su, sv) { const uv = g.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); }
// world-scale UVs on each box face so detail textures keep a real size
function boxUV(g, w, h, d, tile) {
  const uv = g.attributes.uv, sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * sizes[f][0] / tile, uv.getY(i) * sizes[f][1] / tile); }
}

// ---------- Canvas textures ----------
const Tex = {};
Tex.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
Tex.make = (c, repeat = true) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
};
// 4 bays x 4 floors of windows. White wall (tinted by vertex colour), dark windows, shutters.
Tex.facade = () => {
  const c = Tex.canvas(256, 256), x = c.getContext('2d'), r = U.rng(7);
  x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
  for (let fy = 0; fy < 4; fy++) {
    x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, fy * 64 + 60, 256, 4); // floor line
    for (let bx = 0; bx < 4; bx++) {
      const X = bx * 64, Y = fy * 64, kind = r();
      if (kind < 0.12) continue; // blank wall
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(X + 14, Y + 12, 36, 40);
      x.fillStyle = kind < 0.5 ? '#2f3d4a' : kind < 0.75 ? '#3e5560' : '#4a3a2c';
      x.fillRect(X + 17, Y + 15, 30, 34);
      x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(X + 31, Y + 15, 2, 34); x.fillRect(X + 17, Y + 30, 30, 2);
      if (kind > 0.6) { // arched top
        x.fillStyle = 'rgba(0,0,0,0.18)'; x.beginPath(); x.arc(X + 32, Y + 15, 15, Math.PI, 0); x.fill();
      }
      if (kind > 0.82) { // balcony rail
        x.fillStyle = 'rgba(40,30,20,0.55)'; x.fillRect(X + 10, Y + 44, 44, 4);
        for (let i = 0; i < 6; i++) x.fillRect(X + 12 + i * 8, Y + 44, 2, 12);
      }
    }
  }
  x.fillStyle = '#fff'; x.fillRect(0, 0, 6, 6); // guaranteed plain corner for roofs/details
  return Tex.make(c);
};
Tex.facadeLights = () => {
  const c = Tex.canvas(256, 256), x = c.getContext('2d'), r = U.rng(99);
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
  const rr = U.rng(7);
  for (let fy = 0; fy < 4; fy++) for (let bx = 0; bx < 4; bx++) {
    const kind = rr();
    if (kind < 0.12) continue;
    if (r() < 0.45) { x.fillStyle = r() < 0.7 ? '#ffc76b' : '#d9f0ff'; x.fillRect(bx * 64 + 17, fy * 64 + 15, 30, 34); }
  }
  return Tex.make(c);
};
Tex.radial = (inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') => {
  const c = Tex.canvas(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(1, outer); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return Tex.make(c, false);
};
Tex.pillar = () => {
  const c = Tex.canvas(4, 128), x = c.getContext('2d'), g = x.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  return Tex.make(c, false);
};
// Pakistani truck art panel: bands, flowers, chevrons, an Urdu line.
Tex.truckArt = (seed, line) => {
  const c = Tex.canvas(512, 256), x = c.getContext('2d'), r = U.rng(seed);
  const pal = ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00', '#2b59c3', '#7ac943', '#d7263d', '#ffffff'];
  x.fillStyle = pal[seed % 4]; x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 8; i++) { x.fillStyle = pal[(i + seed) % pal.length]; x.fillRect(0, i * 8, 512, 8); x.fillRect(0, 248 - i * 4, 512, 4); }
  for (let i = 0; i < 16; i++) { // chevrons
    x.fillStyle = pal[(i + 3) % pal.length]; x.beginPath(); x.moveTo(i * 32, 64); x.lineTo(i * 32 + 16, 80); x.lineTo(i * 32 + 32, 64); x.fill();
  }
  for (let i = 0; i < 9; i++) { // flowers
    const cx = 30 + i * 56, cy = 120 + (i % 2) * 30, pr = 12 + r() * 6, pc = pal[Math.floor(r() * pal.length)];
    for (let p = 0; p < 6; p++) { const a = p / 6 * Math.PI * 2; x.fillStyle = pc; x.beginPath(); x.arc(cx + Math.cos(a) * pr, cy + Math.sin(a) * pr, pr * 0.6, 0, 7); x.fill(); }
    x.fillStyle = '#ffcc00'; x.beginPath(); x.arc(cx, cy, pr * 0.55, 0, 7); x.fill();
  }
  x.fillStyle = 'rgba(0,0,0,0.75)'; x.fillRect(40, 186, 432, 52);
  x.fillStyle = '#ffcc00'; x.font = '34px "Noto Nastaliq Urdu", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.direction = 'rtl'; x.fillText(line, 256, 206);
  return Tex.make(c, false);
};
// Shop sign atlas: 4 columns x 8 rows, each sign 256x96 px on a 1024x768 canvas.
Tex.SIGNS = [
  ['تنور', 'TANDOOR', '#d7263d'], ['چائے', 'CHAI', '#00a19a'], ['درزی', 'DARZI', '#2b59c3'], ['مٹھائی', 'SWEETS', '#e6007e'],
  ['کباب', 'KABAB HOUSE', '#ff6a00'], ['لسی', 'LASSI', '#7ac943'], ['حلوہ پوری', 'HALWA PURI', '#ffb000'], ['بریانی', 'BIRYANI', '#8e2c8e'],
  ['جلیبی', 'JALEBI', '#ff8c1a'], ['پان', 'PAAN SHOP', '#0f7b3e'], ['کپڑا ہاؤس', 'CLOTH HOUSE', '#c2185b'], ['جوس', 'JUICE CORNER', '#f9a825'],
  ['موبائل', 'MOBILE SHOP', '#1565c0'], ['دواخانہ', 'PHARMACY', '#2e7d32'], ['جنرل سٹور', 'GENERAL STORE', '#6d4c41'], ['نان چنے', 'NAAN CHANAY', '#e65100'],
  ['انارکلی بازار', 'ANARKALI BAZAAR', '#01411c'], ['دہلی دروازہ', 'DELHI GATE', '#8d3b2b'], ['بھاٹی دروازہ', 'BHATI GATE', '#8d3b2b'], ['لوہاری دروازہ', 'LOHARI GATE', '#8d3b2b'],
  ['رکشہ سٹینڈ', 'RICKSHAW STAND', '#ffcc00'], ['علی کا گھر', 'ALI KA GHAR', '#00a19a'], ['شاہی قلعہ', 'SHAHI QILA', '#8d3b2b'], ['مینار پاکستان', 'MINAR-E-PAKISTAN', '#01411c'],
  ['بادشاہی مسجد', 'BADSHAHI MASJID', '#8d3b2b'], ['کشمیری دروازہ', 'KASHMIRI GATE', '#8d3b2b'], ['پکوڑے', 'PAKORAY', '#ff6a00'], ['گول گپے', 'GOL GAPPAY', '#e6007e'],
  ['ٹائر شاپ', 'TYRE SHOP', '#37474f'], ['بیکری', 'BAKERY', '#a1887f'], ['نہر', 'CANAL ROAD', '#01411c'], ['ہیئر کٹ', 'HAIR SALON', '#5e35b1']
];
Tex.signIndex = name => Tex.SIGNS.findIndex(s => s[1] === name);
Tex.signAtlas = () => {
  const c = Tex.canvas(1024, 768), x = c.getContext('2d');
  Tex.SIGNS.forEach((s, i) => {
    const X = (i % 4) * 256, Y = Math.floor(i / 4) * 96;
    x.fillStyle = s[2]; x.fillRect(X, Y, 256, 96);
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(X + 4, Y + 4, 248, 3); x.fillRect(X + 4, Y + 89, 248, 3);
    const light = s[2] === '#ffcc00' || s[2] === '#f9a825' || s[2] === '#ffb000';
    x.fillStyle = light ? '#1a1a1a' : '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '38px "Noto Nastaliq Urdu", serif'; x.direction = 'rtl'; x.fillText(s[0], X + 128, Y + 36);
    x.direction = 'ltr'; x.font = '800 17px "Baloo 2", sans-serif'; x.fillText(s[1], X + 128, Y + 78);
  });
  const t = Tex.make(c, false); t.generateMipmaps = true; return t;
};
Tex.signRect = i => { const col = i % 4, row = Math.floor(i / 4); return [col / 4 + 0.002, 1 - (row + 1) * 96 / 768 + 0.003, (col + 1) / 4 - 0.002, 1 - row * 96 / 768 - 0.003]; };

// ---------- Synth audio (no files) ----------
const Sfx = {
  ctx: null, master: null, muted: false, engine: null, noiseBuf: null, samples: {}, loops: {}, musicOn: true,
  SAMPLE_NAMES: ['ali_theme', 'ali_evening', 'rickshaw_engine', 'bike_engine', 'bazaar_ambience', 'horn_rickshaw', 'horn_truck', 'bat_hit', 'kids_cheer', 'glass_break', 'coins', 'kite_pickup', 'crash', 'pigeons', 'mission_win'],
  loadSamples() {
    for (const n of this.SAMPLE_NAMES) fetch('audio/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => this.ctx.decodeAudioData(b)).then(buf => { this.samples[n] = buf; if (n === 'bazaar_ambience' && this.hum) this.hum.gain.value = 0; }).catch(() => { });
  },
  play(name, vol = 1, rate = 1) {
    const b = this.samples[name]; if (!b || !this.ctx) return false;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.master); s.start(); return true;
  },
  // looping sample with a controllable gain and rate
  loop(name, bus) {
    if (this.loops[name]) return this.loops[name]; const b = this.samples[name]; if (!b) return null;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(bus || this.master); s.start();
    return (this.loops[name] = { s, g });
  },
  fade(name, vol, rate, bus) { const l = this.loop(name, bus); if (!l) return false; const t = this.ctx.currentTime; l.g.gain.setTargetAtTime(vol, t, 0.25); if (rate) l.s.playbackRate.setTargetAtTime(rate, t, 0.1); return true; },
  // per-frame: music by time of day, ambience by place
  update(night, crowd, inCity) {
    if (!this.ctx) return;
    if (!this.musicBus) { this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.32; this.musicBus.connect(this.master); }
    this.musicBus.gain.setTargetAtTime(this.musicOn ? 0.32 : 0, this.ctx.currentTime, 0.4);
    this.fade('ali_theme', 1 - night, 0, this.musicBus); this.fade('ali_evening', night, 0, this.musicBus);
    this.fade('bazaar_ambience', (0.12 + crowd * 0.55) * (1 - night * 0.6) * (inCity ? 1 : 0.5));
  },
  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
      // city hum
      const n = this.ctx.createBufferSource(); n.buffer = b; n.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
      const g = this.ctx.createGain(); g.gain.value = 0.05; n.connect(f); f.connect(g); g.connect(this.master); n.start(); this.hum = g;
      // engine: sawtooth + putter LFO
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
      const am = this.ctx.createGain(); am.gain.value = 0.5;
      const lfo = this.ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 18;
      const lfoG = this.ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG); lfoG.connect(am.gain);
      const eg = this.ctx.createGain(); eg.gain.value = 0;
      o.connect(lp); lp.connect(am); am.connect(eg); eg.connect(this.master); o.start(); lfo.start();
      this.engine = { o, lfo, eg, lp };
      this.loadSamples();
    } catch (e) { this.ctx = null; }
  },
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.6; },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
  tone(freq, dur, type = 'sine', vol = 0.3, when = 0, slide = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, freq = 1000, q = 1, vol = 0.3, type = 'bandpass', when = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  horn(kind = 'rickshaw', vol = 1) {
    if (this.play(kind === 'truck' ? 'horn_truck' : 'horn_rickshaw', vol * (kind === 'truck' ? 0.7 : 0.6), kind === 'bike' ? 1.25 : 1)) return;
    if (kind === 'truck') { this.tone(196, 0.5, 'sawtooth', 0.12 * vol); this.tone(247, 0.5, 'sawtooth', 0.1 * vol); return; }
    if (kind === 'bike') { this.tone(520, 0.18, 'square', 0.08 * vol); return; }
    this.tone(430, 0.13, 'square', 0.09 * vol); this.tone(540, 0.13, 'square', 0.07 * vol);
    this.tone(430, 0.16, 'square', 0.09 * vol, 0.18); this.tone(540, 0.16, 'square', 0.07 * vol, 0.18);
  },
  coin() { if (this.play('coins', 0.6)) return; this.tone(988, 0.09, 'square', 0.08); this.tone(1319, 0.25, 'square', 0.08, 0.08); },
  pickup() { if (this.play('kite_pickup', 0.8)) return; [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, 0.15, 'triangle', 0.15, i * 0.06)); },
  bat() { if (this.play('bat_hit', 1)) return; this.noise(0.08, 1800, 2, 0.6); this.tone(320, 0.12, 'triangle', 0.3, 0, -150); },
  cheer() { if (this.play('kids_cheer', 0.8)) return; this.noise(1.4, 1400, 0.6, 0.25); this.noise(1.2, 900, 0.5, 0.2, 'bandpass', 0.1); },
  crash() { if (this.play('crash', 0.8)) return; this.noise(0.35, 300, 0.7, 0.6, 'lowpass'); this.tone(90, 0.25, 'square', 0.15, 0, -40); },
  glass() { if (this.play('glass_break', 0.8)) return; this.noise(0.4, 5000, 2, 0.4, 'highpass'); [2600, 3300, 4100].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.1, i * 0.05)); },
  blip() { this.tone(740, 0.06, 'square', 0.05); },
  win() { if (this.play('mission_win', 0.8)) return; [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.18, i * 0.12)); },
  fail() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.15, i * 0.16)); },
  flap() { if (!this.play('pigeons', 0.5)) this.noise(0.6, 2400, 0.8, 0.12); },
  engineSet(on, speed, kind) {
    if (!this.engine) return; const t = this.ctx.currentTime, e = this.engine;
    const sp = Math.abs(speed), smp = kind === 'rickshaw' || kind === 'truck' ? 'rickshaw_engine' : 'bike_engine', other = smp === 'rickshaw_engine' ? 'bike_engine' : 'rickshaw_engine';
    if (this.samples[smp]) {
      const rate = kind === 'truck' ? 0.6 + sp * 0.03 : kind === 'car' ? 0.55 + sp * 0.03 : kind === 'bike' ? 0.8 + sp * 0.035 : 0.85 + sp * 0.04;
      this.fade(smp, on ? (kind === 'car' ? 0.35 : 0.55) : 0, rate); if (this.loops[other]) this.fade(other, 0, 0);
      e.eg.gain.setTargetAtTime(0, t, 0.1); return;
    }
    const base = kind === 'bike' ? 55 : kind === 'car' ? 38 : 45;
    e.eg.gain.setTargetAtTime(on ? (kind === 'car' ? 0.05 : 0.08) : 0, t, 0.1);
    e.o.frequency.setTargetAtTime(base + Math.abs(speed) * 4.2, t, 0.1);
    e.lfo.frequency.setTargetAtTime((kind === 'rickshaw' ? 14 : 22) + Math.abs(speed) * 1.6, t, 0.1);
  }
};
