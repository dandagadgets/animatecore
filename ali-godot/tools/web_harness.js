const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const S = process.env.S, NM = S + '/t/node_modules/three/';
exports.sleep = ms => new Promise(r => setTimeout(r, ms));
exports.open = async (opts = { viewport: { width: 1280, height: 720 } }) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext(opts);
  await ctx.route('**/*', r => {
    const u = r.request().url(); const m = u.match(/cdn\.jsdelivr\.net\/npm\/three@0\.158\.0\/(.*)$/);
    if (m) return r.fulfill({ body: fs.readFileSync(NM + m[1]), contentType: 'application/javascript' });
    if (u.startsWith('http://127.0.0.1')) return r.continue();
    return r.abort();
  });
  const p = await ctx.newPage(); p.errs = [];
  p.on('console', m => { if (m.type() === 'error') p.errs.push(m.text()); });
  p.on('pageerror', e => p.errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  await p.goto('http://127.0.0.1:8765/test.html');
  await p.waitForFunction(() => typeof Game !== 'undefined' && Game.mode === 'title', null, { timeout: 120000, polling: 1000 }).catch(e => console.log('TIMEOUT', p.errs.join('\n')));
  await p.evaluate(() => { window.__aliFreeze = true; Game.frame(0.016); });
  return { b, p, ctx };
};
// teleport + render a still: place player, set hour, yaw/pitch, render N frames without the slow clock
exports.still = async (p, file, o) => {
  await p.evaluate(o => {
    const g = Game; if (g.mode === 'title') { document.getElementById('title').hidden = true; document.getElementById('hud').hidden = false; g.mode = 'play'; }
    if (o.x !== undefined) { if (g.player.vehicle) g.exitVehicle(true); g.player.x = o.x; g.player.z = o.z; }
    if (o.drive) { const v = Vehicles.list.find(v => !v.traffic && v.type === o.drive); v.x = o.x; v.z = o.z; v.heading = o.yaw; g.enterVehicle(v); }
    g.hour = o.hour; g.cam.yaw = o.yaw; g.player.heading = o.yaw; g.cam.pitch = o.pitch ?? 0.3; g.cam.manualT = 99; if (o.dist) g.cam.dist = o.dist;
    HUD.toastT = 99; document.getElementById('toast').classList.remove('show');
    window.__aliFreeze = true; g.noRender = true; for (let i = 0; i < 10; i++) g.frame(0.016); g.noRender = false; g.frame(0.016);
    if (o.hideHud) document.getElementById('hud').hidden = true;
  }, o);
  await exports.sleep(300);
  await p.screenshot({ path: S + '/shots/' + file });
};
