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
  const facadeMap = Tex.facade(), lightMap = Tex.facadeLights();
  this.mats.city = new THREE.MeshLambertMaterial({ map: facadeMap, vertexColors: true, emissiveMap: lightMap, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
  this.mats.plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  this.mats.ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  this.mats.sign = new THREE.MeshLambertMaterial({ map: Tex.signAtlas(), emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
  this.mats.sign.emissiveMap = this.mats.sign.map;
  this.mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  this.mats.water = new THREE.MeshLambertMaterial({ color: PAL.water });

  this.city = new GeoBuilder();   // facade textured
  this.det = new GeoBuilder();    // plain detail (cast shadow)
  this.flat = new GeoBuilder();   // ground layers (receive only)
  this.signs = new GeoBuilder();
  this.glow = new GeoBuilder();   // lamp heads / string lights (tinted at night)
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
  const m2 = this.det.mesh(this.mats.plain, quality.shadows); scene.add(m2);
  const m3 = this.flat.mesh(this.mats.ground, false); m3.receiveShadow = quality.shadows; m3.castShadow = false; scene.add(m3);
  const m4 = this.signs.mesh(this.mats.sign, false); scene.add(m4);
  const m5 = this.glow.mesh(this.mats.glow, false); scene.add(m5); this.glowMesh = m5;
  this.buildTrees(scene);
  this.buildWires(scene);
  this.buildSkyKites(scene);
  this.buildLightPools(scene);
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
    f.box(x - W / 2 - 1.5, 0, (zMin + zMax) / 2, 3, 0.12, zMax - zMin + W + 6, PAL.walk);
    f.box(x + W / 2 + 1.5, 0, (zMin + zMax) / 2, 3, 0.12, zMax - zMin + W + 6, PAL.walk);
    for (let z = zMin; z < zMax; z += 8) f.box(x, 0.04, z + 4, 0.25, 0.01, 3.5, '#e8e4d8');
    this.mapShapes.push({ t: 'road', x0: x - W / 2, x1: x + W / 2, z0: zMin - W / 2, z1: zMax + W / 2 });
  }
  for (const z of ZR) {
    f.box((xMin + xMax) / 2, 0.005, z, xMax - xMin + W, 0.04, W, PAL.road);
    f.box((xMin + xMax) / 2, 0.003, z - W / 2 - 1.5, xMax - xMin + W + 6, 0.12, 3, PAL.walk);
    f.box((xMin + xMax) / 2, 0.003, z + W / 2 + 1.5, xMax - xMin + W + 6, 0.12, 3, PAL.walk);
    for (let x = xMin; x < xMax; x += 8) f.box(x + 4, 0.045, z, 3.5, 0.01, 0.25, '#e8e4d8');
    this.mapShapes.push({ t: 'road', x0: xMin - W / 2, x1: xMax + W / 2, z0: z - W / 2, z1: z + W / 2 });
  }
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
  d.sphere(x1, 20.5, cz, 3.2, M, 1.2); d.cone(x1, 23.9, cz, 0.3, 2, '#d9b45a');
  this.addBoxC(x1, cz - 6.5, 8, 4, 'mosque'); this.addBoxC(x1, cz + 6.5, 8, 4, 'mosque');
  for (let i = 0; i < 5; i++) f.box(x1 + 4.5 + i * 1.0, 0, cz, 1.0, 0.9 - i * 0.18, 16, '#b9644a');
  // prayer hall on the west
  const hx = x0 + 16;
  d.box(hx, 0.9, cz, 28, 17, 66, R); this.addBoxC(hx, cz, 28, 66, 'mosque');
  d.box(hx + 14.05, 2, cz, 0.12, 13.5, 13, M); d.box(hx + 14.1, 2, cz, 0.12, 11.5, 10, '#5a2318');
  d.geo(new THREE.CircleGeometry(5, 16, 0, Math.PI), '#5a2318', U.mat(hx + 14.16, 13.5, cz, Math.PI / 2));
  for (const s of [-1, 1]) for (let k = 1; k <= 4; k++) {
    const z = cz + s * (8 + k * 6); d.box(hx + 14.05, 2, z, 0.12, 8.5, 4.4, M); d.box(hx + 14.1, 2.3, z, 0.12, 7, 3.2, '#5a2318');
  }
  d.box(hx, 17.9, cz, 28.4, 0.6, 66.4, M);
  const dome = (z, r) => { d.cyl(hx, 18.5, z, r * 0.9, r * 0.9, 2.2, M, 20); d.sphere(hx, 20.7 + r * 0.15, z, r, M, 1.25, 20, 12); d.cone(hx, 20.7 + r * 1.35, z, 0.35, r * 0.6, '#d9b45a', 8); d.sphere(hx, 20.9 + r * 1.35, z, 0.5, '#d9b45a'); };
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
  d.cyl(x, top + 3, z, 2.6, 2.6, 0.5, M, 8); d.sphere(x, top + 3.5, z, 2.3, M, 1.1, 12, 8); d.cone(x, top + 5.8, z, 0.2, 1.4, '#d9b45a', 6);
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
  for (const s of [-1, 1]) { d.cyl(x0, H + 5.2, cz + s * 9, 3, 3, 0.6, PAL.marble, 10); d.sphere(x0, H + 5.8, cz + s * 9, 2.6, PAL.marble, 1.1); }
  // inside: Diwan-e-Aam pavilion with columns, gardens, fountains
  const px = -40, pz = -165;
  d.box(px, 0, pz, 40, 1, 16, '#d8cfc0'); d.box(px, 7, pz, 40, 1.2, 16, '#c96e4f');
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) d.cyl(px - 18 + i * 4.5, 1, pz - 6 + j * 6, 0.45, 0.5, 6, PAL.marble, 8);
  this.addBoxC(px, pz, 40, 16, 'pav');
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) f.box(-90 + i * 26, 0.05, -130 + j * 18, 20, 0.1, 12, PAL.grass);
  for (let i = 0; i < 4; i++) { f.box(-80 + i * 26, 0.12, -121, 6, 0.3, 4, PAL.marble); f.box(-80 + i * 26, 0.2, -121, 5, 0.3, 3, '#4fa3b8'); }
  for (let i = 0; i < 12; i++) this.trees.push([-104 + i * 10, -110 + U.rand(-2, 2), 0.9]);
  // Sheesh Mahal style white pavilion
  d.box(-5, 0, -180, 22, 9, 12, PAL.marble); d.sphere(-5, 9.5, -180, 3.5, '#e9e2cf', 1.1); this.addBoxC(-5, -180, 22, 12, 'pav');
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
  d.sphere(cx, 59.6, cz, 3.2, W, 0.9, 16, 10, Math.PI / 2); d.cone(cx, 62.4, cz, 0.35, 4, '#cfc6b2', 8);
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
      d.cyl(px, 15, pz, 1.8, 1.8, 0.5, PAL.marble, 8); d.sphere(px, 15.5, pz, 1.6, PAL.marble, 1.1, 10, 6);
    }
    d.box(gx, 10, gz, ew ? 7 : 2 * G + 8, 5, ew ? 2 * G + 8 : 7, '#b5603e');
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
  d.sphere(mx, 8.3, mz - 3.5, 3, T1, 1.15, 16, 10);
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
      if (name !== 'TANDOOR') for (let k = 0; k < 3; k++) d.box(front + side * -1.4, 0, cz - 2.5 + k * 2.5, 1.2, 0.9, 1.6, U.pick(['#d84315', '#fbc02d', '#7cb342', '#8d6e63', '#ff7043', '#c62828']));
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
      d.box(cx + w / 4, 1.4, fz - side * 0.07, 2.2, 1.6, 0.1, '#3b4b55');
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
    for (let z = z0; z < z1; z += 30) for (let x = x0; x < x1; x += 30) f.box(x + 14, 0.02, z + 14, 27, 0.06, 27, U.pick(['#86a84a', '#a3b85a', '#c8b65a', '#7c9b43']));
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
        d.box(cx, 0, cz - D2 / 2, W2, 1.6, 0.3, '#d8cbb5'); d.box(cx, 0, cz + D2 / 2, W2, 1.6, 0.3, '#d8cbb5');
        d.box(cx - W2 / 2, 0, cz, 0.3, 1.6, D2, '#d8cbb5'); d.box(cx + W2 / 2, 0, cz, 0.3, 1.6, D2, '#d8cbb5');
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

World.buildTrees = function (scene) {
  const n = this.trees.length;
  const trunkG = new THREE.CylinderGeometry(0.22, 0.32, 3, 6); trunkG.translate(0, 1.5, 0);
  const crownG = new THREE.IcosahedronGeometry(2.4, 1); crownG.translate(0, 4.4, 0); crownG.scale(1, 0.85, 1);
  const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: '#6b4a2f' }), n);
  const crown = new THREE.InstancedMesh(crownG, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), n);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  const greens = ['#4f7f35', '#5d8f3a', '#3f6e2c', '#6a9a45', '#557d3a'];
  this.trees.forEach(([x, z, s], i) => {
    m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, U.rand(0, 6), 0)), new THREE.Vector3(s, s * U.rand(0.9, 1.15), s));
    trunk.setMatrixAt(i, m); crown.setMatrixAt(i, m); crown.setColorAt(i, col.set(U.pick(greens)));
    this.addCircle(x, z, 0.4 * s, 'tree');
  });
  trunk.castShadow = crown.castShadow = this.quality.shadows; crown.receiveShadow = true;
  scene.add(trunk, crown);
  for (const [x, z] of this.trees) this.mapShapes.push({ t: 'tree', x, z });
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
    [0, '#070b1f', '#18223f', '#8aa0ff', 0.0, 0.32, 1],
    [5, '#0d1430', '#2a2f52', '#8aa0ff', 0.0, 0.35, 1],
    [6.2, '#3a4a7d', '#f2a46a', '#ffb070', 0.6, 0.55, 0.55],
    [8, '#5a95d6', '#e9d7b8', '#fff0d8', 2.2, 0.95, 0],
    [12, '#4b8fdc', '#e8dcc2', '#fffaf0', 2.8, 1.05, 0],
    [16.5, '#5a8fd0', '#eed6ae', '#ffe9c4', 2.4, 0.95, 0],
    [18.3, '#4a4a85', '#ff9050', '#ff9a50', 1.0, 0.65, 0.3],
    [19.3, '#1a1f45', '#5a3a5a', '#ff7a50', 0.0, 0.42, 0.85],
    [21, '#0a0f26', '#1d2545', '#8aa0ff', 0.0, 0.32, 1],
    [24, '#070b1f', '#18223f', '#8aa0ff', 0.0, 0.32, 1],
  ],
  build(scene) {
    this.uni = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uni, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform float night; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164)))*43758.5453); }
        void main(){ float y = max(vP.y, 0.0); vec3 c = mix(hor, top, pow(y, 0.55));
          float s = max(dot(vP, normalize(sunDir)), 0.0); c += vec3(1.0,0.8,0.55)*pow(s, 600.0)*2.0 + vec3(1.0,0.6,0.3)*pow(s, 8.0)*0.25*(1.0-night);
          vec3 q = floor(vP*320.0); float st = step(0.9975, h(q)) * night * smoothstep(0.05, 0.3, vP.y); c += vec3(st);
          if (vP.y < 0.0) c = hor*0.92; gl_FragColor = vec4(c, 1.0); }`
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat); this.dome.frustumCulled = false; scene.add(this.dome);
    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#8a7355', 1); scene.add(this.hemi);
    this.amb = new THREE.AmbientLight('#ffffff', 0.35); scene.add(this.amb);
    this.sun = new THREE.DirectionalLight('#fff', 2.5); scene.add(this.sun); scene.add(this.sun.target);
    scene.fog = new THREE.Fog('#e8dcc2', 90, 560);
    this.top = new THREE.Color(); this.hor = new THREE.Color(); this.sc = new THREE.Color(); this._a = new THREE.Color(); this._b = new THREE.Color();
  },
  setShadows(on, size) {
    this.sun.castShadow = on;
    if (!on) return;
    this.sun.shadow.mapSize.set(size, size); const c = this.sun.shadow.camera; c.left = -70; c.right = 70; c.top = 70; c.bottom = -70; c.near = 1; c.far = 400;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.6;
  },
  update(hour, focus) {
    const S = this.stops; let i = 0; while (i < S.length - 2 && hour >= S[i + 1][0]) i++;
    const a = S[i], b = S[i + 1], t = U.smooth(U.clamp((hour - a[0]) / (b[0] - a[0]), 0, 1));
    const mix = (ca, cb, out) => out.copy(this._a.set(ca)).lerp(this._b.set(cb), t);
    mix(a[1], b[1], this.top); mix(a[2], b[2], this.hor); mix(a[3], b[3], this.sc);
    const sunI = U.lerp(a[4], b[4], t), hemiI = U.lerp(a[5], b[5], t); this.night = U.lerp(a[6], b[6], t);
    this.uni.top.value.copy(this.top); this.uni.hor.value.copy(this.hor); this.uni.night.value = this.night;
    // sun path (east to west, south-leaning); moon light at night from above
    const ang = (hour - 6) / 12 * Math.PI, el = Math.sin(ang);
    const dir = new THREE.Vector3(Math.cos(ang) * 0.8, Math.max(el, 0.08), -0.45).normalize();
    this.uni.sunDir.value.copy(el > -0.1 ? dir : new THREE.Vector3(0.3, 1, 0.2));
    const L = el > 0.02 ? dir : new THREE.Vector3(-0.35, 0.9, 0.25).normalize();
    this.sun.position.set(focus.x + L.x * 200, L.y * 200, focus.z + L.z * 200); this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.color.copy(this.sc); this.sun.intensity = Math.max(sunI, this.night * 0.35);
    this.hemi.intensity = hemiI; this.amb.intensity = 0.15 + (1 - this.night) * 0.3; this.hemi.color.copy(this.top).lerp(this._a.set('#ffffff'), 0.5);
    this.hemi.groundColor.set(this.night > 0.5 ? '#2a2a3a' : '#8a7355');
    this.dome.position.set(focus.x, 0, focus.z);
    const scene = World.scene; scene.fog.color.copy(this.hor); scene.fog.near = 60 + (1 - this.night) * 40; scene.fog.far = 420 + (1 - this.night) * 160;
    World.mats.city.emissiveIntensity = this.night * 0.9;
    World.mats.sign.emissiveIntensity = this.night * 0.55;
    World.mats.glow.color.setScalar(0.35 + this.night * 0.9);
    World.poolMat.opacity = this.night;
  }
};
