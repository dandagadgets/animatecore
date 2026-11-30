// Generates grime / poster / road-damage decal textures (albedo with alpha, plus normal / ORM where useful).
const { chromium } = require('playwright'); const fs = require('fs');
const OUT = '/home/user/animatecore/ali-godot/assets/textures/decals/';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const ur = fs.readFileSync('/home/user/animatecore/ali-godot/assets/fonts/NotoNastaliqUrdu-Bold.woff2').toString('base64');
  const ba = fs.readFileSync('/home/user/animatecore/ali-godot/assets/fonts/Baloo2-ExtraBold.woff2').toString('base64');
  await p.setContent(`<style>@font-face{font-family:U;src:url(data:font/woff2;base64,${ur})}@font-face{font-family:B;src:url(data:font/woff2;base64,${ba})}</style><body></body>`);
  await p.evaluate(() => Promise.all([document.fonts.load('60px U', 'لاہور'), document.fonts.load('40px B', 'SALE')]));
  const files = await p.evaluate(() => {
    const out = {};
    let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const C = (w = 512, h = 512) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const vnoise = (S, P, oct, sd) => { seed = sd; const out = new Float32Array(S * S); let amp = 1, tot = 0;
      for (let o = 0; o < oct; o++, P *= 2) { const lat = new Float32Array(P * P).map(() => R()), cell = S / P;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
          const L = (i, j) => lat[((j % P + P) % P) * P + ((i % P + P) % P)]; const a = L(x0, y0) + (L(x0 + 1, y0) - L(x0, y0)) * sx, bb = L(x0, y0 + 1) + (L(x0 + 1, y0 + 1) - L(x0, y0 + 1)) * sx; out[y * S + x] += (a + (bb - a) * sy) * amp; }
        tot += amp; amp *= 0.5; }
      for (let i = 0; i < out.length; i++) out[i] /= tot; return out; };
    const put = (name, c) => out[name] = c.toDataURL('image/png').split(',')[1];
    const normalFrom = (h, S, k) => { const c = C(S, S), x = c.getContext('2d'), im = x.createImageData(S, S); for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, l = h[y * S + Math.max(0, xx - 1)], r = h[y * S + Math.min(S - 1, xx + 1)], u = h[Math.max(0, y - 1) * S + xx], d = h[Math.min(S - 1, y + 1) * S + xx]; let nx = (l - r) * k, ny = (u - d) * k, nz = 1; const L = Math.hypot(nx, ny, nz); im.data[i * 4] = (nx / L * 0.5 + 0.5) * 255; im.data[i * 4 + 1] = (ny / L * 0.5 + 0.5) * 255; im.data[i * 4 + 2] = (nz / L * 0.5 + 0.5) * 255; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c; };
    const radialMask = (S, n, soft) => (x, y) => { const dx = (x / S - 0.5) * 2, dy = (y / S - 0.5) * 2, d = Math.hypot(dx, dy); return Math.max(0, Math.min(1, (1 - d - (n - 0.5) * 0.6) / soft)); };
    // 1-2 grime blotches
    for (const [name, col, sd] of [['grime_a', [40, 32, 24], 11], ['grime_b', [55, 48, 30], 23]]) {
      const S = 512, n = vnoise(S, 6, 5, sd), c = C(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), m = radialMask(S, 0, 0.5);
      for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, v = n[i], a = Math.max(0, Math.min(1, (v - 0.36) * 2.6)) * m(xx, y) * 0.95; im.data[i * 4] = col[0] + v * 30; im.data[i * 4 + 1] = col[1] + v * 25; im.data[i * 4 + 2] = col[2] + v * 15; im.data[i * 4 + 3] = a * 255; }
      x.putImageData(im, 0, 0); put(name, c);
    }
    // base grime: dirt splashed up the bottom of walls
    { const S = 512, n = vnoise(S, 8, 5, 333), c = C(S, S), x = c.getContext('2d'), im = x.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, h = y / S, v = n[i], edge = Math.min(1, Math.min(xx, S - xx) / 60);
        const a = Math.max(0, Math.min(1, (h - 0.25 - (v - 0.5) * 0.5) * 1.8)) * edge * (0.55 + v * 0.45);
        im.data[i * 4] = 52 + v * 30; im.data[i * 4 + 1] = 44 + v * 24; im.data[i * 4 + 2] = 32 + v * 14; im.data[i * 4 + 3] = a * 235; }
      x.putImageData(im, 0, 0); seed = 334; for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(60,48,32,${0.2 + R() * 0.5})`; x.beginPath(); x.arc(R() * S, S - Math.pow(R(), 2) * S * 0.75, 1 + R() * 4, 0, 7); x.fill(); }
      put('base_grime', c); }
    // 3 rain streaks (vertical water stains)
    { const S = 512, c = C(S, S), x = c.getContext('2d'); seed = 31;
      for (let i = 0; i < 60; i++) { const sx = R() * S, len = 120 + R() * 380, w = 3 + R() * 14, g = x.createLinearGradient(0, 0, 0, len); g.addColorStop(0, 'rgba(45,38,30,0.55)'); g.addColorStop(1, 'rgba(45,38,30,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(sx, 0, w, len, 0, 0, Math.PI); x.fill(); }
      const top = x.createLinearGradient(0, 0, 0, 60); top.addColorStop(0, 'rgba(35,30,25,0.6)'); top.addColorStop(1, 'rgba(35,30,25,0)'); x.fillStyle = top; x.fillRect(0, 0, S, 60); put('streaks', c); }
    // 4 paan stains (red splatter)
    { const S = 256, c = C(S, S), x = c.getContext('2d'); seed = 41;
      for (let i = 0; i < 90; i++) { const a = R() * 6.28, d = Math.pow(R(), 1.8) * 110, r = (1 - d / 120) * (2 + R() * 9); x.fillStyle = `rgba(${130 + R() * 40},${20 + R() * 20},${15 + R() * 15},${0.5 + R() * 0.4})`; x.beginPath(); x.arc(128 + Math.cos(a) * d, 110 + Math.sin(a) * d * 0.7 + d * 0.4, r, 0, 7); x.fill(); }
      for (let i = 0; i < 8; i++) { const sx = 90 + R() * 80, g = x.createLinearGradient(0, 110, 0, 256); g.addColorStop(0, 'rgba(140,25,18,0.6)'); g.addColorStop(1, 'rgba(140,25,18,0)'); x.fillStyle = g; x.fillRect(sx, 110, 2 + R() * 3, 80 + R() * 60); }
      put('paan', c); }
    // 5 cracks (albedo + normal)
    { const S = 512, c = C(S, S), x = c.getContext('2d'), h = C(S, S), hx = h.getContext('2d'); hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S); seed = 51;
      const crack = (px, py, ang, len, w, depth) => { x.strokeStyle = `rgba(25,20,15,${0.75})`; hx.strokeStyle = '#000'; for (const ctx of [x, hx]) { ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, py); } let X = px, Y = py;
        for (let i = 0; i < len; i++) { ang += (R() - 0.5) * 0.8; X += Math.cos(ang) * 10; Y += Math.sin(ang) * 10; x.lineTo(X, Y); hx.lineTo(X, Y); if (depth < 3 && R() < 0.12) crack(X, Y, ang + (R() - 0.5) * 2, len * 0.4, w * 0.6, depth + 1); }
        x.stroke(); hx.stroke(); };
      crack(256, 256, R() * 6.28, 28, 3.2, 0); crack(256, 256, R() * 6.28, 22, 2.6, 0); crack(240, 270, R() * 6.28, 18, 2.2, 0);
      put('cracks', c); const hd = hx.getImageData(0, 0, S, S).data, hh = new Float32Array(S * S); for (let i = 0; i < S * S; i++) hh[i] = hd[i * 4] / 255; put('cracks_n', normalFrom(hh, S, 4)); }
    // 6 oil stain
    { const S = 512, n = vnoise(S, 4, 4, 61), c = C(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), m = radialMask(S, 0, 0.35);
      for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, v = n[i], mm = m(xx, y) * Math.max(0, Math.min(1, (v - 0.3) * 3)); im.data[i * 4] = 12; im.data[i * 4 + 1] = 12; im.data[i * 4 + 2] = 14; im.data[i * 4 + 3] = mm * 0.75 * 255; }
      x.putImageData(im, 0, 0); put('oil', c); }
    // 7 pothole (albedo + normal)
    { const S = 512, n = vnoise(S, 8, 4, 71), c = C(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), hh = new Float32Array(S * S);
      for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, dx = (xx / S - 0.5) * 2, dy = (y / S - 0.5) * 2.4, d = Math.hypot(dx, dy) + (n[i] - 0.5) * 0.35, inside = d < 0.62, rim = Math.max(0, 1 - Math.abs(d - 0.66) / 0.08);
        const v = n[i]; im.data[i * 4] = inside ? 38 + v * 30 : 60; im.data[i * 4 + 1] = inside ? 34 + v * 26 : 58; im.data[i * 4 + 2] = inside ? 30 + v * 20 : 55; im.data[i * 4 + 3] = (inside ? 0.95 : rim * 0.6) * 255; hh[i] = inside ? 0.2 + v * 0.2 : 0.5 + rim * 0.2; }
      x.putImageData(im, 0, 0); put('pothole', c); put('pothole_n', normalFrom(hh, S, 6)); }
    // 8 puddle (albedo mask + ORM with low roughness)
    { const S = 512, n = vnoise(S, 5, 4, 81), c = C(S, S), x = c.getContext('2d'), im = x.createImageData(S, S), o = C(S, S), ox = o.getContext('2d'), om = ox.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, dx = (xx / S - 0.5) * 2, dy = (y / S - 0.5) * 2, d = Math.hypot(dx, dy * 1.3) + (n[i] - 0.5) * 0.7, a = Math.max(0, Math.min(1, (0.7 - d) / 0.12));
        im.data[i * 4] = 30; im.data[i * 4 + 1] = 34; im.data[i * 4 + 2] = 38; im.data[i * 4 + 3] = a * 255; om.data[i * 4] = 255; om.data[i * 4 + 1] = 8; om.data[i * 4 + 2] = 0; om.data[i * 4 + 3] = 255; }
      x.putImageData(im, 0, 0); ox.putImageData(om, 0, 0); put('puddle', c); put('puddle_orm', o); }
    // 9 manhole (albedo + normal)
    { const S = 256, c = C(S, S), x = c.getContext('2d'), h = C(S, S), hx = h.getContext('2d');
      x.fillStyle = '#2b2b2b'; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill(); x.strokeStyle = '#4a4a4a'; x.lineWidth = 10; x.stroke();
      hx.fillStyle = '#7a7a7a'; hx.fillRect(0, 0, S, S); hx.fillStyle = '#909090'; hx.beginPath(); hx.arc(128, 128, 112, 0, 7); hx.fill();
      for (let i = -5; i <= 5; i++) { x.fillStyle = '#1c1c1c'; x.fillRect(28, 128 + i * 18 - 4, 200, 8); hx.fillStyle = '#505050'; hx.fillRect(28, 128 + i * 18 - 4, 200, 8); }
      x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill();
      put('manhole', c); const hd = hx.getImageData(0, 0, S, S).data, hh = new Float32Array(S * S); for (let i = 0; i < S * S; i++) hh[i] = hd[i * 4] / 255; put('manhole_n', normalFrom(hh, S, 5)); }
    // 10 skid marks
    { const S = 512, c = C(S, S), x = c.getContext('2d'); seed = 91;
      for (const off of [-60, 60]) { x.strokeStyle = 'rgba(15,15,15,0.55)'; x.lineWidth = 34; x.lineCap = 'round'; x.beginPath(); x.moveTo(256 + off, 500); x.bezierCurveTo(256 + off, 350, 220 + off + R() * 80, 200, 300 + off, 20); x.stroke(); }
      put('skid', c); }
    // 11-16 posters & wall chalking (Urdu)
    const posters = [
      { bg: '#f2e6c8', head: 'عظیم الشان جلسہ', sub: 'JALSA · SUNDAY 5 PM', band: '#01411c', acc: '#d7263d' },
      { bg: '#ffeb3b', head: 'سیل! سیل! سیل!', sub: 'ANARKALI SALE 50%', band: '#d7263d', acc: '#01411c' },
      { bg: '#e3f2fd', head: 'حکیم صاحب سے ملیں', sub: 'DAWAKHANA · 0300-555-0147', band: '#1565c0', acc: '#e6007e' },
      { bg: '#fce4ec', head: 'کرکٹ ٹورنامنٹ', sub: 'GALI CRICKET CUP · PRIZE Rs 5000', band: '#e6007e', acc: '#ffcc00' },
      { bg: '#e8f5e9', head: 'اکیڈمی میں داخلے جاری', sub: 'ADMISSIONS OPEN · MATRIC / FSc', band: '#2e7d32', acc: '#ff6a00' },
    ];
    posters.forEach((P, k) => { const W = 384, H = 512, c = C(W, H), x = c.getContext('2d'); seed = 101 + k;
      x.fillStyle = P.bg; x.beginPath(); x.moveTo(6, 4); for (let i = 0; i <= 12; i++) x.lineTo(6 + i * 31 + (R() - 0.5) * 6, 4 + R() * 8); for (let i = 0; i <= 16; i++) x.lineTo(W - 4 - R() * 8, 4 + i * 32); for (let i = 12; i >= 0; i--) x.lineTo(6 + i * 31, H - 6 - R() * 14); x.closePath(); x.fill();
      x.fillStyle = P.band; x.fillRect(0, 40, W, 120); x.fillStyle = '#fff'; let fs = 58; x.textAlign = 'center'; x.direction = 'rtl'; do { x.font = fs + 'px U'; fs -= 2; } while (x.measureText(P.head).width > W - 40 && fs > 20); x.fillText(P.head, W / 2, 112);
      x.direction = 'ltr'; x.fillStyle = P.acc; x.fillRect(40, 210, W - 80, 150); x.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 5; i++) x.fillRect(60 + i * 56, 240 + (i % 2) * 30, 40, 100 - (i % 2) * 30);
      x.fillStyle = '#1a1a1a'; x.font = '30px B'; x.fillText(P.sub.split(' · ')[0], W / 2, 410); x.font = '22px B'; x.fillText(P.sub.split(' · ')[1] || '', W / 2, 450);
      // weathering
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(90,70,40,0)'); g.addColorStop(1, 'rgba(90,70,40,0.35)'); x.fillStyle = g; x.globalCompositeOperation = 'source-atop'; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(0,0,0,0)'; x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.ellipse(R() * W, R() < 0.5 ? R() * 60 : H - R() * 60, 20 + R() * 40, 10 + R() * 30, R() * 3, 0, 7); x.fillStyle = 'rgba(0,0,0,1)'; x.fill(); }
      x.globalCompositeOperation = 'source-over'; put('poster_' + k, c); });
    const chalk = [['لاہور زندہ باد', '#111'], ['یہاں گاڑی کھڑی کرنا منع ہے', '#b71c1c'], ['پاکستان زندہ باد', '#0b5d2a'], ['حکیم جی ۔ فون ۰۳۰۰۵۵۵۰۱۴۷', '#1a237e'], ['یہاں کوڑا پھینکنا منع ہے', '#b71c1c']];
    chalk.forEach(([t, col], k) => { const W = 1024, H = 256, c = C(W, H), x = c.getContext('2d'); x.font = '92px U'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillStyle = col; x.globalAlpha = 0.85; x.fillText(t, W / 2, 170); x.globalAlpha = 1;
      x.globalCompositeOperation = 'destination-out'; seed = 201 + k; for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(0,0,0,${R() * 0.6})`; x.fillRect(R() * W, R() * H, 2 + R() * 6, 2 + R() * 6); } put('chalk_' + k, c); });
    return out;
  });
  for (const k in files) fs.writeFileSync(OUT + k + '.png', Buffer.from(files[k], 'base64'));
  console.log(Object.keys(files).length, 'decal textures'); await b.close();
})();
