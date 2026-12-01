// Export the browser game's generated city, characters and vehicles to glTF + JSON for the Godot version.
const L = require('./web_harness.js'); const fs = require('fs'); const path = require('path');
const OUT = '/home/user/animatecore/ali-godot/assets';
const worldData = p => p.evaluate(() => {
    const W = World, r = v => Math.round(v * 100) / 100;
    const col = W.colliders.map(c => c.t === 'b' ? ['b', r(c.minX), r(c.maxX), r(c.minZ), r(c.maxZ), c.tag || ''] : ['c', r(c.x), r(c.z), r(c.r), c.tag || '']);
    const pl = {}; for (const k in W.places) { const q = W.places[k]; pl[k] = Object.assign({}, q); }
    const parked = []; for (const v of Vehicles.list) if (!v.traffic) parked.push({ type: v.type, x: r(v.x), z: r(v.z), h: r(v.heading) });
    const wires = W.wires.map(w => w.map(r));
    return JSON.stringify({ colliders: col, walkSegs: W.walkSegs.map(s => s.map(r)), roadSegs: W.roadSegs.map(s => s.map(r)), nodes: W.nodes.map(n => ({ x: n.x, z: n.z, out: n.out })),
      places: pl, kiteSpots: Kites.pickups.map(k => [r(k.x), r(k.z)]), lamps: W.lamps.map(l => l.map(r)), pigeonSpots: W.pigeonSpots, dhabaSeats: W.dhabaSeats, windowSpots: W.windowSpots,
      homeDoor: W.homeDoor, minarTop: W.minarTop, roofTops: (W.roofTops || []).map(t => t.map(r)), wires, parked, bounds: W.BOUNDS, cricket: { BX: Cricket.BX, Z: Cricket.Z } });
  });
(async () => {
  const { b, p } = await L.open({ viewport: { width: 400, height: 300 } });
  await p.addScriptTag({ type: 'module', content: "import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'; window.GLTFExporter = GLTFExporter; window.__gx = 1;" });
  await p.waitForFunction(() => window.__gx === 1);
  await p.evaluate(() => {
    window.__aliFreeze = true;
    window.exportGLB = obj => new Promise((res, rej) => new GLTFExporter().parse(obj, buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); res(btoa(s)); }, rej, { binary: true, onlyVisible: false, maxTextureSize: 2048 }));
    for (const k in Gfx.mats) Gfx.mats[k].name = k; World.mats.sign.name = 'sign'; Chars.vmat && (Chars.vmat.name = 'char');
    Gfx.mats.facade.emissiveIntensity = 1; World.mats.sign.emissiveIntensity = 1; World.mats.glow.color.setScalar(1);
    Vehicles.artMats.forEach((m, i) => m.name = 'art' + i);
  });
  const save = (rel, b64) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64')); console.log('wrote', rel, (fs.statSync(f).size / 1e6).toFixed(2) + 'MB'); };
  // 1) static city: meshes parented directly to the scene that use world materials
  const city = await p.evaluate(async () => {
    const G = Gfx.mats, keep = new Set([G.facade, G.plain, G.brick, G.sandstone, G.marble, G.asphalt, G.tiles, G.grass, G.dirt, G.wood, G.curb, G.chrome, G.glow, World.mats.sign]);
    const grp = new THREE.Group(); let i = 0;
    for (const o of Game.scene.children.slice()) if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && keep.has(o.material)) { const c = o.clone(); c.name = (o.material.name || 'm') + '_' + (i++); grp.add(c); }
    // stuck kites (double sided lambert) too
    for (const o of Game.scene.children) if (o.isMesh && !o.isInstancedMesh && o.material && o.material.side === THREE.DoubleSide && o.material.vertexColors && o.geometry.attributes.position.count > 100) { const c = o.clone(); c.name = 'stuckkites'; c.material = c.material.clone(); c.material.name = 'kitepaper'; grp.add(c); }
    return exportGLB(grp);
  });
  save('models/city.glb', city);
  // building boxes and the facade texture's window layout, for the 3D window details built in Godot
  const fac = await p.evaluate(() => JSON.stringify({ facades: (GeoBuilder.facades || []).map(f => f.map(v => +(+v).toFixed(3))), cells: Gfx.facadeCells }));
  fs.writeFileSync(path.join(OUT, 'data/facades.json'), fac); console.log('wrote data/facades.json', fac.length);
  if (process.env.ONLY_CITY) { fs.writeFileSync(OUT + '/data/world.json', await worldData(p)); console.log('wrote world.json'); await b.close(); return; }
  // 2) tree species geometries (as single meshes) + instances
  const trees = await p.evaluate(async () => {
    const out = {}; const pairs = World.treeMeshes;
    const data = [];
    for (let k = 0; k < pairs.length; k++) {
      const [trunk, crown, species] = pairs[k], grp = new THREE.Group(); grp.name = species;
      const t = new THREE.Mesh(trunk.geometry, trunk.material.clone()); t.name = 'trunk'; t.material.name = 'bark';
      const c = new THREE.Mesh(crown.geometry, crown.material.clone()); c.name = 'crown'; c.material.name = 'leaves'; c.material.onBeforeCompile = () => { };
      grp.add(t, c); out['tree' + k] = await exportGLB(grp);
      const m = new THREE.Matrix4(), col = new THREE.Color(), list = [];
      for (let i = 0; i < crown.count; i++) { crown.getMatrixAt(i, m); crown.getColorAt(i, col); list.push([...m.elements.map(v => +v.toFixed(4)), +col.r.toFixed(3), +col.g.toFixed(3), +col.b.toFixed(3)]); }
      data.push({ species, list });
    }
    out.data = btoa(JSON.stringify(data)); return out;
  });
  for (const k in trees) if (k !== 'data') save('models/' + k + '.glb', trees[k]);
  save('data/trees.json', trees.data);
  // 3) vehicles: every type & colour used
  const vlist = [['rickshaw', '#1f8f3a', { trim: '#ffcc00', art: 0 }], ['rickshaw', '#1d5fb8', { trim: '#ffffff', art: 1 }], ['rickshaw', '#151515', { trim: '#ffcc00', art: 2 }], ['rickshaw', '#0b7a75', { trim: '#ff6a00', art: 0 }], ['rickshaw', '#1f8f3a', { trim: '#ffffff', art: 1 }],
    ['car', '#f0f0f0', {}], ['car', '#bfc5c9', {}], ['car', '#b71c1c', {}], ['car', '#1e4fa0', {}], ['car', '#222222', {}], ['car', '#d9d4c7', {}],
    ['bike', '#c62828', {}], ['bike', '#1565c0', {}], ['bike', '#222222', {}], ['truck', '#f2a900', { art: 0 }], ['truck', '#e65100', { art: 1 }], ['truck', '#00897b', { art: 2 }]];
  const vnames = [];
  for (let i = 0; i < vlist.length; i++) {
    const [t, c, o] = vlist[i]; const name = t + '_' + i;
    const b64 = await p.evaluate(async ([t, c, o]) => exportGLB(Vehicles.build(t, c, o)), [t, c, o]);
    save('models/vehicles/' + name + '.glb', b64); vnames.push({ name, type: t, color: c });
  }
  // 4) characters: Ali outfits, mission NPCs, and a crowd of varied people
  const cdefs = [];
  const KZ = [['#f2f2ee', '#1f2a3a'], ['#9fd0f0', null], ['#2e3b4e', null], ['#e8d9b0', '#5d4037'], ['#b6d7a8', null], ['#a33b3b', '#1f1f1f'], ['#f4c27a', null], ['#1d1d1d', '#7a1f1f'], ['#ddd0f0', '#2b3a55']];
  KZ.forEach(([k, v], i) => cdefs.push(['ali_' + i, { kameez: k, shalwar: k, vest: v, skin: '#d9a678', scale: 1, shoes: '#6b3f1f', quiff: true }]));
  cdefs.push(['ammi', { female: true, kameez: '#ffb000', dupatta: '#00a19a', skin: '#d9a678', scale: 1 }]);
  cdefs.push(['ustad', { stache: true, kameez: '#8b6e4e', vest: '#2e2e2e', pagri: '#f4f4f0', old: true, scale: 1 }]);
  cdefs.push(['bilal', { kid: true, kameez: '#00a19a', scale: 1 }]);
  cdefs.push(['kid_a', { kid: true, kameez: '#e8c24a', scale: 1 }]); cdefs.push(['kid_b', { kid: true, kameez: '#d65f7a', scale: 1 }]);
  cdefs.push(['naanwala', { stache: true, beard: true, kameez: '#f2f2ee', topi: true, scale: 1 }]);
  cdefs.push(['darzi', { stache: true, kameez: '#2e3b4e', old: true, scale: 1 }]);
  cdefs.push(['chaiwala', { stache: true, kameez: '#c9c9c9', vest: '#5d4037', scale: 1 }]);
  for (let i = 0; i < 36; i++) cdefs.push(['ped_' + i, null]);
  const cmeta = [];
  for (const [name, o] of cdefs) {
    const r = await p.evaluate(async ([name, o]) => {
      let opts = o;
      if (!opts) { const female = U.R() < 0.35, kid = !female && U.R() < 0.12, old = !kid && U.R() < 0.2; opts = { female, kid, old, beard: !female && !kid && U.R() < 0.4, stache: !female && !kid && U.R() < 0.5, topi: !female && !kid && U.R() < 0.2, pagri: !female && !kid && U.R() < 0.06 ? U.pick(['#f4f4f0', '#d9b44a', '#5b8fd1']) : null, vest: !female && U.R() < 0.15 ? U.pick(['#2e2e2e', '#5d4037', '#2b3a55']) : null, scale: 1 }; }
      const pp = Chars.make(Object.assign({}, opts, { scale: 1 })); pp.root.scale.setScalar(1); pp.mesh.name = 'body';
      return { b64: await exportGLB(pp.root), kid: !!opts.kid, female: !!opts.female, old: !!opts.old };
    }, [name, o]);
    save('models/people/' + name + '.glb', r.b64); cmeta.push({ name, kid: r.kid, female: r.female, old: r.old });
  }
  // 5) world data
  const data = await worldData(p);
  fs.mkdirSync(OUT + '/data', { recursive: true });
  fs.writeFileSync(OUT + '/data/world.json', data); console.log('wrote world.json', (data.length / 1e6).toFixed(2) + 'MB');
  fs.writeFileSync(OUT + '/data/models.json', JSON.stringify({ vehicles: vnames, people: cmeta }));
  // 6) minimap base image
  const mm = await p.evaluate(() => Minimap.base.toDataURL('image/png').split(',')[1]); save('textures/minimap.png', mm);
  console.log('ERRORS:', p.errs.filter(e => !e.includes('ERR_FAILED')).slice(0, 5).join('\n') || 'none');
  await b.close();
})();
