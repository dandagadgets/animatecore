// ALI - graphics: procedural PBR-style textures, materials, domes & arches, post-processing, environment light.
'use strict';

const Gfx = {
  tier: 'high', tex: {}, mats: {},
  // ---------- tileable value noise ----------
  noise(size, period, octaves, seed) {
    const out = new Float32Array(size * size), r = U.rng(seed);
    let amp = 1, total = 0, P = period;
    for (let o = 0; o < octaves; o++) {
      const lat = new Float32Array(P * P); for (let i = 0; i < lat.length; i++) lat[i] = r();
      const cell = size / P;
      for (let y = 0; y < size; y++) {
        const gy = y / cell, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), ya = (y0 % P) * P, yb = ((y0 + 1) % P) * P;
        for (let x = 0; x < size; x++) {
          const gx = x / cell, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), xa = x0 % P, xb = (x0 + 1) % P;
          const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * sx, b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * sx;
          out[y * size + x] += (a + (b - a) * sy) * amp;
        }
      }
      total += amp; amp *= 0.5; P *= 2; if (P > size) break;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  },
  canvasFrom(size, fn) { const c = Tex.canvas(size, size), x = c.getContext('2d'), im = x.createImageData(size, size), d = im.data; for (let i = 0; i < size * size; i++) { const [r, g, b] = fn(i, i % size, (i / size) | 0); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c; },
  // height (Float32Array 0..1) -> tangent-space normal map canvas
  normalMap(h, size, strength) {
    return this.canvasFrom(size, (i, x, y) => {
      const l = h[y * size + (x - 1 + size) % size], rr = h[y * size + (x + 1) % size], u = h[((y - 1 + size) % size) * size + x], dn = h[((y + 1) % size) * size + x];
      let nx = (l - rr) * strength, ny = (dn - u) * strength, nz = 1; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
      return [(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255];
    });
  },
  heightFromCanvas(c) { const s = c.width, d = c.getContext('2d').getImageData(0, 0, s, s).data, h = new Float32Array(s * s); for (let i = 0; i < s * s; i++) h[i] = d[i * 4] / 255; return h; },
  texture(c, srgb = true, repeat = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.tier === 'high' ? 8 : 2; return t; },

  // ---------- detail maps (greyscale, multiplied by vertex colour) ----------
  makeDetail(kind) {
    const S = this.tier === 'high' ? 512 : 256, k = S / 512;
    const col = Tex.canvas(S, S), cx = col.getContext('2d'), hc = Tex.canvas(S, S), hx = hc.getContext('2d');
    const n1 = this.noise(S, 8, 5, kind.length * 31 + 7), n2 = this.noise(S, 32, 3, kind.length * 17 + 3);
    const fillNoise = (lo, hi, n = n1) => { const im = cx.createImageData(S, S), d = im.data; for (let i = 0; i < S * S; i++) { const v = (lo + (hi - lo) * n[i]) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } cx.putImageData(im, 0, 0); };
    const hNoise = (lo, hi, n = n2) => { const im = hx.createImageData(S, S), d = im.data; for (let i = 0; i < S * S; i++) { const v = (lo + (hi - lo) * n[i]) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } hx.putImageData(im, 0, 0); };
    const r = U.rng(kind.length * 99 + 1);
    let strength = 2;
    if (kind === 'brick') { // 2m tile: 8 bricks across, 26 rows
      fillNoise(0.78, 1.0); hNoise(0.55, 0.75);
      const bw = S / 8, bh = S / 26;
      for (let row = 0; row < 26; row++) for (let i = -1; i < 9; i++) {
        const x = i * bw + (row % 2) * bw / 2, y = row * bh, g = 0.72 + r() * 0.28;
        cx.fillStyle = `rgba(${g * 255},${g * 235},${g * 220},0.55)`; cx.fillRect(x + 1.5 * k, y + 1.5 * k, bw - 3 * k, bh - 3 * k);
        hx.fillStyle = '#d0d0d0'; hx.fillRect(x + 1.5 * k, y + 1.5 * k, bw - 3 * k, bh - 3 * k);
      }
      cx.globalCompositeOperation = 'destination-over'; cx.fillStyle = '#c9c2b8'; cx.fillRect(0, 0, S, S); cx.globalCompositeOperation = 'source-over';
      strength = 5;
    } else if (kind === 'sandstone') { // 3m tile, big blocks
      fillNoise(0.82, 1.0); hNoise(0.6, 0.8);
      const rows = 7, cols = 4;
      for (let row = 0; row < rows; row++) for (let i = -1; i <= cols; i++) {
        const bw = S / cols, bh = S / rows, x = i * bw + (row % 2) * bw / 2, y = row * bh;
        cx.strokeStyle = 'rgba(60,20,10,0.35)'; cx.lineWidth = 2 * k; cx.strokeRect(x, y, bw, bh);
        hx.strokeStyle = '#555'; hx.lineWidth = 2 * k; hx.strokeRect(x, y, bw, bh);
        cx.fillStyle = `rgba(255,240,230,${r() * 0.12})`; cx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      }
      strength = 3;
    } else if (kind === 'marble') {
      fillNoise(0.9, 1.0); hNoise(0.7, 0.75);
      cx.strokeStyle = 'rgba(120,120,130,0.18)'; cx.lineWidth = 1.2 * k;
      for (let i = 0; i < 14; i++) { cx.beginPath(); let x = r() * S, y = r() * S; cx.moveTo(x, y); for (let j = 0; j < 8; j++) { x += (r() - 0.5) * 60 * k; y += r() * 50 * k; cx.lineTo(x, y); } cx.stroke(); }
      strength = 0.6;
    } else if (kind === 'asphalt') {
      const n3 = this.noise(S, 64, 2, 5);
      const im = cx.createImageData(S, S), d = im.data;
      for (let i = 0; i < S * S; i++) { const v = (0.78 + n1[i] * 0.22 + (n3[i] > 0.82 ? 0.15 : 0) - (n3[i] < 0.12 ? 0.05 : 0)) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
      cx.putImageData(im, 0, 0); hNoise(0.3, 0.9, n3);
      cx.strokeStyle = 'rgba(20,20,20,0.5)'; cx.lineWidth = 1.5 * k; // cracks
      for (let i = 0; i < 6; i++) { cx.beginPath(); let x = r() * S, y = r() * S; cx.moveTo(x, y); for (let j = 0; j < 10; j++) { x += (r() - 0.5) * 40 * k; y += (r() - 0.5) * 40 * k; cx.lineTo(x, y); } cx.stroke(); }
      for (let i = 0; i < 2; i++) { cx.fillStyle = 'rgba(30,30,30,0.12)'; cx.beginPath(); cx.ellipse(r() * S, r() * S, (20 + r() * 50) * k, (15 + r() * 30) * k, r() * 3, 0, 7); cx.fill(); }
      strength = 2.5;
    } else if (kind === 'tiles') { // 2m tile: 4x4 pavers
      fillNoise(0.85, 1.0); hNoise(0.75, 0.8);
      const t = S / 4;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const g = 0.82 + r() * 0.18; cx.fillStyle = `rgba(${g * 255},${g * 255},${g * 250},0.6)`; cx.fillRect(i * t + 2 * k, j * t + 2 * k, t - 4 * k, t - 4 * k);
        cx.strokeStyle = 'rgba(70,70,70,0.6)'; cx.lineWidth = 3 * k; cx.strokeRect(i * t, j * t, t, t); hx.strokeStyle = '#303030'; hx.lineWidth = 4 * k; hx.strokeRect(i * t, j * t, t, t);
      }
      strength = 3;
    } else if (kind === 'grass') {
      const im = cx.createImageData(S, S), d = im.data;
      for (let i = 0; i < S * S; i++) { const v = 0.7 + n1[i] * 0.3 + (r() - 0.5) * 0.18; d[i * 4] = v * 235; d[i * 4 + 1] = v * 255; d[i * 4 + 2] = v * 210; d[i * 4 + 3] = 255; }
      cx.putImageData(im, 0, 0); hNoise(0.2, 0.9, n1);
      for (let i = 0; i < 900 * k * k; i++) { cx.strokeStyle = r() < 0.5 ? 'rgba(255,255,220,0.25)' : 'rgba(0,40,0,0.25)'; cx.lineWidth = 1; const x = r() * S, y = r() * S; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + (r() - 0.5) * 4, y - 6 * k); cx.stroke(); }
      strength = 1.5;
    } else if (kind === 'dirt') {
      const im = cx.createImageData(S, S), d = im.data;
      for (let i = 0; i < S * S; i++) { const v = 0.75 + n1[i] * 0.25 + (n2[i] - 0.5) * 0.12; d[i * 4] = v * 255; d[i * 4 + 1] = v * 248; d[i * 4 + 2] = v * 238; d[i * 4 + 3] = 255; }
      cx.putImageData(im, 0, 0); hNoise(0.3, 0.8, n1);
      for (let i = 0; i < 400 * k * k; i++) { const x = r() * S, y = r() * S, s = (1 + r() * 2.5) * k; cx.fillStyle = r() < 0.5 ? 'rgba(90,70,50,0.35)' : 'rgba(255,250,240,0.35)'; cx.beginPath(); cx.arc(x, y, s, 0, 7); cx.fill(); hx.fillStyle = '#eee'; hx.beginPath(); hx.arc(x, y, s, 0, 7); hx.fill(); }
      strength = 2;
    } else if (kind === 'wood') {
      const im = cx.createImageData(S, S), d = im.data;
      for (let i = 0; i < S * S; i++) { const x = i % S, y = (i / S) | 0, v = 0.72 + 0.2 * Math.sin((x * 0.06 + n1[i] * 9)) * 0.5 + n2[i] * 0.2; d[i * 4] = v * 255; d[i * 4 + 1] = v * 240; d[i * 4 + 2] = v * 225; d[i * 4 + 3] = 255; }
      cx.putImageData(im, 0, 0); hNoise(0.4, 0.7);
      strength = 1;
    } else { // plain plaster grunge
      fillNoise(0.86, 1.0); hNoise(0.45, 0.6, n1);
      for (let i = 0; i < 40; i++) { const g = cx.createRadialGradient(0, 0, 0, 0, 0, 1); const x = r() * S, y = r() * S, s = (10 + r() * 40) * k; cx.fillStyle = `rgba(80,70,60,${r() * 0.08})`; cx.beginPath(); cx.arc(x, y, s, 0, 7); cx.fill(); }
      strength = 1.2;
    }
    const map = this.texture(col), nrm = this.texture(this.normalMap(this.heightFromCanvas(hc), S, strength * (S / 256)), false);
    return { map, nrm };
  },

  // ---------- building facade: 4 bays x 4 floors (16m x 14m) ----------
  makeFacade() {
    const S = this.tier === 'high' ? 1024 : 512, k = S / 1024, cell = S / 4;
    const c = Tex.canvas(S, S), x = c.getContext('2d'), hc = Tex.canvas(S, S), h = hc.getContext('2d'), ec = Tex.canvas(S, S), e = ec.getContext('2d');
    const n = this.noise(S, 8, 5, 77), r = U.rng(7), rl = U.rng(99);
    const im = x.createImageData(S, S), d = im.data, him = h.createImageData(S, S), hd = him.data;
    for (let i = 0; i < S * S; i++) { const v = (0.88 + n[i] * 0.12) * 255; d[i * 4] = v; d[i * 4 + 1] = v * 0.985; d[i * 4 + 2] = v * 0.96; d[i * 4 + 3] = 255; const hv = (0.48 + n[i] * 0.06) * 255; hd[i * 4] = hd[i * 4 + 1] = hd[i * 4 + 2] = hv; hd[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); h.putImageData(him, 0, 0); e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
    const shutterCols = ['#2f6f5e', '#3b6ea5', '#7a4a2a', '#2e7d32', '#5d4037', '#1e5f74'];
    const frameCols = ['#ffffff', '#e8e2d0', '#cfe8e0', '#f3e1b4'];
    for (let fy = 0; fy < 4; fy++) {
      const Y = fy * cell;
      // cornice band at each floor line
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(0, Y + cell - 14 * k, S, 8 * k); x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, Y + cell - 6 * k, S, 6 * k);
      h.fillStyle = '#cfcfcf'; h.fillRect(0, Y + cell - 14 * k, S, 8 * k);
      for (let bx = 0; bx < 4; bx++) {
        const X = bx * cell, kind = r();
        (this.facadeCells = this.facadeCells || {})[fy * 4 + bx] = { kind, arched: kind > 0.62, door: kind > 0.84, shut: kind < 0.3 };
        if (kind < 0.1) { // blank wall with an AC unit
          x.fillStyle = '#e6e6e2'; x.fillRect(X + 70 * k, Y + 90 * k, 110 * k, 70 * k); x.fillStyle = '#9aa0a3'; for (let i = 0; i < 9; i++) x.fillRect(X + 78 * k + i * 11 * k, Y + 98 * k, 5 * k, 54 * k);
          h.fillStyle = '#f0f0f0'; h.fillRect(X + 70 * k, Y + 90 * k, 110 * k, 70 * k); continue;
        }
        const wx = X + 66 * k, wy = Y + 46 * k, ww = 124 * k, wh = 150 * k, arched = kind > 0.62, door = kind > 0.84;
        const fc = frameCols[Math.floor(r() * frameCols.length)]; this.facadeCells[fy * 4 + bx].fc = fc;
        // chajja (sunshade) above the window and its shadow
        x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(wx - 22 * k, wy - 14 * k, ww + 44 * k, 22 * k);
        x.fillStyle = '#f2efe8'; x.fillRect(wx - 26 * k, wy - 28 * k, ww + 52 * k, 14 * k); h.fillStyle = '#ffffff'; h.fillRect(wx - 26 * k, wy - 28 * k, ww + 52 * k, 14 * k);
        // frame
        const path = (ctx, inset) => { ctx.beginPath(); if (arched) { ctx.moveTo(wx + inset, wy + wh - inset + (door ? 26 * k : 0)); ctx.lineTo(wx + inset, wy + ww / 2); ctx.quadraticCurveTo(wx + inset, wy + inset, wx + ww / 2, wy + inset - 6 * k); ctx.quadraticCurveTo(wx + ww - inset, wy + inset, wx + ww - inset, wy + ww / 2); ctx.lineTo(wx + ww - inset, wy + wh - inset + (door ? 26 * k : 0)); } else ctx.rect(wx + inset, wy + inset, ww - inset * 2, wh - inset * 2 + (door ? 26 * k : 0)); ctx.closePath(); };
        x.fillStyle = fc; path(x, 0); x.fill(); h.fillStyle = '#e0e0e0'; path(h, 0); h.fill();
        const glass = x.createLinearGradient(wx, wy, wx + ww, wy + wh); glass.addColorStop(0, '#5f7d8e'); glass.addColorStop(0.45, '#2b3a46'); glass.addColorStop(1, '#1b252d');
        const shut = kind < 0.3;
        x.fillStyle = shut ? shutterCols[Math.floor(r() * shutterCols.length)] : glass; path(x, 10 * k); x.fill(); h.fillStyle = shut ? '#5a5a5a' : '#202020'; path(h, 10 * k); h.fill();
        if (shut) { x.fillStyle = 'rgba(0,0,0,0.22)'; for (let i = 0; i < 16; i++) x.fillRect(wx + 12 * k, wy + 20 * k + i * 9 * k, ww - 24 * k, 3 * k); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(wx + ww / 2 - 1.5 * k, wy + 10 * k, 3 * k, wh - 20 * k); }
        else {
          x.fillStyle = fc; x.fillRect(wx + ww / 2 - 3 * k, wy + 10 * k, 6 * k, wh - 20 * k + (door ? 26 * k : 0)); x.fillRect(wx + 10 * k, wy + wh * 0.42, ww - 20 * k, 6 * k);
          x.fillStyle = 'rgba(255,255,255,0.12)'; x.beginPath(); x.moveTo(wx + 14 * k, wy + wh - 20 * k); x.lineTo(wx + ww * 0.45, wy + 20 * k); x.lineTo(wx + ww * 0.55, wy + 20 * k); x.lineTo(wx + 24 * k, wy + wh - 20 * k); x.fill();
          if (rl() < 0.42) { e.fillStyle = rl() < 0.7 ? '#ffbf5e' : '#cfe6ff'; path(e, 10 * k); e.fill(); e.fillStyle = 'rgba(0,0,0,0.5)'; e.fillRect(wx + ww / 2 - 3 * k, wy, 6 * k, wh); }
        }
        if (arched && !shut) { x.fillStyle = ['#d7263d', '#2b59c3', '#e8c24a', '#00a19a'][Math.floor(r() * 4)]; x.globalAlpha = 0.5; x.fillRect(wx + 10 * k, wy + 10 * k, ww - 20 * k, ww / 2 - 18 * k); x.globalAlpha = 1; }
        // sill
        x.fillStyle = '#f6f3ec'; x.fillRect(wx - 8 * k, wy + wh + (door ? 26 * k : 0) - 2 * k, ww + 16 * k, 10 * k); h.fillStyle = '#ffffff'; h.fillRect(wx - 8 * k, wy + wh + (door ? 26 * k : 0) - 2 * k, ww + 16 * k, 10 * k);
        // balcony railing for doors
        if (door) { x.strokeStyle = '#2a2a2a'; x.lineWidth = 3 * k; const by = wy + wh - 30 * k; x.beginPath(); x.moveTo(wx - 14 * k, by); x.lineTo(wx + ww + 14 * k, by); x.stroke(); for (let i = 0; i <= 10; i++) { const px = wx - 14 * k + i * (ww + 28 * k) / 10; x.beginPath(); x.moveTo(px, by); x.lineTo(px, by + 56 * k); x.stroke(); if (i < 10) { x.beginPath(); x.arc(px + (ww + 28 * k) / 20, by + 28 * k, 8 * k, 0, 7); x.stroke(); } } }
        // rain stain below
        const st = x.createLinearGradient(0, wy + wh, 0, wy + wh + 70 * k); st.addColorStop(0, 'rgba(70,60,50,0.18)'); st.addColorStop(1, 'rgba(70,60,50,0)'); x.fillStyle = st; x.fillRect(wx + 10 * k, wy + wh + 8 * k, ww - 20 * k, 70 * k);
      }
    }
    // a few pipes and wires
    x.strokeStyle = 'rgba(60,60,60,0.55)'; x.lineWidth = 5 * k; for (let i = 0; i < 3; i++) { const px = r() * S; x.beginPath(); x.moveTo(px, 0); x.lineTo(px, S); x.stroke(); }
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 4, 4);
    const map = this.texture(c), nrm = this.texture(this.normalMap(this.heightFromCanvas(hc), S, 6 * k), false), em = this.texture(ec);
    return { map, nrm, em };
  },
  waterNormals() {
    const S = 256, h = this.noise(S, 8, 4, 404), h2 = this.noise(S, 16, 3, 405); for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.6 + h2[i] * 0.4;
    const t = this.texture(this.normalMap(h, S, 6), false); return t;
  },
  curbTexture() {
    const c = Tex.canvas(128, 16), x = c.getContext('2d');
    for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#111111' : '#ffd21f'; x.fillRect(i * 32, 0, 32, 16); }
    return this.texture(c);
  },

  // ---------- materials ----------
  M(o) { // standard on desktop, lambert (with the same maps) on phones
    const base = Object.assign({ vertexColors: true }, o); const rough = base.roughness ?? 0.9, metal = base.metalness ?? 0; delete base.roughness; delete base.metalness;
    if (this.tier === 'high') return new THREE.MeshStandardMaterial(Object.assign(base, { roughness: rough, metalness: metal }));
    delete base.envMapIntensity; return new THREE.MeshLambertMaterial(base);
  },
  initMaterials() {
    const mk = (kind, rough, ns = 0.6) => { const t = this.makeDetail(kind); this.tex[kind] = t; return this.M({ map: t.map, normalMap: t.nrm, normalScale: new THREE.Vector2(ns, ns), roughness: rough }); };
    this.mats = {
      plain: mk('plain', 0.88, 0.4), brick: mk('brick', 0.92, 0.9), sandstone: mk('sandstone', 0.85, 0.6), marble: mk('marble', 0.35, 0.25),
      asphalt: mk('asphalt', 0.95, 0.5), tiles: mk('tiles', 0.9, 0.6), grass: mk('grass', 1.0, 0.5), dirt: mk('dirt', 1.0, 0.6), wood: mk('wood', 0.8, 0.4),
    };
    const f = this.makeFacade(); this.tex.facade = f;
    this.mats.facade = this.M({ map: f.map, normalMap: f.nrm, normalScale: new THREE.Vector2(0.9, 0.9), emissiveMap: f.em, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.86 });
    this.mats.curb = this.M({ map: this.curbTexture(), vertexColors: false, roughness: 0.8 });
    this.mats.paint = this.M({ roughness: 0.32, metalness: 0.25, envMapIntensity: 1.2 });
    this.mats.chrome = this.M({ roughness: 0.16, metalness: 1.0, envMapIntensity: 1.4 });
    this.mats.rubber = this.M({ roughness: 0.95 });
    this.mats.glass = this.M({ roughness: 0.06, metalness: 0.4, envMapIntensity: 1.6 });
    this.mats.cloth = this.M({ roughness: 1.0 });
    this.mats.skin = this.M({ roughness: 0.65 });
    this.mats.leaf = this.M({ roughness: 0.85, flatShading: true });
    this.mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.mats.water = this.tier === 'high' ? new THREE.MeshStandardMaterial({ color: '#2f7f97', roughness: 0.08, metalness: 0.1, normalMap: this.waterNormals(), normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.3 })
      : new THREE.MeshLambertMaterial({ color: '#3f8fa6' });
    if (this.mats.water.normalMap) this.mats.water.normalMap.repeat.set(40, 40);
  },
  // route GeoBuilder calls to a builder per material, picked by colour
  router(routes, def, tiles) { return new Router(routes, def, tiles); },

  // ---------- shapes ----------
  // Mughal onion dome: lathe profile (radius r, total height h incl. finial base)
  onionDome(r, h, seg = 20) {
    const pts = [], N = 18;
    for (let i = 0; i <= N; i++) { const t = i / N, y = t * h, bulge = Math.sin(Math.min(1, t * 1.25) * Math.PI) * 0.22, rad = r * (t < 0.08 ? 0.92 + t : Math.max(0, Math.cos(t * Math.PI * 0.5) * (1 + bulge) - Math.pow(t, 6) * 0.2)); pts.push(new THREE.Vector2(Math.max(0.001, rad), y)); }
    pts.push(new THREE.Vector2(0.001, h)); return new THREE.LatheGeometry(pts, seg);
  },
  finial(h) { const pts = [[0.001, 0], [0.12, 0.05], [0.16, 0.2], [0.08, 0.32], [0.22, 0.42], [0.08, 0.55], [0.14, 0.62], [0.05, 0.75], [0.04, 1]].map(([a, b]) => new THREE.Vector2(a * h * 0.6, b * h)); return new THREE.LatheGeometry(pts, 10); },
  // pointed Mughal arch outline as a Shape (width w, height h, centred on x, base at y=0)
  archShape(w, h) {
    const s = new THREE.Shape(), r = w / 2, sh = h - r * 1.15;
    s.moveTo(-r, 0); s.lineTo(-r, sh); s.quadraticCurveTo(-r, sh + r * 0.95, 0, h); s.quadraticCurveTo(r, sh + r * 0.95, r, sh); s.lineTo(r, 0); s.lineTo(-r, 0);
    return s;
  },
  arch(w, h, depth = 0.1) { return new THREE.ExtrudeGeometry(this.archShape(w, h), { depth, bevelEnabled: false, steps: 1 }); },
  archFrame(w, h, t, depth = 0.15) { const s = this.archShape(w + t * 2, h + t); s.holes.push(this.archShape(w, h)); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, steps: 1 }); },

  // ---------- post-processing + environment ----------
  initPost(renderer, scene, camera) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envHour = -99;
    if (this.tier !== 'high' || !THREE.EffectComposer) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    const comp = this.composer = new THREE.EffectComposer(renderer, rt);
    comp.addPass(new THREE.RenderPass(scene, camera));
    this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.55, 0.9); comp.addPass(this.bloom);
    this.grade = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, warm: { value: 0.03 }, vig: { value: 0.32 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float warm; uniform float vig; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv); c.rgb *= vec3(1.0+warm, 1.0, 1.0-warm*1.2);
          float l = dot(c.rgb, vec3(0.299,0.587,0.114)); c.rgb = mix(vec3(l), c.rgb, 1.12);
          vec2 d = vUv - 0.5; c.rgb *= 1.0 - dot(d,d) * vig * 1.6; gl_FragColor = c; }`
    });
    comp.addPass(this.grade); comp.addPass(new THREE.OutputPass());
  },
  resize(w, h, renderer) { if (this.composer) { this.composer.setSize(w, h); this.composer.setPixelRatio && this.composer.setPixelRatio(renderer.getPixelRatio()); } },
  render(renderer, scene, camera) { if (this.composer) this.composer.render(); else renderer.render(scene, camera); },
  updateEnv(renderer, scene, hour, night) {
    if (Math.abs(hour - this.envHour) < (this.tier === 'high' ? 0.15 : 0.5) && this.envHour > -1) return;
    this.envHour = hour;
    if (!this.envSky) { this.envSky = new THREE.Mesh(Sky.dome.geometry, Sky.dome.material); this.envScene.add(this.envSky); this.envScene.add(new THREE.HemisphereLight('#ffffff', '#806040', 0.2)); }
    const old = scene.environment; scene.environment = this.pmrem.fromScene(this.envScene, 0, 1, 1000).texture; if (old) old.dispose();
    if (this.bloom) { this.bloom.strength = 0.28 + night * 0.75; this.bloom.threshold = 0.92 - night * 0.25; }
    if (this.grade) this.grade.uniforms.warm.value = 0.03 + (1 - Math.abs(Math.cos((hour - 12) / 12 * Math.PI))) * 0.0;
  }
};

class Router {
  constructor(routes, def, tiles) { this.routes = {}; for (const k in routes) this.routes[k.toLowerCase()] = routes[k]; this.def = def; this.tiles = tiles || {}; this.b = {}; }
  pick(color) { const k = this.routes[String(color).toLowerCase()] || this.def; return this.b[k] || (this.b[k] = new GeoBuilder(this.tiles[k] ?? 2)); }
  box(x, y, z, w, h, d, c, ry) { return this.pick(c).box(x, y, z, w, h, d, c, ry); }
  cyl(x, y, z, rt, rb, h, c, seg, ry, open) { return this.pick(c).cyl(x, y, z, rt, rb, h, c, seg, ry, open); }
  sphere(x, y, z, r, c, sy, ws, hs, tl) { return this.pick(c).sphere(x, y, z, r, c, sy, ws, hs, tl); }
  cone(x, y, z, r, h, c, seg) { return this.pick(c).cone(x, y, z, r, h, c, seg); }
  geo(g, c, m, uvs) { return this.pick(c).geo(g, c, m, uvs); }
  as(key) { return this.b[key] || (this.b[key] = new GeoBuilder(this.tiles[key] ?? 2)); }
  meshes(mats, scene, cast, receive) { const out = []; for (const k in this.b) { if (!this.b[k].parts.length) continue; const m = this.b[k].mesh(mats[k] || mats.plain, cast); m.castShadow = cast && k !== 'asphalt' && k !== 'tiles' && k !== 'grass' && k !== 'dirt'; m.receiveShadow = receive; scene.add(m); out.push(m); } return out; }
}
