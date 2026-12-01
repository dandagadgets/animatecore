// ALI - the Lahore-inspired city: layout, buildings, landmarks, roads, colliders, sky and day/night.
'use strict';

const World = {
  X_ROADS: [-250, -140, 40, 170, 270],
  Z_ROADS: [-215, -80, 100, 168, 202],
  ROAD_W: 12,
  BOUNDS: { minX: -290, maxX: 310, minZ: -232, maxZ: 295 },
  colliders: [], grid: new Map(), CELL: 16,
  nodes: [], edges: [], walkSegs: [], roadSegs: [], places: {}, kiteSpots: [], lampHeads: [], mapShapes: [],
  scene: null, mats: {},
};

const PAL = {
  walls: ['#e8c9a0', '#f1dcc0', '#d9a88a', '#f4e6d0', '#c9d8c5', '#b9d4e0', '#f0c8c8', '#e9d38f', '#d8b48a', '#efe2c6', '#cfe0d0', '#e7b98e', '#f5f0e6', '#d6c3e0'],
  haveli: ['#3fa7a0', '#e09a3a', '#d65f7a', '#5b8fd1', '#e8c24a', '#8fbf5a', '#c8553d', '#f2e3c6', '#a46bb8', '#4fb3c8'],
  brick: '#a5532f', sandstone: '#b65a3c', marble: '#f3efe6', road: '#4b4a4a', walk: '#a9a39a', grass: '#6f9e4a', dirt: '#c8b088', water: '#3f8fa6'
};

// ---------- colliders (axis aligned boxes + circles in XZ) ----------
World.addBox = function (minX, maxX, minZ, maxZ, tag) {
  const c = { t: 'b', minX, maxX, minZ, maxZ, tag };
  this.colliders.push(c); this._index(c, minX, maxX, minZ, maxZ); return c;
};
World.addBoxC = function (x, z, w, d, tag) { return this.addBox(x - w / 2, x + w / 2, z - d / 2, z + d / 2, tag); };
World.addCircle = function (x, z, r, tag) {
  const c = { t: 'c', x, z, r, tag }; this.colliders.push(c); this._index(c, x - r, x + r, z - r, z + r); return c;
};
World._index = function (c, minX, maxX, minZ, maxZ) {
  const C = this.CELL;
  for (let i = Math.floor(minX / C); i <= Math.floor(maxX / C); i++)
    for (let j = Math.floor(minZ / C); j <= Math.floor(maxZ / C); j++) {
      const k = i * 10007 + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
    }
};
// Push a circle (x,z,r) out of everything. Returns {x,z,hit,nx,nz}.
World.collide = function (x, z, r) {
  let hit = false, nx = 0, nz = 0;
  const C = this.CELL, seen = new Set();
  for (let pass = 0; pass < 2; pass++) {
    for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++)
      for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) {
        const a = this.grid.get(i * 10007 + j); if (!a) continue;
        for (const c of a) {
          if (pass === 0 && seen.has(c)) continue; seen.add(c);
          if (c.t === 'b') {
            const px = U.clamp(x, c.minX, c.maxX), pz = U.clamp(z, c.minZ, c.maxZ);
            let dx = x - px, dz = z - pz, d2 = dx * dx + dz * dz;
            if (d2 < r * r) {
              if (d2 < 1e-6) { // centre inside box: push out the shortest way
                const l = x - c.minX, rr = c.maxX - x, t = z - c.minZ, b = c.maxZ - z, m = Math.min(l, rr, t, b);
                if (m === l) { x = c.minX - r; dx = -1; dz = 0; } else if (m === rr) { x = c.maxX + r; dx = 1; dz = 0; }
                else if (m === t) { z = c.minZ - r; dx = 0; dz = -1; } else { z = c.maxZ + r; dx = 0; dz = 1; }
              } else { const d = Math.sqrt(d2); dx /= d; dz /= d; x = px + dx * r; z = pz + dz * r; }
              hit = true; nx += dx; nz += dz;
            }
          } else {
            let dx = x - c.x, dz = z - c.z; const d = Math.sqrt(dx * dx + dz * dz), m = r + c.r;
            if (d < m) { if (d < 1e-6) { dx = 1; dz = 0; } else { dx /= d; dz /= d; } x = c.x + dx * m; z = c.z + dz * m; hit = true; nx += dx; nz += dz; }
          }
        }
      }
  }
  const B = this.BOUNDS;
  if (x < B.minX) { x = B.minX; hit = true; nx += 1; } if (x > B.maxX) { x = B.maxX; hit = true; nx -= 1; }
  if (z < B.minZ) { z = B.minZ; hit = true; nz += 1; } if (z > B.maxZ) { z = B.maxZ; hit = true; nz -= 1; }
  const l = Math.hypot(nx, nz) || 1;
  return { x, z, hit, nx: nx / l, nz: nz / l };
};
World.blocked = function (x, z, r) { const c = this.collide(x, z, r); return c.hit; };
// nearest unblocked point (spiral search)
World.freeSpot = function (x, z, r) {
  if (!this.blocked(x, z, r)) return [x, z];
  for (let d = 1; d < 30; d += 1) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a / 16 * Math.PI * 2) * d, pz = z + Math.sin(a / 16 * Math.PI * 2) * d; if (!this.blocked(px, pz, r)) return [px, pz]; }
  return [x, z];
};

// ---------- build ----------
World.build = function (scene, quality) {
  this.scene = scene; this.quality = quality;
  Gfx.initMaterials();
  const G = Gfx.mats;
  this.mats.city = G.facade; this.mats.plain = G.plain; this.mats.glow = G.glow; this.mats.water = G.water;
  this.mats.sign = Gfx.M({ map: Tex.signAtlas(), vertexColors: false, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0, roughness: 0.45 });
  this.mats.sign.emissiveMap = this.mats.sign.map;
  const TILES = { plain: 2, brick: 2, sandstone: 3, marble: 2, wood: 1.5, asphalt: 8, tiles: 2, grass: 6, dirt: 10 };
  const DET = {}, FLAT = {};
  for (const c of ['#a5532f', '#8f4426', '#6e3019', '#b5603e', '#b8643c', '#8d3b2b']) DET[c] = 'brick';
  for (const c of ['#b65a3c', '#7e3524', '#5a2318', '#c96e4f', '#b9644a', '#a9543a', '#c4714f']) DET[c] = FLAT[c] = 'sandstone';
  for (const c of ['#f3efe6', '#e9e2cf', '#f2efe8', '#e8e1d2', '#e6dfcf', '#cfc6b2', '#d8cfc0', '#d8d2c4']) DET[c] = FLAT[c] = 'marble';
  for (const c of ['#6b4325', '#4e2f19', '#7a4f2a', '#8a5a2b', '#7a5233', '#5d4037']) DET[c] = 'wood';
  FLAT[PAL.road] = 'asphalt';
  for (const c of [PAL.walk, '#b8a283', '#b7a78c', '#b9ab93', '#d9cfb8', '#d8c6a3', '#9c968c']) FLAT[c] = 'tiles';
  for (const c of [PAL.grass, '#86a84a', '#a3b85a', '#7c9b43', '#c8b65a']) FLAT[c] = 'grass';
  for (const c of [PAL.dirt, '#cbb48d', '#c9b98a', '#a99d8a', '#b8a98d']) FLAT[c] = 'dirt';

  this.city = new GeoBuilder();   // facade textured
  this.det = Gfx.router(DET, 'plain', TILES);    // details (cast shadow)
  this.flat = Gfx.router(FLAT, 'plain', TILES);  // ground layers (receive only)
  this.curbs = new GeoBuilder(2);
  this.signs = new GeoBuilder();
  this.glow = new GeoBuilder();   // lamp heads / string lights (tinted at night)
  this.glint = new GeoBuilder();  // gold finials
  this.trees = [];
  this.wires = [];

  this.buildGround();
  this.buildRoads();
  this.buildRiverCanal();
  this.buildMosque(-195, -148);
  this.buildFort();
  this.buildMinarPark(105, -148);
  this.buildWalledCity();
  this.buildBazaar();
  this.buildMohalla();
  this.buildDhaba(-40, 113);
  // generic city blocks
  const gen = (x0, x1, z0, z1, style) => this.fillBlock(x0, x1, z0, z1, style);
  this.excl.push([-138, -116, 104, 121], [-54, -26, 104, 127]);
  gen(-244, -146, -74, 94, 'city');
  gen(176, 264, -209, -86, 'city');
  gen(176, 264, -74, 94, 'tall');
  gen(46, 164, 106, 162, 'city');
  gen(176, 264, 106, 162, 'city');
  gen(-134, 34, 106, 162, 'cityC');
  gen(-244, 264, 208, 295, 'villa');
  gen(-290, -256, -209, 295, 'fields');
  gen(276, 310, -209, 295, 'fields');

  this.buildLampsAndWires();

  const m1 = this.city.mesh(this.mats.city, quality.shadows); scene.add(m1);
  this.det.meshes(G, scene, quality.shadows, quality.shadows);
  this.flat.meshes(G, scene, false, quality.shadows);
  const mc = this.curbs.mesh(G.curb, false); mc.receiveShadow = quality.shadows; scene.add(mc);
  const m4 = this.signs.mesh(this.mats.sign, false); scene.add(m4);
  const m5 = this.glow.mesh(this.mats.glow, false); scene.add(m5); this.glowMesh = m5;
  scene.add(this.glint.mesh(G.chrome, quality.shadows));
  this.buildTrees(scene);
  this.buildWires(scene);
  this.buildSkyKites(scene);
  this.buildLightPools(scene);
  this.buildBirds(scene);
  this.buildRoadGraph();
};

World.buildGround = function () {
  const f = this.flat;
  f.box(10, -0.5, 30, 1600, 0.5, 1600, PAL.dirt);
};

World.buildRoads = function () {
  const f = this.flat, W = this.ROAD_W, XR = this.X_ROADS, ZR = this.Z_ROADS;
  const zMin = ZR[0], zMax = ZR[ZR.length - 1], xMin = XR[0], xMax = XR[XR.length - 1];
  for (const x of XR) {
    f.box(x, 0, (zMin + zMax) / 2, W, 0.04, zMax - zMin + W, PAL.road);
    // sidewalks stop at every junction so they never cross the road (corners are filled by the cross street's)
    const zs = [zMin - W / 2 - 3, ...ZR.flatMap(z => [z - W / 2, z + W / 2]), zMax + W / 2 + 3];
    for (let k = 0; k < zs.length; k += 2) for (const sd of [-1, 1]) f.box(x + sd * (W / 2 + 1.5), 0, (zs[k] + zs[k + 1]) / 2, 3, 0.12, zs[k + 1] - zs[k], PAL.walk);
    for (let z = zMin; z < zMax; z += 8) f.box(x, 0.04, z + 4, 0.25, 0.01, 3.5, '#e8e4d8');
    this.mapShapes.push({ t: 'road', x0: x - W / 2, x1: x + W / 2, z0: zMin - W / 2, z1: zMax + W / 2 });
  }
  for (const z of ZR) {
    f.box((xMin + xMax) / 2, 0.005, z, xMax - xMin + W, 0.04, W, PAL.road);
    const xs = [xMin - W / 2 - 3, ...XR.flatMap(x => [x - W / 2, x + W / 2]), xMax + W / 2 + 3];
    for (let k = 0; k < xs.length; k += 2) for (const sd of [-1, 1]) f.box((xs[k] + xs[k + 1]) / 2, 0.003, z + sd * (W / 2 + 1.5), xs[k + 1] - xs[k], 0.12, 3, PAL.walk);
    for (let x = xMin; x < xMax; x += 8) f.box(x + 4, 0.045, z, 3.5, 0.01, 0.25, '#e8e4d8');
    this.mapShapes.push({ t: 'road', x0: xMin - W / 2, x1: xMax + W / 2, z0: z - W / 2, z1: z + W / 2 });
  }
  // painted kerbs (black & yellow) along every road edge between junctions
  for (const z of ZR) for (let i = 0; i < XR.length - 1; i++) { const a = XR[i] + W / 2, b = XR[i + 1] - W / 2; for (const sd of [-1, 1]) this.curbs.box((a + b) / 2, 0, z + sd * (W / 2 + 0.12), b - a, 0.2, 0.24, '#fff'); }
  for (const x of XR) for (let j = 0; j < ZR.length - 1; j++) { const a = ZR[j] + W / 2, b = ZR[j + 1] - W / 2; if (a < 185 && b > 185) continue; for (const sd of [-1, 1]) this.curbs.box(x + sd * (W / 2 + 0.12), 0, (a + b) / 2, 0.24, 0.2, b - a, '#fff'); }
  // intersections: clean asphalt + zebra crossings
  for (const x of XR) for (const z of ZR) {
    f.box(x, 0.02, z, W + 0.2, 0.04, W + 0.2, PAL.road);
    for (let i = -2; i <= 2; i++) { f.box(x + i * 2, 0.05, z - W / 2 - 1.2, 1.1, 0.01, 2, '#f2f0e8'); f.box(x - W / 2 - 1.2, 0.05, z + i * 2, 2, 0.01, 1.1, '#f2f0e8'); }
  }
  // sidewalk walking segments (both sides of each road edge, trimmed at junctions)
  for (const x of XR) for (let j = 0; j < ZR.length - 1; j++) {
    const z0 = ZR[j] + 10, z1 = ZR[j + 1] - 10;
    if (z0 < 168 && z1 > 168 && false) continue;
    for (const s of [-1, 1]) { const g = [x + s * 7.5, z0, x + s * 7.5, z1]; this.walkSegs.push(g); this.roadSegs.push(g); }
  }
  for (const z of ZR) for (let i = 0; i < XR.length - 1; i++) {
    const x0 = XR[i] + 10, x1 = XR[i + 1] - 10;
    for (const s of [-1, 1]) { const g = [x0, z + s * 7.5, x1, z + s * 7.5]; this.walkSegs.push(g); this.roadSegs.push(g); }
  }
};

World.buildRiverCanal = function () {
  const f = this.flat, d = this.det;
  // Ravi river (north edge)
  f.box(10, 0, -228, 1600, 0.1, 18, '#c9b98a');
  const river = new THREE.Mesh(new THREE.PlaneGeometry(1600, 400), this.mats.water); river.rotation.x = -Math.PI / 2; river.position.set(10, 0.07, -437); river.receiveShadow = true; this.scene.add(river); this.waters = [river];
  this.mapShapes.push({ t: 'water', x0: -400, x1: 400, z0: -400, z1: -236 });
  for (let x = -280; x < 300; x += 14) this.trees.push([x + U.rand(-4, 4), -228 + U.rand(-3, 3), U.rand(0.9, 1.4)]);
  // Lahore canal between z=180..190, grassy banks
  f.box(10, 0.01, 177, 600, 0.1, 6, PAL.grass); f.box(10, 0.01, 193, 600, 0.1, 6, PAL.grass);
  const cw = new THREE.Mesh(new THREE.PlaneGeometry(600, 10), this.mats.water); cw.rotation.x = -Math.PI / 2; cw.position.set(10, 0.08, 185); this.scene.add(cw); this.waters.push(cw);

  this.mapShapes.push({ t: 'water', x0: -290, x1: 310, z0: 180, z1: 190 });
  // canal water colliders between bridges
  const XR = this.X_ROADS; let prev = -300;
  for (const x of XR.concat([330])) { const a = prev, b = x - 7; if (b > a) { this.addBox(a, b, 180.3, 189.7, 'water'); f.box((a + b) / 2, 0, 179.6, b - a, 0.3, 0.8, '#bdb3a3'); f.box((a + b) / 2, 0, 190.4, b - a, 0.3, 0.8, '#bdb3a3'); } prev = x + 7; }
  for (const x of XR) { f.box(x, 0, 185, 14, 0.12, 11.6, '#6a655e'); f.box(x, 0.005, 185, 12, 0.12, 11.6, PAL.road); }
  // bridges: railings
  for (const x of XR) {
    d.box(x - 6.6, 0, 185, 0.4, 1.1, 12, '#d8d2c4'); d.box(x + 6.6, 0, 185, 0.4, 1.1, 12, '#d8d2c4');
    this.addBox(x - 7, x - 6.2, 179, 191, 'rail'); this.addBox(x + 6.2, x + 7, 179, 191, 'rail');
  }
  for (let x = -285; x < 305; x += 11) { if (XR.some(r => Math.abs(r - x) < 12)) continue; this.trees.push([x, 177 + U.rand(-1, 1), U.rand(1, 1.5)]); this.trees.push([x + 5, 193 + U.rand(-1, 1), U.rand(1, 1.5)]); }
  this.places.canal = { x: 40, z: 176, name: 'Canal Road' };
  this.kiteSpots.push([-60, 193.5], [230, 176.5]);
};

// --------- landmark: Badshahi-style mosque (prayer hall faces west, gate on the east) ---------
World.buildMosque = function (cx, cz) {
  const d = this.det, f = this.flat, R = PAL.sandstone, M = PAL.marble;
  const x0 = cx - 42, x1 = cx + 42, z0 = cz - 48, z1 = cz + 48, H = 9;
  f.box(cx, 0, cz, 86, 0.9, 98, '#a9543a');
  f.box(cx + 6, 0.9, cz, 66, 0.05, 88, '#c4714f');
  for (let i = -4; i <= 4; i++) f.box(cx + 6, 0.96, cz + i * 10, 66, 0.02, 0.4, M);
  // walls with gate gap on east
  const wall = (ax, az, bx, bz) => { const w = Math.abs(bx - ax) || 3, dd = Math.abs(bz - az) || 3; d.box((ax + bx) / 2, 0, (az + bz) / 2, w, H, dd, R); this.addBoxC((ax + bx) / 2, (az + bz) / 2, w, dd, 'mosque'); d.box((ax + bx) / 2, H, (az + bz) / 2, w + 0.3, 0.6, dd + 0.3, M); };
  wall(x0, z0, x1, z0); wall(x0, z1, x1, z1); wall(x0, z0, x0, z1);
  wall(x1, z0, x1, cz - 7); wall(x1, cz + 7, x1, z1);
  // niches along walls
  for (let z = z0 + 6; z < z1 - 4; z += 6) { if (Math.abs(z - cz) < 9) continue; d.box(x1 + 1.55, 1.5, z, 0.1, 5, 3, '#7e3524'); }
  for (let x = x0 + 6; x < x1 - 4; x += 6) { d.box(x, 1.5, z0 - 1.55, 3, 5, 0.1, '#7e3524'); d.box(x, 1.5, z1 + 1.55, 3, 5, 0.1, '#7e3524'); }
  // gateway
  d.box(x1, 0, cz - 6.5, 8, 20, 4, R); d.box(x1, 0, cz + 6.5, 8, 20, 4, R); d.box(x1, 13, cz, 8, 7, 9, R);
  d.box(x1 + 4.05, 13.2, cz, 0.1, 5.5, 7, M); d.box(x1 + 4.06, 14, cz, 0.1, 3.5, 5, '#7e3524');
  d.geo(Gfx.onionDome(3.2, 5.6, 20), M, U.mat(x1, 20, cz), [20, 5.6]); this.glint.geo(Gfx.finial(2.2), '#e2b84a', U.mat(x1, 25.4, cz));
  d.geo(Gfx.arch(5, 8.5, 0.12), '#5a2318', U.mat(x1 + 4.06, 0.9, cz, Math.PI / 2)); d.geo(Gfx.archFrame(5, 8.5, 0.5, 0.2), M, U.mat(x1 + 4.04, 0.9, cz, Math.PI / 2));
  this.addBoxC(x1, cz - 6.5, 8, 4, 'mosque'); this.addBoxC(x1, cz + 6.5, 8, 4, 'mosque');
  for (let i = 0; i < 5; i++) f.box(x1 + 4.5 + i * 1.0, 0, cz, 1.0, 0.9 - i * 0.18, 16, '#b9644a');
  // prayer hall on the west
  const hx = x0 + 16;
  d.box(hx, 0.9, cz, 28, 17, 66, R); this.addBoxC(hx, cz, 28, 66, 'mosque');
  // great iwan: tall pointed arch with a marble frame, smaller arches either side
  d.box(hx + 14.02, 0.9, cz, 0.2, 16.2, 15, R);
  d.geo(Gfx.archFrame(10, 14, 0.9, 0.35), M, U.mat(hx + 14.05, 1.2, cz, Math.PI / 2));
  d.geo(Gfx.arch(10, 14, 0.12), '#5a2318', U.mat(hx + 14.08, 1.2, cz, Math.PI / 2));
  for (const s of [-1, 1]) for (let k = 1; k <= 4; k++) {
    const z = cz + s * (8 + k * 6);
    d.geo(Gfx.archFrame(3.4, 7.2, 0.45, 0.25), M, U.mat(hx + 14.05, 1.6, z, Math.PI / 2));
    d.geo(Gfx.arch(3.4, 7.2, 0.1), '#5a2318', U.mat(hx + 14.08, 1.6, z, Math.PI / 2));
    d.geo(Gfx.archFrame(2.4, 3.2, 0.3, 0.2), M, U.mat(hx + 14.05, 10.4, z, Math.PI / 2));
  }
  d.box(hx, 17.9, cz, 28.4, 0.6, 66.4, M);
  const dome = (z, r) => { d.cyl(hx, 18.5, z, r * 0.86, r * 0.9, 2.4, M, 24); d.geo(Gfx.onionDome(r, r * 1.85, 28), M, U.mat(hx, 20.9, z), [Math.PI * 2 * r, r * 1.85]); this.glint.geo(Gfx.finial(r * 0.75), '#e2b84a', U.mat(hx, 20.7 + r * 1.8, z)); };
  dome(cz, 9); dome(cz - 21, 6.5); dome(cz + 21, 6.5);
  // pool
  f.box(cx + 10, 0.92, cz, 14, 0.2, 14, M); f.box(cx + 10, 0.95, cz, 12, 0.2, 12, '#4fa3b8'); this.addBoxC(cx + 10, cz, 14, 14, 'pool');
  // 4 minarets
  for (const [mx, mz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) this.minaret(mx, mz, 46, R, M);
  this.places.mosque = { x: x1 + 10, z: cz, name: 'Badshahi Masjid' };
  this.mapShapes.push({ t: 'mosque', x0, x1, z0, z1 });
  this.kiteSpots.push([cx + 24, cz + 30]);
  this.pigeonSpots = [[cx + 15, cz - 18], [cx + 20, cz + 18]];
  this.signAt('BADSHAHI MASJID', x1 + 4.2, 9.5, cz, Math.PI / 2, 7, 2.6);
};
World.minaret = function (x, z, h, R, M) {
  const d = this.det;
  d.cyl(x, 0, z, 2.8, 3.4, 6, R, 8); this.addCircle(x, z, 3.4, 'minaret');
  d.cyl(x, 6, z, 2.2, 2.8, h - 10, R, 8);
  for (let k = 1; k <= 3; k++) { const y = 6 + (h - 10) * k / 3.3; d.cyl(x, y, z, 3.3, 2.6, 1, M, 8); d.cyl(x, y - 0.6, z, 2.5, 2.5, 0.6, M, 8); }
  const top = h - 4;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; d.cyl(x + Math.cos(a) * 2, top, z + Math.sin(a) * 2, 0.22, 0.22, 3, M, 6); }
  d.cyl(x, top + 3, z, 2.6, 2.6, 0.5, M, 8); d.geo(Gfx.onionDome(2.3, 4.2, 16), M, U.mat(x, top + 3.5, z), [14, 4.2]); this.glint.geo(Gfx.finial(1.4), '#e2b84a', U.mat(x, top + 7.6, z));
};

// --------- landmark: Shahi Qila (fort) ---------
World.buildFort = function () {
  const d = this.det, f = this.flat, B = PAL.brick;
  const x0 = -118, x1 = 18, z0 = -198, z1 = -98, H = 13, cz = (z0 + z1) / 2;
  f.box((x0 + x1) / 2, 0.02, cz, x1 - x0, 0.06, z1 - z0, '#cbb48d');
  const seg = (ax, az, bx, bz) => {
    const w = Math.max(Math.abs(bx - ax), 4), dd = Math.max(Math.abs(bz - az), 4), mx = (ax + bx) / 2, mz = (az + bz) / 2;
    d.box(mx, 0, mz, w, H, dd, B); this.addBoxC(mx, mz, w, dd, 'fort');
    const along = w > dd, L = along ? w : dd;
    for (let t = -L / 2 + 1; t < L / 2; t += 2.4) d.box(along ? mx + t : mx, H, along ? mz : mz + t, along ? 1.2 : 4.4, 1.2, along ? 4.4 : 1.2, '#8f4426');
    for (let t = -L / 2 + 4; t < L / 2 - 2; t += 7) d.box(along ? mx + t : mx + (ax < -100 ? -2.05 : 2.05), 3, along ? mz + (az < -150 ? -2.05 : 2.05) : mz + t, along ? 2 : 0.1, 4, along ? 0.1 : 2, '#6e3019');
  };
  seg(x0, z0, x1, z0); seg(x0, z1, x1, z1); seg(x1, z0, x1, z1);
  seg(x0, z0, x0, cz - 6); seg(x0, cz + 6, x0, z1);
  const bastion = (x, z, r, h) => { d.cyl(x, 0, z, r, r * 1.08, h, B, 14); d.cyl(x, h, z, r + 0.4, r + 0.4, 1.2, '#8f4426', 14); this.addCircle(x, z, r * 1.05, 'fort'); };
  for (const [bx, bz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1], [x1, cz]]) bastion(bx, bz, 5, H + 1);
  // Alamgiri gate: two big round bastions + arch top
  bastion(x0, cz - 9, 6.5, H + 4); bastion(x0, cz + 9, 6.5, H + 4);
  d.box(x0, 9, cz, 6, 8, 12, B); d.box(x0 - 3.05, 9.5, cz, 0.1, 5, 6, '#6e3019');
  for (const s of [-1, 1]) { d.cyl(x0, H + 5.2, cz + s * 9, 3, 3, 0.6, PAL.marble, 10); d.geo(Gfx.onionDome(2.6, 4, 16), PAL.marble, U.mat(x0, H + 5.8, cz + s * 9), [16, 4]); }
  d.geo(Gfx.arch(5, 8, 0.12), '#5a2318', U.mat(x0 - 3.06, 0.2, cz, -Math.PI / 2)); d.geo(Gfx.archFrame(5, 8, 0.6, 0.2), PAL.marble, U.mat(x0 - 3.04, 0.2, cz, -Math.PI / 2));
  // inside: Diwan-e-Aam pavilion with columns, gardens, fountains
  const px = -40, pz = -165;
  d.box(px, 0, pz, 40, 1, 16, '#d8cfc0'); d.box(px, 7, pz, 40, 1.2, 16, '#c96e4f');
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) d.cyl(px - 18 + i * 4.5, 1, pz - 6 + j * 6, 0.45, 0.5, 6, PAL.marble, 8);
  this.addBoxC(px, pz, 40, 16, 'pav');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) f.box(-90 + i * 26, 0.05, -130 + j * 18, 20, 0.1, 12, PAL.grass);
  for (let i = 0; i < 4; i++) { f.box(-80 + i * 26, 0.12, -121, 6, 0.3, 4, PAL.marble); f.box(-80 + i * 26, 0.2, -121, 5, 0.3, 3, '#4fa3b8'); }
  for (let i = 0; i < 12; i++) this.trees.push([-104 + i * 10, -110 + U.rand(-2, 2), 0.9]);
  // Sheesh Mahal style white pavilion
  d.box(-5, 0, -180, 22, 9, 12, PAL.marble); d.geo(Gfx.onionDome(3.5, 5, 20), '#e9e2cf', U.mat(-5, 9, -180), [22, 5]); this.addBoxC(-5, -180, 22, 12, 'pav');
  for (let i = 0; i < 5; i++) d.box(-13 + i * 4, 1, -173.9, 2.2, 5, 0.1, '#87a9b8');
  this.places.fort = { x: x0 - 9, z: cz, name: 'Shahi Qila' };
  this.mapShapes.push({ t: 'fort', x0, x1, z0, z1 });
  this.kiteSpots.push([-60, -140], [0, -120]);
  this.signAt('SHAHI QILA', x0 - 3.2, 14.5, cz, -Math.PI / 2, 7, 2.6);
};

// --------- landmark: Minar-e-Pakistan in a big park ---------
World.buildMinarPark = function (cx, cz) {
  const d = this.det, f = this.flat, W = '#f2efe8';
  f.box(cx, 0.02, cz, 116, 0.08, 121, PAL.grass);
  this.mapShapes.push({ t: 'park', x0: cx - 58, x1: cx + 58, z0: cz - 60, z1: cz + 60 });
  f.box(cx, 0.1, cz, 6, 0.05, 121, '#d9cfb8'); f.box(cx, 0.1, cz, 116, 0.05, 6, '#d9cfb8');
  f.geo(new THREE.RingGeometry(26, 31, 40), '#d9cfb8', U.mat(cx, 0.11, cz, 0, -Math.PI / 2));
  // star base in tiers
  for (let t = 0; t < 4; t++) {
    const s = 30 - t * 6, h = 1.2;
    d.box(cx, t * h, cz, s, h, s, t % 2 ? '#e8e1d2' : W); d.box(cx, t * h, cz, s, h, s, t % 2 ? '#e8e1d2' : W, Math.PI / 4);
  }
  this.addCircle(cx, cz, 16, 'minar');
  // petals
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    d.geo(new THREE.BoxGeometry(5, 9, 1.2), W, U.mat(cx + Math.cos(a) * 5.2, 9.2, cz + Math.sin(a) * 5.2, -a + Math.PI / 2, -0.35));
  }
  d.cyl(cx, 4.8, cz, 4.4, 7, 8, W, 16);
  d.cyl(cx, 12.8, cz, 3.0, 4.4, 40, W, 16);
  for (const y of [22, 34, 46]) d.cyl(cx, y, cz, 4.2, 3.6, 1.1, '#e6dfcf', 16);
  d.cyl(cx, 52.8, cz, 3.6, 3.0, 6, W, 16); d.cyl(cx, 58.8, cz, 3.9, 3.9, 0.8, '#e6dfcf', 16);
  d.geo(Gfx.onionDome(3.4, 4.4, 20), W, U.mat(cx, 59.6, cz), [21, 4.4]); this.glint.geo(Gfx.finial(4), '#d8d2c4', U.mat(cx, 63.9, cz));
  // ponds, benches, trees
  for (const s of [-1, 1]) {
    f.geo(new THREE.CircleGeometry(9, 28), '#4fa3b8', U.mat(cx + s * 36, 0.14, cz + 30, 0, -Math.PI / 2));
    f.geo(new THREE.RingGeometry(9, 10, 28), W, U.mat(cx + s * 36, 0.15, cz + 30, 0, -Math.PI / 2));
    this.addCircle(cx + s * 36, cz + 30, 9.5, 'pond');
  }
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2, r = U.rand(38, 52), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r * 1.05;
    if (Math.abs(x - cx) < 5 || Math.abs(z - cz) < 5) continue;
    if (Math.hypot(x - (cx - 36), z - (cz + 30)) < 12 || Math.hypot(x - (cx + 36), z - (cz + 30)) < 12) continue;
    this.trees.push([x, z, U.rand(1, 1.6)]);
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; d.box(cx + Math.cos(a) * 33.5, 0, cz + Math.sin(a) * 33.5, 3, 0.5, 0.9, '#7a5233', -a); }
  this.walkSegs.push([cx - 56, cz - 3.5, cx - 18, cz - 3.5], [cx + 18, cz + 3.5, cx + 56, cz + 3.5], [cx + 3.5, cz - 58, cx + 3.5, cz - 18], [cx - 3.5, cz + 18, cx - 3.5, cz + 58]);
  this.places.minar = { x: cx, z: cz + 22, name: 'Minar-e-Pakistan' };
  this.minarTop = { x: cx, y: 64, z: cz };
  this.kiteSpots.push([cx - 45, cz - 45], [cx + 48, cz - 20]);
  this.signAt('MINAR-E-PAKISTAN', cx, 2.6, cz + 57, 0, 8, 2.4, true);
  d.box(cx - 4.2, 0, cz + 57, 0.3, 3.8, 0.3, '#5f574d'); d.box(cx + 4.2, 0, cz + 57, 0.3, 3.8, 0.3, '#5f574d');
};

// --------- walled city (Androon Shehar) ---------
World.buildWalledCity = function () {
  const d = this.det, f = this.flat, B = PAL.brick;
  const x0 = -128, x1 = 28, z0 = -68, z1 = 88, H = 9, T = 4;
  const gates = { e: [x1, 10, 'DELHI GATE'], w: [x0, 10, 'BHATI GATE'], s: [-50, z1, 'LOHARI GATE'], n: [-50, z0, 'KASHMIRI GATE'] };
  f.box((x0 + x1) / 2, 0.02, (z0 + z1) / 2, x1 - x0, 0.05, z1 - z0, '#b8a283');
  this.mapShapes.push({ t: 'old', x0, x1, z0, z1 });
  const wallSeg = (ax, az, bx, bz) => {
    const w = Math.max(Math.abs(bx - ax), T), dd = Math.max(Math.abs(bz - az), T), mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (w < 0.5 || dd < 0.5) return;
    d.box(mx, 0, mz, w, H, dd, B); this.addBoxC(mx, mz, w, dd, 'wall');
    const along = w > dd, L = along ? w : dd;
    for (let t = -L / 2 + 1; t < L / 2; t += 2.2) d.box(along ? mx + t : mx, H, along ? mz : mz + t, along ? 1 : T, 1, along ? T : 1, '#8f4426');
  };
  const G = 5; // half gate gap
  wallSeg(x0, z0, -50 - G, z0); wallSeg(-50 + G, z0, x1, z0);
  wallSeg(x0, z1, -50 - G, z1); wallSeg(-50 + G, z1, x1, z1);
  wallSeg(x0, z0, x0, 10 - G); wallSeg(x0, 10 + G, x0, z1);
  wallSeg(x1, z0, x1, 10 - G); wallSeg(x1, 10 + G, x1, z1);
  for (const [bx, bz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { d.cyl(bx, 0, bz, 3.2, 3.5, H + 1.5, B, 12); this.addCircle(bx, bz, 3.5, 'wall'); }
  for (const k in gates) {
    const [gx, gz, name] = gates[k], ew = k === 'e' || k === 'w', o = ew ? (k === 'e' ? 1 : -1) : (k === 's' ? 1 : -1);
    // gate house: pylons + lintel, passable middle
    for (const s of [-1, 1]) {
      const px = ew ? gx : gx + s * (G + 2), pz = ew ? gz + s * (G + 2) : gz;
      d.box(px, 0, pz, ew ? 7 : 4, 15, ew ? 4 : 7, '#b5603e'); this.addBoxC(px, pz, ew ? 7 : 4, ew ? 4 : 7, 'gate');
      d.cyl(px, 15, pz, 1.8, 1.8, 0.5, PAL.marble, 8); d.geo(Gfx.onionDome(1.6, 2.8, 14), PAL.marble, U.mat(px, 15.5, pz), [10, 2.8]);
    }
    d.box(gx, 10, gz, ew ? 7 : 2 * G + 8, 5, ew ? 2 * G + 8 : 7, '#b5603e');
    { const sp = new THREE.Shape(); sp.moveTo(-G, 0); sp.lineTo(G, 0); sp.lineTo(G, 10); sp.lineTo(-G, 10); sp.lineTo(-G, 0); sp.holes.push(Gfx.archShape(2 * G - 0.4, 9.8));
      const g = new THREE.ExtrudeGeometry(sp, { depth: 7, bevelEnabled: false }); g.translate(0, 0, -3.5); d.geo(g, '#b5603e', U.mat(gx, 0, gz, ew ? Math.PI / 2 : 0)); }
    this.signAt(name, ew ? gx + o * 3.6 : gx, 12.5, ew ? gz : gz + o * 3.6, ew ? o * Math.PI / 2 : (o > 0 ? 0 : Math.PI), 6, 2.2);
    this.walkSegs.push(ew ? [gx - (o > 0 ? 14 : 4), gz + 2, gx + (o > 0 ? 4 : 14), gz + 2] : [gx + 2, gz - (o > 0 ? 14 : 4), gx + 2, gz + (o > 0 ? 4 : 14)]);
  }
  this.places.delhiGate = { x: x1 + 10, z: 10, name: 'Delhi Gate' };
  this.places.lohariGate = { x: -50, z: z1 + 4, name: 'Lohari Gate' };
  // inner lanes: a grid of narrow galis, dense havelis
  const lanesX = [-112, -88, -66, -50, -34, -12, 10], lanesZ = [-50, -26, -6, 10, 28, 50, 70];
  const chowk = { x0: -62, x1: -38, z0: -2, z1: 22 }; // central square
  const cells = [];
  const xs = [x0 + T / 2 + 1].concat(lanesX.flatMap(x => [x - 2.5, x + 2.5])).concat([x1 - T / 2 - 1]);
  const zs = [z0 + T / 2 + 1].concat(lanesZ.flatMap(z => [z - 2.5, z + 2.5])).concat([z1 - T / 2 - 1]);
  for (let i = 0; i < xs.length; i += 2) for (let j = 0; j < zs.length; j += 2) cells.push([xs[i], xs[i + 1], zs[j], zs[j + 1]]);
  for (const [cx0, cx1, cz0, cz1] of cells) {
    if (cx1 - cx0 < 3 || cz1 - cz0 < 3) continue;
    if (cx0 < chowk.x1 && cx1 > chowk.x0 && cz0 < chowk.z1 && cz1 > chowk.z0) continue;
    this.packHavelis(cx0, cx1, cz0, cz1);
  }
  for (const x of lanesX) this.walkSegs.push([x, z0 + 6, x, z1 - 6]);
  for (const z of lanesZ) this.walkSegs.push([x0 + 6, z, x1 - 6, z]);
  // chowk with a tiled mosque (Wazir Khan style)
  f.box(-50, 0.06, 10, 24, 0.05, 24, '#d8c6a3');
  const mx = -58, mz = 4, T1 = '#2f7fb8', T2 = '#e8c24a';
  d.box(mx, 0, mz - 3.5, 10, 8, 7, '#c9853f'); this.addBoxC(mx, mz - 3.5, 10, 7, 'mosque2');
  d.box(mx, 1, mz + 0.03, 4, 6, 0.1, T1); d.box(mx, 1.4, mz + 0.06, 2.8, 4.6, 0.1, '#3a2418');
  for (let i = 0; i < 5; i++) d.box(mx - 4 + i * 2, 7, mz + 0.04, 1.4, 0.7, 0.1, i % 2 ? T1 : T2);
  d.geo(Gfx.onionDome(3, 4.6, 20), T1, U.mat(mx, 8, mz - 3.5), [19, 4.6]); this.glint.geo(Gfx.finial(1.6), '#e2b84a', U.mat(mx, 12.5, mz - 3.5));
  for (const s of [-1, 1]) { d.cyl(mx + s * 5.4, 0, mz + 0.4, 0.7, 0.9, 13, '#c9853f', 8); for (let k = 0; k < 4; k++) d.cyl(mx + s * 5.4, 2 + k * 2.8, mz + 0.4, 0.92, 0.92, 0.5, k % 2 ? T1 : T2, 8); d.sphere(mx + s * 5.4, 13.3, mz + 0.4, 0.9, T1, 1.3); this.addCircle(mx + s * 5.4, mz + 0.4, 1, 'm'); }
  this.pigeonSpots.push([-50, 14]);
  this.places.chowk = { x: -50, z: 14, name: 'Androon Shehar' };
  this.kiteSpots.push([-88, 60], [10, -40], [-112, -26]);
};
World.packHavelis = function (x0, x1, z0, z1) {
  const d = this.det, c = this.city;
  let x = x0;
  while (x < x1 - 2) {
    let w = Math.min(U.rand(5, 9), x1 - x); if (x1 - (x + w) < 3) w = x1 - x;
    let z = z0;
    while (z < z1 - 2) {
      let dd = Math.min(U.rand(6, 11), z1 - z); if (z1 - (z + dd) < 3) dd = z1 - z;
      const h = U.rand(8, 16), col = U.pick(PAL.haveli), cx = x + w / 2, cz = z + dd / 2;
      c.facade(cx, 0, cz, w, h, dd, col, 0, U.R());
      this.addBoxC(cx, cz, w, dd, 'b');
      d.box(cx, h, cz, w + 0.2, 0.6, dd + 0.2, '#efe6d6');
      if (U.R() < 0.55) { // wooden jharoka balcony on a random side
        const side = U.randi(0, 3), jy = U.rand(4, h - 4);
        const jx = side === 0 ? x - 0.6 : side === 1 ? x + w + 0.6 : cx, jz = side === 2 ? z - 0.6 : side === 3 ? z + dd + 0.6 : cz;
        d.box(jx, jy, jz, side < 2 ? 1.2 : 3, 2.6, side < 2 ? 3 : 1.2, '#6b4325'); d.box(jx, jy + 2.6, jz, side < 2 ? 1.6 : 3.6, 0.4, side < 2 ? 3.6 : 1.6, '#4e2f19');
      }
      if (U.R() < 0.4) d.cyl(cx + U.rand(-w / 4, w / 4), h + 0.6, cz + U.rand(-dd / 4, dd / 4), 0.7, 0.7, 1.4, U.R() < 0.5 ? '#222' : '#dfe6ea', 10);
      this.roofTops = this.roofTops || []; this.roofTops.push([cx, h + 0.6, cz]);
      z += dd;
    }
    x += w;
  }
};

// --------- Anarkali bazaar (pedestrian lane at x=105) ---------
World.buildBazaar = function () {
  const d = this.det, c = this.city, f = this.flat, z0 = -74, z1 = 94, LX = 105;
  f.box(LX, 0.03, (z0 + z1) / 2, 14, 0.05, z1 - z0, '#b9ab93');
  this.mapShapes.push({ t: 'bazaar', x0: LX - 7, x1: LX + 7, z0, z1 });
  const shopNames = ['TANDOOR', 'SWEETS', 'KABAB HOUSE', 'LASSI', 'HALWA PURI', 'BIRYANI', 'JALEBI', 'PAAN SHOP', 'CLOTH HOUSE', 'JUICE CORNER', 'MOBILE SHOP', 'PHARMACY', 'GENERAL STORE', 'NAAN CHANAY', 'PAKORAY', 'GOL GAPPAY', 'BAKERY', 'HAIR SALON', 'DARZI'];
  let si = 0;
  for (const side of [-1, 1]) {
    let z = z0 + 4, madeT = false, madeD = false;
    while (z < z1 - 8) {
      const w = U.rand(8, 12), h = U.rand(9, 15), depth = 16, fx = LX + side * (7 + depth / 2), cz = z + w / 2;
      if (cz > 2 && cz < 18) { z += w; continue; } // cross lane
      c.facade(fx, 0, cz, depth, h, w - 0.4, U.pick(PAL.walls), 0, U.R());
      this.addBoxC(fx, cz, depth, w - 0.4, 'b');
      d.box(fx, h, cz, depth + 0.2, 0.6, w - 0.2, '#efe6d6');
      const front = LX + side * 7;
      let name = shopNames[(si++ % (shopNames.length - 2)) + 1];
      if (side === -1 && cz > 18 && !madeT) { name = 'TANDOOR'; madeT = true; } else if (side === 1 && cz > -40 && !madeD) { name = 'DARZI'; madeD = true; }
      // shutter, awning (striped), sign
      d.box(front - side * 0.05, 0, cz, 0.1, 3.4, w - 1.6, '#7d8a8f');
      const aw = ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00', '#2b59c3'][si % 5];
      for (let k = 0; k < 4; k++) d.geo(new THREE.BoxGeometry(2.6, 0.08, (w - 1.4) / 4), k % 2 ? '#f5efe0' : aw, U.mat(front + side * -1.2, 3.8, cz - (w - 1.4) * 3 / 8 + k * (w - 1.4) / 4, 0, 0, side * 0.35));
      this.signAt(name, front - side * 0.12, 4.9, cz, side < 0 ? Math.PI / 2 : -Math.PI / 2, Math.min(w - 2, 6), 1.8);
      // goods on display
      if (name !== 'TANDOOR') for (let k = 0; k < 3; k++) {
        const gx = front + side * -1.4, gz = cz - 2.5 + k * 2.5, kind = U.R();
        d.box(gx, 0.55, gz, 1.3, 0.1, 1.7, '#7a4f2a'); for (const [ox, oz] of [[-0.55, -0.75], [0.55, -0.75], [-0.55, 0.75], [0.55, 0.75]]) d.box(gx + ox, 0, gz + oz, 0.08, 0.55, 0.08, '#6b4325');
        if (kind < 0.55) { const fc = U.pick(['#ff9800', '#e53935', '#fdd835', '#8bc34a', '#d81b60']); for (let i = 0; i < 14; i++) d.sphere(gx + U.rand(-0.5, 0.5), 0.75 + U.R() * 0.18, gz + U.rand(-0.7, 0.7), 0.13, fc, 1, 7, 5); }
        else { for (let i = 0; i < 4; i++) { const sc = U.pick(['#c62828', '#f9a825', '#6d4c41', '#ef6c00', '#558b2f']), sx = gx + (i % 2 - 0.5) * 0.6, sz = gz + (i < 2 ? -0.4 : 0.4); d.cyl(sx, 0.65, sz, 0.24, 0.26, 0.4, '#d9c7a0', 10); d.cone(sx, 1.0, sz, 0.23, 0.16, sc, 10); } }
      }
      if (name === 'TANDOOR') this.places.tandoor = { x: front - side * 2.6, z: cz, name: 'Tandoor', face: side < 0 ? Math.PI / 2 : -Math.PI / 2, ox: front - side * 1.0, oz: cz + 2.4 };
      if (name === 'DARZI') this.places.darzi = { x: front - side * 2.6, z: cz, name: 'Darzi', face: side < 0 ? Math.PI / 2 : -Math.PI / 2 };
      z += w;
    }
  }
  // tandoor oven
  const T = this.places.tandoor;
  d.cyl(T.ox, 0, T.oz, 0.8, 0.95, 1.1, '#9c5b3a', 12); this.addCircle(T.ox, T.oz, 0.95, 'tandoor');
  this.glow.cyl(T.ox, 1.11, T.oz, 0.55, 0.55, 0.02, '#ff7a2a', 12);
  // fruit carts (thelas)
  for (let i = 0; i < 8; i++) {
    const z = z0 + 12 + i * 20 + U.rand(-3, 3), x = LX + (i % 2 ? 4 : -4);
    if (Math.abs(z - 10) < 9) continue;
    d.box(x, 0.7, z, 1.6, 0.25, 2.8, '#7a4f2a'); d.cyl(x - 0.8, 0, z, 0.45, 0.45, 0.12, '#333', 10, 0); d.cyl(x + 0.8, 0, z, 0.45, 0.45, 0.12, '#333', 10);
    const fc = U.pick(['#ff9800', '#e53935', '#fdd835', '#8bc34a']);
    for (let k = 0; k < 6; k++) d.sphere(x + U.rand(-0.5, 0.5), 1.08, z + U.rand(-1.1, 1.1), 0.22, fc, 1, 6, 4);
    this.addBoxC(x, z, 1.8, 3, 'cart');
  }
  // bunting across the lane
  for (let z = z0 + 8; z < z1; z += 9) for (let k = 0; k < 9; k++) {
    const x = LX - 6.5 + k * 1.6;
    this.det.geo(new THREE.ConeGeometry(0.4, 0.8, 3), ['#e6007e', '#ffcc00', '#00a19a', '#01411c', '#ff6a00'][k % 5], U.mat(x, 6.6 - Math.sin(k / 8 * Math.PI) * 0.6, z, 0, Math.PI));
    this.glow.sphere(x + 0.8, 6.9 - Math.sin((k + 0.5) / 8 * Math.PI) * 0.6, z + 0.3, 0.08, '#ffd27a', 1, 4, 3);
  }
  this.walkSegs.push([LX - 3, z0 + 4, LX - 3, z1 - 4], [LX + 3, z0 + 4, LX + 3, z1 - 4], [LX - 2, z0 + 4, LX - 2, z1 - 4], [LX + 2, z0 + 4, LX + 2, z1 - 4], [LX - 22, 10, LX + 22, 10]);
  this.places.anarkali = { x: LX, z: z1 - 4, name: 'Anarkali Bazaar' };
  const gz = z1 - 3.5;
  this.signAt('ANARKALI BAZAAR', LX, 7.6, gz, 0, 9, 2.6, true);
  d.box(LX - 7.5, 0, gz, 1, 8.5, 1, '#8d3b2b'); d.box(LX + 7.5, 0, gz, 1, 8.5, 1, '#8d3b2b'); d.box(LX, 8.5, gz, 16, 1, 1, '#8d3b2b');
  this.addBoxC(LX - 7.5, gz, 1, 1); this.addBoxC(LX + 7.5, gz, 1, 1);
  // fill the rest of the block behind the shops
  this.fillBlock(46, LX - 24, -74, 94, 'city');
  this.fillBlock(LX + 24, 164, -74, 94, 'city');
  this.kiteSpots.push([LX + 2, -60], [LX - 15, 10]);
};

// --------- Ali's mohalla (home street with gali cricket) ---------
World.buildMohalla = function () {
  const d = this.det, c = this.city, f = this.flat, GZ = 134, x0 = -240.5, x1 = -149.5;
  f.box((x0 + x1) / 2, 0.03, GZ, x1 - x0 + 4, 0.05, 9, '#b7a78c');
  this.mapShapes.push({ t: 'gali', x0, x1, z0: GZ - 4.5, z1: GZ + 4.5 });
  const pastel = ['#f3d9b1', '#cfe8d8', '#f6cfd6', '#d6e4f5', '#f4ecb8', '#e8d5f0', '#ffe0c2', '#d8efe9'];
  this.homeDoor = null;
  for (const side of [-1, 1]) {
    let x = x0;
    while (x < x1 - 4) {
      let w = U.rand(9, 12); if (x1 - (x + w) < 5) w = x1 - x;
      const depth = 20, cz = GZ + side * (4.5 + depth / 2), cx = x + w / 2, h = U.rand(7, 11);
      const isHome = side === -1 && !this.homeDoor && cx > -205;
      const col = isHome ? '#9fd3b5' : U.pick(pastel);
      c.facade(cx, 0, cz, w - 0.3, h, depth, col, 0, U.R());
      this.addBoxC(cx, cz, w - 0.3, depth, 'house');
      d.box(cx, h, cz, w, 0.8, depth + 0.2, '#f1ebe0');
      const fz = GZ + side * 4.5;
      d.box(cx - w / 4, 0, fz - side * 0.06, 1.6, 2.5, 0.12, isHome ? '#2e7d32' : U.pick(['#5d4037', '#2e7d32', '#1565c0', '#6d4c41']));
      if (U.R() < 0.6) d.cyl(cx, h + 0.8, cz + side * 4, 0.8, 0.8, 1.5, U.R() < 0.5 ? '#222' : '#e0e6ea', 10);
      if (U.R() < 0.5) { d.box(cx + w / 4 + 1.6, 0, fz - side * 0.35, 0.5, 0.5, 0.5, '#b5603e'); d.sphere(cx + w / 4 + 1.6, 0.75, fz - side * 0.35, 0.4, '#4c8a3a', 1, 6, 4); }
      if (isHome) {
        this.homeDoor = { x: cx - w / 4, z: fz - side * 1.4 };
        this.signAt('ALI KA GHAR', cx - w / 4, 3.15, fz - side * 0.09, side < 0 ? 0 : Math.PI, 2.6, 0.8);
        this.windowSpots = this.windowSpots || [];
      }
      (this.windowSpots = this.windowSpots || []).push([cx + w / 4, 2.2, fz - side * 0.05, side]);
      x += w;
    }
  }
  this.places.home = { x: this.homeDoor.x, z: this.homeDoor.z, name: 'Ali ka Ghar' };
  this.places.cricket = { x: -166, z: GZ, name: 'Gali Cricket' };
  this.walkSegs.push([x0 + 4, GZ - 3, x1 - 4, GZ - 3], [x0 + 4, GZ + 3, -184, GZ + 3]);
  // rickshaw stand by the road corner
  f.box(-128, 0.06, 112, 14, 0.05, 8, '#9c968c');
  this.signAt('RICKSHAW STAND', -128, 3.2, 116.2, Math.PI, 5, 1.4);
  d.box(-134, 0, 116.2, 0.3, 3.8, 0.3, '#555'); d.box(-122, 0, 116.2, 0.3, 3.8, 0.3, '#555'); d.box(-128, 3.8, 114.5, 13, 0.15, 4, '#2b59c3');
  this.places.stand = { x: -128, z: 110, name: 'Rickshaw Stand' };
  this.kiteSpots.push([-238, 140], [-150, 120], [10, 134], [220, 10], [230, -150]);
};

// --------- chai dhaba ---------
World.buildDhaba = function (x, z) {
  const d = this.det, f = this.flat;
  f.box(x, 0.05, z + 4, 18, 0.06, 12, '#a99d8a');
  for (const [px, pz] of [[-8, -1], [8, -1], [-8, 9], [8, 9]]) d.box(x + px, 0, z + pz, 0.25, 3.4, 0.25, '#6d6d6d');
  d.box(x, 3.4, z + 4, 17.5, 0.12, 11.5, '#8fa0a8');
  for (let i = 0; i < 12; i++) d.box(x - 8.4 + i * 1.5, 3.52, z + 4, 0.08, 0.06, 11.5, '#73848c');
  const charpai = (cx, cz, r) => { d.box(cx, 0.45, cz, 1.0, 0.12, 2.0, '#8a5a2b', r); d.box(cx, 0.5, cz, 0.85, 0.06, 1.85, '#d9c79a', r); for (const [a, b] of [[-0.45, -0.95], [0.45, -0.95], [-0.45, 0.95], [0.45, 0.95]]) d.box(cx + a * Math.cos(r) + b * Math.sin(r), 0, cz - a * Math.sin(r) + b * Math.cos(r), 0.1, 0.45, 0.1, '#6b4325'); this.addBoxC(cx, cz, 1.3, 2.2, 'charpai'); };
  this.dhabaSeats = [];
  for (let i = 0; i < 4; i++) { const cx = x - 6 + i * 4, cz = z + 6 + (i % 2) * 1.5; charpai(cx, cz, 0); this.dhabaSeats.push([cx, cz]); }
  d.box(x + 5, 0, z, 4, 1, 1.4, '#5d4037'); this.addBoxC(x + 5, z, 4, 1.4, 'counter');
  d.cyl(x + 4, 1, z, 0.3, 0.35, 0.5, '#c0c0c0', 10); d.cyl(x + 5.6, 1, z, 0.45, 0.45, 0.4, '#9e9e9e', 10);
  this.glow.cyl(x + 5.6, 0.86, z, 0.3, 0.3, 0.1, '#3d7bff', 8);
  this.signAt('CHAI', x, 4.3, z - 1.5, Math.PI, 5, 1.6);
  this.places.dhaba = { x: x + 5, z: z + 2.2, name: 'Chai Dhaba', steam: [x + 4, 1.6, z] };
};

// ---------- generic block filling ----------
World.fillBlock = function (x0, x1, z0, z1, style) {
  const c = this.city, d = this.det, f = this.flat;
  const inset = 3.5; x0 += inset; x1 -= inset; z0 += inset; z1 -= inset;
  if (style === 'fields') {
    // one continuous field (patches overlap, colours close together) so there are no hard rectangular seams
    for (let z = z0; z < z1; z += 30) for (let x = x0; x < x1; x += 30) f.box(x + 15, 0.02, z + 15, 30.6, 0.06, 30.6, U.pick(['#86a84a', '#8aa94c', '#84a548', '#8ea84f']));
    for (let i = 0; i < 20; i++) this.trees.push([U.rand(x0, x1), U.rand(z0, z1), U.rand(1, 1.6)]);
    return;
  }
  const villa = style === 'villa', tall = style === 'tall';
  const sides = [
    { ax: x0, az: z0, bx: x1, bz: z0, nx: 0, nz: -1 }, { ax: x0, az: z1, bx: x1, bz: z1, nx: 0, nz: 1 },
  ];
  const depthMax = villa ? 22 : 16;
  // rows along north & south edges, then east & west edges between them
  const rows = [];
  for (const s of [-1, 1]) rows.push({ horiz: true, fixed: s < 0 ? z0 : z1, a: x0, b: x1, dir: s });
  for (const s of [-1, 1]) rows.push({ horiz: false, fixed: s < 0 ? x0 : x1, a: z0 + depthMax + 1, b: z1 - depthMax - 1, dir: s });
  for (const r of rows) {
    let t = r.a;
    while (t < r.b - 5) {
      if (villa) {
        const w = Math.min(U.rand(18, 26), r.b - t), dep = U.rand(16, 21);
        if (w < 10) break;
        const cx = r.horiz ? t + w / 2 : r.fixed - r.dir * dep / 2, cz = r.horiz ? r.fixed - r.dir * dep / 2 : t + w / 2;
        const bw = r.horiz ? w - 6 : dep - 6, bd = r.horiz ? dep - 6 : w - 6, h = U.rand(6, 9);
        c.facade(cx, 0, cz, bw, h, bd, U.pick(['#f5f0e6', '#efe2c6', '#e7d9c4', '#dcd6cc']), 0, U.R()); this.addBoxC(cx, cz, bw, bd, 'b');
        d.box(cx, h, cz, bw + 0.4, 0.5, bd + 0.4, '#fbf8f2');
        // boundary wall with a gap
        const W2 = r.horiz ? w - 1 : dep - 1, D2 = r.horiz ? dep - 1 : w - 1;
        // solid walls, with a 3 m gate in the middle of the side facing the street
        const wallSeg = (x0, x1, z0, z1) => { const w_ = Math.max(x1 - x0, 0.3), d_ = Math.max(z1 - z0, 0.3); d.box((x0 + x1) / 2, 0, (z0 + z1) / 2, w_, 1.6, d_, '#d8cbb5'); this.addBox(Math.min(x0, x1) - 0.15 * (w_ === 0.3), Math.max(x0, x1) + 0.15 * (w_ === 0.3), Math.min(z0, z1) - 0.15 * (d_ === 0.3), Math.max(z0, z1) + 0.15 * (d_ === 0.3), 'wall'); };
        const xa = cx - W2 / 2, xb = cx + W2 / 2, za = cz - D2 / 2, zb = cz + D2 / 2, G = 1.5;
        const roadZ = r.horiz ? (r.dir < 0 ? za : zb) : null, roadX = r.horiz ? null : (r.dir < 0 ? xa : xb);
        for (const zz of [za, zb]) { if (zz === roadZ) { wallSeg(xa, cx - G, zz, zz); wallSeg(cx + G, xb, zz, zz); } else wallSeg(xa, xb, zz, zz); }
        for (const xx of [xa, xb]) { if (xx === roadX) { wallSeg(xx, xx, za, cz - G); wallSeg(xx, xx, cz + G, zb); } else wallSeg(xx, xx, za, zb); }
        this.trees.push([cx + (r.horiz ? w / 2 - 2.5 : 0), cz + (r.horiz ? 0 : w / 2 - 2.5), U.rand(1, 1.3)]);
        t += w + 1;
        continue;
      }
      const w = Math.min(U.rand(8, 15), r.b - t), dep = U.rand(10, depthMax);
      const h = tall ? U.rand(14, 34) : style === 'cityC' ? U.rand(6, 14) : U.rand(7, 20);
      const cx = r.horiz ? t + w / 2 : r.fixed - r.dir * dep / 2, cz = r.horiz ? r.fixed - r.dir * dep / 2 : t + w / 2;
      const bw = r.horiz ? w : dep, bd = r.horiz ? dep : w;
      if (this.excluded(cx, cz, bw, bd)) { t += w; continue; }
      c.facade(cx, 0, cz, bw, h, bd, tall ? U.pick(['#cfd8dc', '#b0bec5', '#e0d6c8', '#d7ccc8', '#bcd0d8']) : U.pick(PAL.walls), 0, U.R());
      this.addBoxC(cx, cz, bw, bd, 'b');
      d.box(cx, h, cz, bw + 0.2, 0.7, bd + 0.2, '#efe8dc');
      // roof clutter: water tank, dish
      if (U.R() < 0.5) d.cyl(cx + U.rand(-bw / 4, bw / 4), h + 0.7, cz + U.rand(-bd / 4, bd / 4), 0.8, 0.8, 1.5, U.R() < 0.5 ? '#222' : '#e0e6ea', 10);
      if (U.R() < 0.2) d.cyl(cx, h + 0.7, cz, 0.05, 0.05, 1.2, '#777', 4);
      // ground-floor shop toward the road
      const fx = r.horiz ? cx : r.fixed, fz = r.horiz ? r.fixed : cz, rot = r.horiz ? (r.dir < 0 ? Math.PI : 0) : (r.dir < 0 ? -Math.PI / 2 : Math.PI / 2);
      if (!villa && U.R() < 0.55 && w > 7) {
        const shc = U.pick(['#455a64', '#5d4037', '#37474f', '#1e5f74']);
        if (r.horiz) d.box(fx, 0, fz + r.dir * 0.06, w - 2, 3, 0.1, shc); else d.box(fx + r.dir * 0.06, 0, fz, 0.1, 3, w - 2, shc);
        const signs = ['SWEETS', 'KABAB HOUSE', 'MOBILE SHOP', 'PHARMACY', 'GENERAL STORE', 'BAKERY', 'TYRE SHOP', 'JUICE CORNER', 'HAIR SALON', 'BIRYANI', 'CLOTH HOUSE', 'PAAN SHOP'];
        const sx = r.horiz ? fx : fx + r.dir * 0.12, sz = r.horiz ? fz + r.dir * 0.12 : fz;
        this.signAt(U.pick(signs), sx, 3.9, sz, rot, Math.min(w - 2.5, 5), 1.4);
      }
      if (U.R() < 0.35) this.roofKite(cx, h + 0.7, cz);
      t += w + (U.R() < 0.25 ? U.rand(2.5, 4) : 0);
    }
  }
  // inner courtyard: a few trees
  const ix0 = x0 + depthMax + 2, ix1 = x1 - depthMax - 2, iz0 = z0 + depthMax + 2, iz1 = z1 - depthMax - 2;
  if (ix1 - ix0 > 8 && iz1 - iz0 > 8) {
    f.box((ix0 + ix1) / 2, 0.02, (iz0 + iz1) / 2, ix1 - ix0, 0.05, iz1 - iz0, villa ? PAL.grass : '#b8a98d');
    const n = Math.floor((ix1 - ix0) * (iz1 - iz0) / 250);
    for (let i = 0; i < n; i++) this.trees.push([U.rand(ix0 + 2, ix1 - 2), U.rand(iz0 + 2, iz1 - 2), U.rand(0.9, 1.5)]);
  }
};
World.excl = [];
// Real depth on the painted facades: concrete chajjas over the windows, sills, frames, balconies with railings
// and AC units, placed exactly where the facade texture paints its windows (4 m bays x 3.5 m floors).
World.buildFacadeDetails = function () {  // used by the browser version only on request (heavy)
  const d = this.det, cells = Gfx.facadeCells || {};
  const list = GeoBuilder.facades || [];
  const frac = v => v - Math.floor(v);
  for (const [cx, y, cz, w, h, dd, ry, off] of list) {
    if (ry !== 0 || h < 5) continue;
    // the four walls: origin corner, direction along the wall (u grows with s), outward normal, length
    const faces = [
      { ox: cx + w / 2, oz: cz + dd / 2, ux: 0, uz: -1, nx: 1, nz: 0, len: dd },
      { ox: cx - w / 2, oz: cz - dd / 2, ux: 0, uz: 1, nx: -1, nz: 0, len: dd },
      { ox: cx - w / 2, oz: cz + dd / 2, ux: 1, uz: 0, nx: 0, nz: 1, len: w },
      { ox: cx + w / 2, oz: cz - dd / 2, ux: -1, uz: 0, nx: 0, nz: -1, len: w },
    ];
    for (const F of faces) {
      const along = F.ux !== 0;
      // a box lying on the wall: s = distance along, o = distance out from the wall
      const put = (s, o, yy, sw, sh, so, col) => {
        const px = F.ox + F.ux * s + F.nx * o, pz = F.oz + F.uz * s + F.nz * o;
        d.box(px, yy, pz, along ? sw : so, sh, along ? so : sw, col);
      };
      // first bay boundary at or after s = 0: u*4 integer, u = s/16 + off
      const s0 = (Math.ceil((off) * 4) / 4 - off) * 16;
      for (let sb = s0 - 4; sb < F.len; sb += 4) {
        const sc = sb + 2;  // bay centre
        if (sc - 1.3 < 0.3 || sc + 1.3 > F.len - 0.3) continue;
        const bx = Math.floor(frac(sc / 16 + off) * 4) % 4;
        for (let y0 = 3.5; y0 + 3.5 <= h - 0.3; y0 += 3.5) {
          const vmid = frac((y0 + 1.75) / 14);
          const fy = Math.floor((1 - vmid) * 4) % 4;
          const c = cells[fy * 4 + bx];
          if (!c) continue;
          const top = y + y0 + 3.5;
          if (c.kind < 0.1) {  // AC unit
            put(sc - 0.04, 0.3, top - 3.5 * 0.62 - 0.27, 0.86, 0.55, 0.6, '#dcdcd6');
            put(sc - 0.04, 0.61, top - 3.5 * 0.62 - 0.22, 0.7, 0.42, 0.02, '#6f7478');
            continue;
          }
          const wy0 = top - 3.5 * (196 + (c.door ? 26 : 0)) / 256, wy1 = top - 3.5 * 46 / 256, ww = 4 * 124 / 256;
          // chajja: thin concrete sunshade
          put(sc, 0.25, top - 3.5 * 42 / 256, ww + 0.55, 0.09, 0.5, '#ece7dc');
          if (c.door) {
            // balcony slab, railing posts and top rail
            put(sc, 0.45, wy0 - 0.12, ww + 0.5, 0.12, 0.9, '#e6e0d4');
            for (let k = 0; k <= 12; k++) put(sc - (ww + 0.4) / 2 + k * (ww + 0.4) / 12, 0.86, wy0, 0.03, 0.95, 0.03, '#2a2a2a');
            put(sc, 0.86, wy0 + 0.95, ww + 0.45, 0.05, 0.06, '#2a2a2a');
            for (const sd of [-1, 1]) for (let k = 1; k <= 6; k++) put(sc + sd * (ww + 0.42) / 2, 0.86 - k * 0.13, wy0, 0.03, 0.95, 0.03, '#2a2a2a');
          } else {
            put(sc, 0.06, wy0 - 0.07, ww + 0.25, 0.07, 0.14, '#f3efe6');  // sill
          }
          // frame: jambs and lintel stand out from the wall
          const fc = c.fc || '#ffffff';
          for (const sd of [-1, 1]) put(sc + sd * (ww / 2 + 0.02), 0.035, wy0, 0.1, wy1 - wy0, 0.07, fc);
          if (!c.arched) put(sc, 0.035, wy1 - 0.02, ww + 0.24, 0.12, 0.07, fc);
        }
      }
    }
  }
};
World.excluded = function (x, z, w, d) { return this.excl.some(e => x + w / 2 > e[0] && x - w / 2 < e[1] && z + d / 2 > e[2] && z - d / 2 < e[3]); };
World.roofKite = function (x, y, z) { this.roofTops = this.roofTops || []; this.roofTops.push([x, y, z]); };

// Shop/landmark sign from the atlas, facing direction rot (0 = +z).
World.signAt = function (name, x, y, z, rot, w, h, twoSided) {
  const i = Tex.signIndex(name); if (i < 0) return;
  const r = Tex.signRect(i);
  this.signs.quad(U.mat(x + Math.sin(rot) * 0.02, y, z + Math.cos(rot) * 0.02, rot), w, h, r);
  if (twoSided) this.signs.quad(U.mat(x - Math.sin(rot) * 0.02, y, z - Math.cos(rot) * 0.02, rot + Math.PI), w, h, r);
  (this.signList = this.signList || []).push({ name, x, z });
};

World.buildLampsAndWires = function () {
  const d = this.det, g = this.glow, XR = this.X_ROADS, ZR = this.Z_ROADS;
  this.lamps = [];
  const lamp = (x, z, ax, az) => {
    d.cyl(x, 0, z, 0.1, 0.14, 7, '#6b6f73', 6); d.box(x + ax * 0.9, 6.8, z + az * 0.9, ax ? 1.8 : 0.15, 0.12, az ? 1.8 : 0.15, '#6b6f73');
    g.box(x + ax * 1.7, 6.55, z + az * 1.7, 0.6, 0.25, 0.6, '#fff4d6');
    this.lamps.push([x + ax * 1.7, z + az * 1.7]);
  };
  const nearZ = z => ZR.some(r => Math.abs(r - z) < 10) || (z > 172 && z < 198), nearX = x => XR.some(r => Math.abs(r - x) < 10);
  for (const x of XR) for (let z = ZR[0] + 14; z < ZR[ZR.length - 1] - 8; z += 32) { if (!nearZ(z)) lamp(x - 7.8, z, 1, 0); if (!nearZ(z + 16)) lamp(x + 7.8, z + 16, -1, 0); }
  for (const z of ZR) for (let x = XR[0] + 14; x < XR[XR.length - 1] - 8; x += 32) { if (!nearX(x)) lamp(x, z - 7.8, 0, 1); if (!nearX(x + 16)) lamp(x + 16, z + 7.8, 0, -1); }
  // electricity poles with sagging bundles of wires along the mohalla and walled city lanes
  const poles = [];
  for (let x = -238; x < -152; x += 13) poles.push([[x, 130.2], [x + 13, 130.2]]);
  for (const z of [-50, -26, 28, 50, 70]) for (let x = -124; x < 20; x += 16) poles.push([[x, z + 2.2], [x + 16, z + 2.2]]);
  for (const x of [-112, -88, -66, -34, -12, 10]) for (let z = -64; z < 82; z += 16) poles.push([[x + 2.2, z], [x + 2.2, z + 16]]);
  const seen = new Set();
  for (const [[ax, az], [bx, bz]] of poles) {
    for (const [px, pz] of [[ax, az], [bx, bz]]) { const k = px + ',' + pz; if (!seen.has(k)) { seen.add(k); d.cyl(px, 0, pz, 0.12, 0.16, 8.5, '#7d756b', 5); d.box(px, 7.9, pz, 1.4, 0.12, 0.12, '#5f574d'); } }
    for (let k = 0; k < 4; k++) this.wires.push([ax + (k - 1.5) * 0.35, 7.9 - k * 0.1, az, bx + (k - 1.5) * 0.35, 7.9 - k * 0.1, bz, 0.5 + k * 0.2]);
  }
  // cross-lane tangles between rooftops in the old city
  if (this.roofTops) for (let i = 0; i < 160; i++) {
    const a = U.pick(this.roofTops), b = U.pick(this.roofTops);
    if (a[0] < -130 || a[0] > 30 || a[2] < -70 || a[2] > 90) continue;
    const dd = U.dist2(a[0], a[2], b[0], b[2]); if (dd < 6 || dd > 18) continue;
    this.wires.push([a[0], a[1] - 1, a[2], b[0], b[1] - 1, b[2], U.rand(0.5, 1.6)]);
  }
};

World.windU = { value: 0 };
World.windMat = function (mat, amount) { // sway canopies with a vertex shader tweak
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWind = World.windU;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec4 wp0 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float ph = wp0.x * 0.13 + wp0.z * 0.11;
        float hgt = max(position.y - 2.0, 0.0);
        transformed.x += sin(uWind * 1.3 + ph) * ${amount.toFixed(3)} * hgt;
        transformed.z += cos(uWind * 1.1 + ph * 1.3) * ${(amount * 0.7).toFixed(3)} * hgt;
      #endif`);
  };
  return mat;
};
World.buildTrees = function (scene) {
  const r = U.rng(42), sp = { neem: [], ashoka: [], palm: [] };
  for (const t of this.trees) { const k = r(); sp[k < 0.6 ? 'neem' : k < 0.86 ? 'ashoka' : 'palm'].push(t); }
  const jitter = (g, amt, seed) => { const rr = U.rng(seed), p = g.attributes.position, m = new Map(); for (let i = 0; i < p.count; i++) { const key = p.getX(i).toFixed(2) + p.getY(i).toFixed(2) + p.getZ(i).toFixed(2); let o = m.get(key); if (!o) { o = [(rr() - 0.5) * amt, (rr() - 0.5) * amt, (rr() - 0.5) * amt]; m.set(key, o); } p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]); } g.computeVertexNormals(); return g; };
  const shade = (gb, g, base, m) => { const p = g.toNonIndexed(), g2 = gb.add(p, base, m); const c = g2.attributes.color, pos = p.attributes.position; for (let i = 0; i < c.count; i++) { const k = 0.72 + 0.28 * U.clamp((pos.getY(i) + 1.5) / 3, 0, 1); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } };
  const geos = {};
  { // neem / peepal: clustered lumpy canopy
    const gb = new GeoBuilder(); const parts = [[0, 4.6, 0, 2.3], [1.3, 4.1, 0.4, 1.6], [-1.2, 4.3, -0.5, 1.7], [0.3, 5.5, -0.9, 1.5], [-0.4, 4.0, 1.2, 1.5], [0.9, 5.2, 1.0, 1.3]];
    parts.forEach(([x, y, z, rad], i) => { const g = jitter(new THREE.IcosahedronGeometry(rad, 1), rad * 0.28, 11 + i); shade(gb, g, '#ffffff', U.mat(x, y, z)); });
    const tb = new GeoBuilder(); tb.cyl(0, 0, 0, 0.2, 0.34, 3.6, '#6b4a2f', 7); tb.geo(new THREE.CylinderGeometry(0.08, 0.14, 2, 5), '#6b4a2f', U.mat(0.5, 3.2, 0.1, 0, 0, -0.7)); tb.geo(new THREE.CylinderGeometry(0.08, 0.14, 2, 5), '#6b4a2f', U.mat(-0.5, 3.3, -0.1, 0, 0, 0.7));
    geos.neem = [tb.build(), gb.build()];
  }
  { // ashoka (Polyalthia): tall narrow columnar cone, very Lahori
    const gb = new GeoBuilder();
    for (let i = 0; i < 5; i++) { const g = jitter(new THREE.ConeGeometry(1.25 - i * 0.14, 2.6, 8, 2), 0.25, 31 + i); shade(gb, g, '#ffffff', U.mat(0, 1.6 + i * 1.55, 0)); }
    const tb = new GeoBuilder(); tb.cyl(0, 0, 0, 0.12, 0.2, 2.2, '#5a4030', 6);
    geos.ashoka = [tb.build(), gb.build()];
  }
  { // palm: curved trunk + drooping fronds
    const tb = new GeoBuilder(), gb = new GeoBuilder();
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.3, 3, 0), new THREE.Vector3(0.9, 6, 0), new THREE.Vector3(1.4, 8.2, 0)]);
    tb.geo(new THREE.TubeGeometry(curve, 10, 0.22, 7), '#8a7458', null);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, g = new THREE.BoxGeometry(0.5, 0.05, 3.4, 1, 1, 4); const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const z = p.getZ(j) + 1.7; p.setY(j, p.getY(j) - z * z * 0.09); p.setX(j, p.getX(j) * (1 - z / 4)); } p.needsUpdate = true; g.translate(0, 0, 1.7); g.computeVertexNormals(); shade(gb, g, '#ffffff', U.mat(1.4, 8.3, 0, a, -0.25)); }
    geos.palm = [tb.build(), gb.build()];
  }
  const greens = { neem: ['#4f7f35', '#5d8f3a', '#3f6e2c', '#6a9a45', '#557d3a'], ashoka: ['#2f5a24', '#36632a', '#2a4f20'], palm: ['#5e8a34', '#6d9a3c', '#557c2e'] };
  const trunkMat = Gfx.M({ map: Gfx.tex.wood.map, roughness: 0.95 });
  const leafMat = World.windMat(Gfx.M({ roughness: 0.8, flatShading: true }), 0.018);
  const m = new THREE.Matrix4(), col = new THREE.Color(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const k in sp) {
    const list = sp[k]; if (!list.length) continue;
    const trunk = new THREE.InstancedMesh(geos[k][0], trunkMat, list.length), crown = new THREE.InstancedMesh(geos[k][1], leafMat, list.length);
    list.forEach(([x, z, s], i) => {
      const sc = k === 'ashoka' ? s * U.rand(0.9, 1.2) : s;
      m.compose(new THREE.Vector3(x, 0, z), q.setFromEuler(e.set(0, U.rand(0, 6.28), 0)), new THREE.Vector3(sc, sc * U.rand(0.9, 1.15), sc));
      trunk.setMatrixAt(i, m); crown.setMatrixAt(i, m); crown.setColorAt(i, col.set(U.pick(greens[k]))); trunk.setColorAt(i, col.set('#ffffff'));
      this.addCircle(x, z, 0.4 * s, 'tree');
    });
    trunk.castShadow = crown.castShadow = this.quality.shadows; crown.receiveShadow = trunk.receiveShadow = this.quality.shadows;
    scene.add(trunk, crown); (this.treeMeshes = this.treeMeshes || []).push([trunk, crown, k]);
  }
  for (const [x, z] of this.trees) this.mapShapes.push({ t: 'tree', x, z });
};
// cheels (black kites, the birds) circling high over the city
World.buildBirds = function (scene) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, -1.6, 0.15, -0.3, 0, 0, -0.2, 0, 0, 0.5, 0, 0, -0.2, 1.6, 0.15, -0.3, 0, 0, -0.2, -0.25, 0, -0.9, 0.25, 0, -0.9], 3)); g.computeVertexNormals();
  const n = 18; this.birdMesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#2a2420', side: THREE.DoubleSide }), n); this.birdMesh.frustumCulled = false;
  this.birds = Array.from({ length: n }, () => ({ cx: U.rand(-200, 250), cz: U.rand(-200, 250), r: U.rand(20, 60), h: U.rand(55, 95), sp: U.rand(0.08, 0.16) * (U.R() < 0.5 ? -1 : 1), ph: U.rand(0, 6) }));
  scene.add(this.birdMesh);
};
World.updateBirds = function (t) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1.3, 1.3, 1.3);
  this.birds.forEach((b, i) => { const a = b.ph + t * b.sp; v.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(t * 0.3 + b.ph) * 4, b.cz + Math.sin(a) * b.r); e.set(0, -a + (b.sp > 0 ? 0 : Math.PI), (b.sp > 0 ? -0.35 : 0.35)); q.setFromEuler(e); m.compose(v, q, s); this.birdMesh.setMatrixAt(i, m); });
  this.birdMesh.instanceMatrix.needsUpdate = true;
};
World.updateWater = function (t) {
  const w = Gfx.mats.water; if (w.normalMap) { w.normalMap.offset.set(t * 0.004, t * 0.0025); }
  this.windU.value = t;
};
World.buildWires = function (scene) {
  const pts = [];
  for (const [ax, ay, az, bx, by, bz, sag] of this.wires) {
    let px = ax, py = ay, pz = az;
    for (let k = 1; k <= 6; k++) {
      const t = k / 6, x = U.lerp(ax, bx, t), z = U.lerp(az, bz, t), y = U.lerp(ay, by, t) - Math.sin(t * Math.PI) * sag;
      pts.push(px, py, pz, x, y, z); px = x; py = y; pz = z;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#1d1d1d' })));
  // a few kites stuck on the wires
  const kg = new GeoBuilder();
  for (let i = 0; i < 40; i++) {
    const w = U.pick(this.wires); if (!w) break;
    const t = U.rand(0.3, 0.7), x = U.lerp(w[0], w[3], t), z = U.lerp(w[2], w[5], t), y = U.lerp(w[1], w[4], t) - Math.sin(t * Math.PI) * w[6];
    kg.geo(Kites.shape(), U.pick(Kites.colors), U.mat(x, y - 0.5, z, U.rand(0, 6), 0, U.rand(-0.6, 0.6), 0.7, 0.7, 0.7));
  }
  const km = kg.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), false); scene.add(km);
};

// Kites in the sky over the rooftops (Basant)
const Kites = {
  colors: ['#e6007e', '#ffcc00', '#00a19a', '#ff6a00', '#2b59c3', '#d7263d', '#7ac943', '#ffffff', '#01411c'],
  shape() {
    const s = new THREE.Shape(); s.moveTo(0, 0.9); s.lineTo(0.62, 0.1); s.lineTo(0, -0.7); s.lineTo(-0.62, 0.1); s.lineTo(0, 0.9);
    return new THREE.ShapeGeometry(s);
  }
};
World.buildSkyKites = function (scene) {
  const n = 34, geo = Kites.shape(); geo.scale(1.6, 1.6, 1.6);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#fff', side: THREE.DoubleSide }), n);
  const col = new THREE.Color(); this.skyKites = [];
  const tops = this.roofTops || [[0, 10, 0]];
  for (let i = 0; i < n; i++) {
    const t = U.pick(tops), k = { ax: t[0], ay: t[1] + 1.2, az: t[2], h: U.rand(30, 70), r: U.rand(8, 22), ph: U.rand(0, 6), sp: U.rand(0.3, 0.7), dir: U.rand(0, 6) };
    this.skyKites.push(k); im.setColorAt(i, col.set(U.pick(Kites.colors)));
  }
  this.kiteMesh = im; scene.add(im);
  this.kiteStr = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
  this.kiteStr.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); this.kiteStr.frustumCulled = false;
  scene.add(this.kiteStr);
};
World.updateKites = function (t) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const pos = this.kiteStr.geometry.attributes.position;
  this.skyKites.forEach((k, i) => {
    const a = k.dir + Math.sin(t * k.sp * 0.4 + k.ph) * 0.5;
    p.set(k.ax + Math.sin(a) * k.r + Math.sin(t * k.sp * 2.1 + k.ph) * 2.5, k.ay + k.h + Math.sin(t * k.sp * 1.7 + k.ph) * 3, k.az + Math.cos(a) * k.r);
    e.set(-0.3, a + Math.PI, Math.sin(t * k.sp * 3 + k.ph) * 0.5); q.setFromEuler(e); m.compose(p, q, s); this.kiteMesh.setMatrixAt(i, m);
    pos.setXYZ(i * 2, k.ax, k.ay, k.az); pos.setXYZ(i * 2 + 1, p.x, p.y - 1, p.z);
  });
  this.kiteMesh.instanceMatrix.needsUpdate = true; pos.needsUpdate = true;
};

World.buildLightPools = function (scene) {
  const g = new THREE.BufferGeometry(), pts = [], uvs = [], idx = [];
  this.lamps.forEach(([x, z], i) => {
    const r = 6, y = 0.14;
    pts.push(x - r, y, z - r, x + r, y, z - r, x + r, y, z + r, x - r, y, z + r); uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    const b = i * 4; idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  this.poolMat = new THREE.MeshBasicMaterial({ map: Tex.radial('rgba(255,200,120,0.55)', 'rgba(255,200,120,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const m = new THREE.Mesh(g, this.poolMat); m.renderOrder = 2; scene.add(m); this.poolMesh = m;
};

// Road graph for traffic: nodes at intersections, edges between neighbours.
World.buildRoadGraph = function () {
  const XR = this.X_ROADS, ZR = this.Z_ROADS, id = (i, j) => i * ZR.length + j;
  for (let i = 0; i < XR.length; i++) for (let j = 0; j < ZR.length; j++) this.nodes.push({ x: XR[i], z: ZR[j], out: [] });
  for (let i = 0; i < XR.length; i++) for (let j = 0; j < ZR.length; j++) {
    if (i + 1 < XR.length) { this.nodes[id(i, j)].out.push(id(i + 1, j)); this.nodes[id(i + 1, j)].out.push(id(i, j)); }
    if (j + 1 < ZR.length) { this.nodes[id(i, j)].out.push(id(i, j + 1)); this.nodes[id(i, j + 1)].out.push(id(i, j)); }
  }
};

// ---------- sky + day/night ----------
const Sky = {
  stops: [ // hour, skyTop, horizon, sun colour, sun intensity, hemi intensity, night factor
    [0, '#050914', '#121a33', '#9db0ff', 0.0, 0.18, 1],
    [5, '#0a1028', '#232a4a', '#9db0ff', 0.0, 0.2, 1],
    [6.2, '#33467a', '#f09a62', '#ff9c5a', 0.9, 0.38, 0.5],
    [7.5, '#4f8ad0', '#f0d2a8', '#ffd9a8', 2.6, 0.6, 0.05],
    [9, '#3d82d6', '#d9e3ea', '#fff3e0', 3.3, 0.7, 0],
    [12, '#2f78d4', '#d7e2ea', '#ffffff', 3.6, 0.72, 0],
    [16, '#3a80d0', '#e2dccb', '#fff0d8', 3.3, 0.7, 0],
    [17.6, '#4b6fb8', '#f6b878', '#ffb46a', 2.4, 0.55, 0.05],
    [18.6, '#3a3d78', '#ff8448', '#ff7a3a', 0.9, 0.4, 0.35],
    [19.5, '#141a3d', '#4e3557', '#ff6a40', 0.0, 0.25, 0.85],
    [21, '#070c20', '#18213f', '#9db0ff', 0.0, 0.2, 1],
    [24, '#050914', '#121a33', '#9db0ff', 0.0, 0.18, 1],
  ],
  build(scene) {
    this.uni = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, moonDir: { value: new THREE.Vector3(0.3, 0.6, -0.5) }, night: { value: 0 }, time: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 moonDir; uniform float night; uniform float time; varying vec3 vP;
        float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hsh(i),hsh(i+vec2(1.0,0.0)),f.x), mix(hsh(i+vec2(0.0,1.0)),hsh(i+vec2(1.0,1.0)),f.x), f.y); }
        float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
        void main(){
          vec3 d = normalize(vP); float y = max(d.y, 0.0);
          vec3 c = mix(hor, top, pow(y, 0.42));
          vec3 sd3 = normalize(sunDir); float sd = max(dot(d, sd3), 0.0);
          c += sunCol * (pow(sd, 1500.0) * 18.0 + pow(sd, 90.0) * 0.35 + pow(sd, 5.0) * 0.16) * (1.0 - night);
          c = mix(c, hor * 1.04, exp(-y * 10.0) * 0.55);
          float md = max(dot(d, normalize(moonDir)), 0.0);
          c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99955, 0.9998, md) * 2.2 + pow(md, 90.0) * 0.06) * night;
          vec3 q = floor(d * 320.0); float st = step(0.9978, fract(sin(dot(q, vec3(12.9898,78.233,45.164)))*43758.5453));
          c += vec3(st) * night * smoothstep(0.05, 0.35, d.y) * 1.2;
          if (d.y > 0.0) {
            vec2 uv = d.xz / (d.y + 0.16) * 0.85 + vec2(time * 0.004, time * 0.0015);
            float n = fbm(uv * 1.4), n2 = fbm(uv * 3.1 + 4.0);
            float cl = smoothstep(0.5, 0.78, n * 0.8 + n2 * 0.25) * smoothstep(0.02, 0.22, d.y);
            float lit = 0.7 + 0.45 * pow(sd, 3.0);
            vec3 cc = mix(vec3(1.0, 0.985, 0.96) * lit, sunCol * 0.75 + hor * 0.35, 0.3 + 0.4 * (1.0 - y));
            cc *= 0.82 + 0.18 * n2;
            cc = mix(cc, vec3(0.06, 0.07, 0.12), night * 0.9);
            c = mix(c, cc, cl * 0.85);
          }
          if (vP.y < 0.0) c = hor * 0.85;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -1; scene.add(this.dome);
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#8a7355', 1); scene.add(this.hemi);
    this.amb = new THREE.AmbientLight('#ffffff', 0.1); scene.add(this.amb);
    this.sun = new THREE.DirectionalLight('#fff', 3); scene.add(this.sun); scene.add(this.sun.target);
    scene.fog = new THREE.Fog('#e8dcc2', 90, 620);
    this.top = new THREE.Color(); this.hor = new THREE.Color(); this.sc = new THREE.Color(); this._a = new THREE.Color(); this._b = new THREE.Color();
  },
  setShadows(on, size) {
    this.sun.castShadow = on;
    if (!on) return;
    this.sun.shadow.mapSize.set(size, size); const c = this.sun.shadow.camera; c.left = -60; c.right = 60; c.top = 60; c.bottom = -60; c.near = 1; c.far = 420;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.5; this.sun.shadow.radius = 3;
  },
  update(hour, focus, time = 0) {
    const S = this.stops; let i = 0; while (i < S.length - 2 && hour >= S[i + 1][0]) i++;
    const a = S[i], b = S[i + 1], t = U.smooth(U.clamp((hour - a[0]) / (b[0] - a[0]), 0, 1));
    const mix = (ca, cb, out) => out.copy(this._a.set(ca)).lerp(this._b.set(cb), t);
    mix(a[1], b[1], this.top); mix(a[2], b[2], this.hor); mix(a[3], b[3], this.sc);
    const sunI = U.lerp(a[4], b[4], t), hemiI = U.lerp(a[5], b[5], t); this.night = U.lerp(a[6], b[6], t);
    const u = this.uni; u.top.value.copy(this.top); u.hor.value.copy(this.hor); u.night.value = this.night; u.sunCol.value.copy(this.sc); u.time.value = time;
    const ang = (hour - 6) / 12 * Math.PI, el = Math.sin(ang);
    const dir = new THREE.Vector3(Math.cos(ang) * 0.85, el, -0.42).normalize();
    u.sunDir.value.copy(dir);
    const ma = (hour - 18) / 12 * Math.PI; u.moonDir.value.set(Math.cos(ma) * 0.7, Math.max(0.15, Math.sin(ma)), 0.45).normalize();
    const L = el > 0.03 ? new THREE.Vector3(dir.x, Math.max(dir.y, 0.12), dir.z).normalize() : u.moonDir.value.clone();
    this.sun.position.set(focus.x + L.x * 200, L.y * 200, focus.z + L.z * 200); this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.color.copy(el > 0.03 ? this.sc : this._a.set('#9db6ff')); this.sun.intensity = el > 0.03 ? sunI : this.night * 0.45;
    const lo = Gfx.tier === 'low'; this.hemi.intensity = hemiI * (lo ? 1.7 : 1); this.hemi.color.copy(this.top).lerp(this._a.set('#ffffff'), 0.55);
    this.hemi.groundColor.set(this.night > 0.5 ? '#1e1e2a' : '#8a7355');
    this.amb.intensity = (0.06 + this.night * 0.12) * (lo ? 2.5 : 1);
    this.dome.position.set(focus.x, 0, focus.z);
    const scene = World.scene; scene.fog.color.copy(this.hor).lerp(this.top, 0.15); scene.fog.near = 50 + (1 - this.night) * 50; scene.fog.far = 380 + (1 - this.night) * 260;
    World.mats.city.emissiveIntensity = this.night * 1.6;
    World.mats.sign.emissiveIntensity = this.night * 0.8;
    World.mats.glow.color.setScalar(0.55 + this.night * 3.2);
    World.poolMat.opacity = this.night;
    World.updateWater(time);
  }
};
