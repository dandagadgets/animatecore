// ALI - dialog, interactions, missions (Garam Naan, Rickshaw Wala, Gali Cricket), lost kites, chai, darzi, Minar view.
'use strict';

const Dialog = {
  open: false, lines: [], i: 0, done: null, el: null,
  init() { this.el = document.getElementById('dialog'); this.el.addEventListener('click', () => this.next()); },
  show(lines, done) {
    this.lines = lines; this.i = 0; this.done = done; this.open = true; this.render(); this.el.hidden = false; Sfx.blip();
  },
  render() {
    const l = this.lines[this.i];
    this.el.querySelector('.who').textContent = l[0];
    this.el.querySelector('.ur').textContent = l[1];
    this.el.querySelector('.en').textContent = l[2] || '';
    this.el.querySelector('.who').style.background = l[3] || '';
  },
  next() {
    if (!this.open) return;
    this.i++; Sfx.blip();
    if (this.i >= this.lines.length) { this.open = false; this.closedAt = performance.now(); this.el.hidden = true; const d = this.done; this.done = null; d && d(); }
    else this.render();
  }
};

// glowing pillar of light used for mission givers and objectives
const Marker = {
  tex: null,
  make(color, h = 26, r = 1.3) {
    if (!this.tex) this.tex = Tex.pillar();
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), new THREE.MeshBasicMaterial({ color, map: this.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    m.position.y = h / 2; g.add(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.8, r * 1.15, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.16; g.add(ring);
    g.userData.ring = ring; return g;
  }
};

const NAMES = { ammi: ['Ammi', '#e6007e'], naan: ['Naanwala Rafiq', '#d7263d'], ustad: ['Ustad Bashir', '#c79200'], bilal: ['Bilal', '#00a19a'], ali: ['Ali', '#01411c'], chai: ['Chaiwala', '#00a19a'], darzi: ['Darzi Akram', '#2b59c3'], aunty: ['Aunty Shamim', '#8e2c8e'], pass: ['Savari', '#555'] };
const say = (k, ur, en) => [NAMES[k][0], ur, en, NAMES[k][1]];

const Missions = {
  active: null, done: {}, markers: {}, objective: null, scene: null,
  defs: {},
  init(scene, game) {
    this.scene = scene; this.game = game;
    const P = World.places;
    this.defs = {
      naan: { title: 'Garam Naan', color: '#ff7a2a', at: P.home, letter: 'N' },
      rickshaw: { title: 'Rickshaw Wala', color: '#ffcc00', at: P.stand, letter: 'R' },
      cricket: { title: 'Gali Cricket', color: '#14e0c8', at: P.cricket, letter: 'C' },
    };
    // mission givers
    this.ammi = Statics.add(scene, { female: true, kameez: '#ffb000', dupatta: '#00a19a', skin: '#d9a678', scale: 0.97, name: 'Ammi' }, P.home.x - 1.2, P.home.z - 0.5, 0, 'idle', [['Ali beta, idhar aao!', 'Ali dear, come here!']]);
    this.ustad = Statics.add(scene, { stache: true, kameez: '#8b6e4e', vest: '#2e2e2e', pagri: '#f4f4f0', old: true, name: 'Ustad' }, P.stand.x + 4, P.stand.z + 1.2, Math.PI, 'idle', [['Rickshaw chalao ge, Ali?', 'Want to drive a rickshaw, Ali?']]);
    this.bilal = Statics.add(scene, { kid: true, kameez: '#00a19a', name: 'Bilal' }, P.cricket.x, P.cricket.z + 1.8, Math.PI, 'idle', [['Ali bhai! Ek match ho jaye?', 'Ali bhai! How about a match?']]);
    this.kidsF = [Statics.add(scene, { kid: true, kameez: '#e8c24a' }, P.cricket.x + 6, P.cricket.z - 2.4, -1.4, 'idle'), Statics.add(scene, { kid: true, kameez: '#d65f7a' }, P.cricket.x - 9, P.cricket.z + 2.6, 1.6, 'idle')];
    const T = World.places.tandoor, D = World.places.darzi, C = World.places.dhaba;
    this.naanwala = Statics.add(scene, { stache: true, beard: true, kameez: '#f2f2ee', topi: true }, T.x - Math.sin(T.face) * 1.4, T.z - Math.cos(T.face) * 1.4, T.face, 'idle', [['Garma garam naan!', 'Piping hot naan!'], ['Tandoori naan, kulcha, roghni!', 'Tandoori naan, kulcha, roghni!']]);
    Statics.add(scene, { stache: true, kameez: '#2e3b4e', old: true }, D.x - Math.sin(D.face) * 1.4, D.z - Math.cos(D.face) * 1.4, D.face, 'idle', [['Naya jora silwa lo, Eid aa rahi hai!', 'Get a new outfit stitched, Eid is coming!']]);
    Statics.add(scene, { stache: true, kameez: '#c9c9c9', vest: '#5d4037' }, C.x, C.z - 1.6, Math.PI, 'idle', [['Doodh patti, kadak!', 'Milky tea, extra strong!'], ['Chai ho jaye?', 'Fancy a chai?']]);
    for (const [x, z] of World.dhabaSeats) Statics.add(scene, { stache: U.R() < 0.7, beard: U.R() < 0.4, topi: U.R() < 0.3 }, x, z + 0.2, U.R() < 0.5 ? Math.PI / 2 : -Math.PI / 2, 'sit', [['Siyasat ki baat na karo yaar.', "Let's not talk politics, man."], ['Chai thandi ho gayi!', 'The chai went cold!']]);
    for (const k in this.defs) { const d = this.defs[k], m = Marker.make(d.color); m.position.set(d.at.x, 0, d.at.z); scene.add(m); this.markers[k] = m; }
    this.objMarker = Marker.make('#ffe14d', 40, 2.2); this.objMarker.visible = false; scene.add(this.objMarker);
    Kites.initPickups(scene, game);
    Cricket.init(scene);
  },
  start(k) {
    const g = this.game, P = World.places;
    if (k === 'naan') Dialog.show([
      say('ammi', 'Ali beta! Ghar mein roti khatam ho gayi hai.', "Ali, my son! We're out of bread at home."),
      say('ammi', 'Anarkali ke tandoor se garam naan le aao. Jaldi!', 'Get hot naan from the tandoor in Anarkali. Quickly!'),
      say('ali', 'Ji Ammi, abhi gaya aur abhi aaya!', "Yes Ammi, I'll be right back!"),
      say('ammi', 'Bahar motorcycle khari hai, woh le jao. Aur dheere chalana!', "The motorbike's parked outside, take it. And drive slowly!"),
    ], () => { this.active = { k, stage: 'tandoor' }; this.setObjective(P.tandoor, 'Anarkali Bazaar ke tandoor tak jao', 'Go to the tandoor in Anarkali Bazaar'); });
    if (k === 'rickshaw') Dialog.show([
      say('ustad', 'Ali! Aaj mera driver chhutti pe hai.', "Ali! My driver's taken the day off."),
      say('ustad', 'Rickshaw chalao, 3 savariyan pohnchao. Kamai aadhi aadhi!', 'Drive a rickshaw and deliver 3 passengers. We split the fares!'),
      say('ali', 'Pakka, Ustad ji! Lahore ki har gali mujhe pata hai.', 'Deal, Ustad ji! I know every street in Lahore.'),
    ], () => { this.active = { k, stage: 'getin', count: 0, earned: 0 }; const r = this.nearestFree('rickshaw'); this.setObjective(r ? { x: r.x, z: r.z } : P.stand, 'Rickshaw mein baitho', 'Get in a rickshaw'); });
    if (k === 'cricket') Dialog.show([
      say('bilal', 'Ali bhai! Hamari team ko ek batsman chahiye.', 'Ali bhai! Our team needs a batsman.'),
      say('bilal', '12 gendein, 30 runs banao. Teen out, phir game khatam.', '12 balls, score 30 runs. Three outs and it is over.'),
      say('bilal', 'Aur suno: kisi ka sheesha toota to OUT. Gali ka qanoon hai!', "And listen: break someone's window and you're OUT. Street rules!"),
      say('ali', 'Chalo phir! Aaj chhakke hi chhakke!', "Let's go! Nothing but sixes today!"),
    ], () => { this.active = { k, stage: 'play' }; this.clearObjective(); Cricket.begin(g); });
  },
  nearestFree(type) {
    let best = null, bd = 1e9; const p = this.game.player;
    for (const v of Vehicles.list) if (!v.traffic && !v.occupied && v.type === type) { const d = U.dist2(v.x, v.z, p.x, p.z); if (d < bd) { bd = d; best = v; } }
    return best;
  },
  setObjective(pos, ur, en) { this.objective = { x: pos.x, z: pos.z, ur, en }; this.objMarker.visible = !Object.values(this.defs).some(d => !this.active && U.dist2(d.at.x, d.at.z, pos.x, pos.z) < 4); this.objMarker.position.set(pos.x, 0, pos.z); this.game.hud.objective(this.objective); },
  clearObjective() { this.objective = null; this.objMarker.visible = false; this.game.hud.objective(null); },
  finish(k, reward, title) {
    this.done[k] = true; this.active = null; this.clearObjective(); this.game.hud.timer(null); this.game.addMoney(reward);
    this.game.hud.toast(title || 'Mission Mukammal!', `${this.defs[k].title} · +Rs ${reward}`, this.defs[k].color); Sfx.win(); this.game.save();
  },
  // interaction candidates for the E prompt
  interactions(p) {
    const out = [];
    if (!this.active) for (const k in this.defs) { const d = this.defs[k]; out.push({ x: d.at.x, z: d.at.z, r: 3.2, label: (this.done[k] ? 'Dobara khelo: ' : 'Mission: ') + d.title, act: () => this.start(k) }); }
    const T = World.places.tandoor;
    if (this.active && this.active.k === 'naan' && this.active.stage === 'tandoor') out.push({ x: T.x, z: T.z, r: 4.5, label: 'Naan khareedo (Rs 120)', act: () => this.buyNaan(), veh: true });
    return out;
  },
  buyNaan() {
    const g = this.game, P = World.places;
    Dialog.show([
      say('naan', 'Aao Ali bhai! Chhe naan, garma garam. 120 rupay.', 'Come, Ali bhai! Six naan, piping hot. Rs 120.'),
      say('ali', 'Yeh lo. Jaldi pack kar do, Ammi intezaar kar rahi hain!', "Here you go. Pack them fast, Ammi's waiting!"),
      say('naan', 'Bhaag ke jao, naan thanday na ho jayein!', "Run, before the naan go cold!"),
    ], () => { g.addMoney(-120); this.active.stage = 'home'; this.active.timer = 150; this.active.max = 150; this.setObjective(World.places.home, 'Naan thanday honay se pehle ghar pohncho!', 'Get home before the naan go cold!'); });
  },
  // Rickshaw fares
  DESTS: [['Minar-e-Pakistan', 105, -84], ['Badshahi Masjid', -140, -146], ['Anarkali Bazaar', 105, 100], ['Delhi Gate', 40, 10], ['Lohari Gate', -50, 100], ['Canal Road', -60, 168], ['Mall Road', 220, -80], ['Liberty Chowk', 105, 202], ['Ravi kinara', 0, -215], ['Bhati Gate', -140, 10], ['Gulberg', 220, 202]],
  newFare() {
    const a = this.active, p = this.game.player, segs = World.roadSegs;
    let best = null;
    for (let i = 0; i < 40; i++) { const s = U.pick(segs), t = U.rand(0.2, 0.8), x = U.lerp(s[0], s[2], t), z = U.lerp(s[1], s[3], t), d = U.dist2(x, z, p.x, p.z); if (d > 90 && d < 280) { best = [x, z]; break; } }
    if (!best) { const s = segs[0]; best = [s[0], s[1]]; }
    const pass = Chars.make({ female: U.R() < 0.4, stache: U.R() < 0.5, beard: U.R() < 0.3 });
    pass.root.position.set(best[0], 0.12, best[1]); this.scene.add(pass.root);
    a.pass = pass; a.px = best[0]; a.pz = best[1]; a.stage = 'pickup';
    this.setObjective({ x: best[0], z: best[1] }, 'Savari utha lo (ruk ke)', 'Pick up the passenger (stop next to them)');
  },
  // per-frame
  update(dt, t) {
    const g = this.game, p = g.player, a = this.active;
    const cp = g.camera.position, fade = m => U.clamp((Math.hypot(cp.x - m.position.x, cp.z - m.position.z) - 5) / 20, 0.06, 1);
    for (const k in this.markers) { const m = this.markers[k]; m.visible = !a; m.userData.ring.rotation.z += dt; m.children[0].material.opacity = (0.7 + Math.sin(t * 3) * 0.2) * fade(m); }
    this.objMarker.userData.ring.rotation.z += dt * 2; this.objMarker.children[0].material.opacity = fade(this.objMarker);
    Kites.update(dt, t, g);
    if (!a) return;
    if (a.k === 'naan' && a.stage === 'home') {
      a.timer -= dt; g.hud.timer(Math.max(0, a.timer) / a.max, a.timer > 0 ? 'Naan garam: ' + Math.ceil(a.timer) + 's' : 'Naan thanday ho gaye!');
      if (U.dist2(p.x, p.z, World.places.home.x, World.places.home.z) < 5 && !Dialog.open) {
        g.hud.timer(null); const hot = a.timer > 0; a.stage = 'arrived';
        if (g.player.vehicle) g.exitVehicle(true);
        Dialog.show(hot ? [say('ammi', 'Shabash mera beta! Garma garam naan!', 'Well done, my son! Piping hot naan!'), say('ammi', 'Chalo, haath dho lo. Khaana lag gaya hai.', 'Go wash your hands. Dinner is served.'), say('ali', 'Ammi ke haath ka saalan, aur kya chahiye!', "Ammi's curry, what more could I want!")]
          : [say('ammi', 'Yeh to thanday ho gaye... raste mein cricket khel rahe thay?', 'These have gone cold... were you playing cricket on the way?'), say('ali', 'Nahi Ammi, traffic tha! Qasam se!', 'No Ammi, it was the traffic! I swear!')],
          () => this.finish('naan', hot ? 300 : 60, hot ? 'Ammi khush ho gayin!' : 'Naan thanday...'));
      }
    }
    if (a.k === 'rickshaw') {
      const v = p.vehicle, inR = v && v.type === 'rickshaw';
      if (a.stage === 'wait') { a.waitT -= dt; if (a.waitT <= 0) { if (a.count >= 3) this.finish('rickshaw', 250, 'Rickshaw Wala!'); else this.newFare(); } }
      else if (a.stage === 'getin') { if (inR) { this.newFare(); } else { const r = this.nearestFree('rickshaw'); if (r) this.objMarker.position.set(r.x, 0, r.z), this.objective.x = r.x, this.objective.z = r.z; } }
      else if (a.stage === 'pickup') {
        Chars.animate(a.pass, dt, 0, 'wave', t); a.pass.root.rotation.y = Math.atan2(p.x - a.px, p.z - a.pz);
        if (!inR) g.hud.hint('Rickshaw mein wapas baitho!', 'Get back in the rickshaw!');
        else if (U.dist2(v.x, v.z, a.px, a.pz) < 8 && Math.abs(v.speed) < 3) {
          // passenger boards
          this.scene.remove(a.pass.root); a.pass.root.position.set(...v.def.pass); a.pass.root.rotation.set(0, 0, 0); a.pass.root.scale.setScalar(a.pass.scale); v.group.add(a.pass.root); Chars.animate(a.pass, 0, 0, 'sit', 0);
          const others = this.DESTS.filter(d => U.dist2(d[1], d[2], v.x, v.z) > 140); const d = U.pick(others.length ? others : this.DESTS);
          a.dest = d; a.stage = 'drop'; a.t0 = t; a.dist = U.dist2(d[1], d[2], v.x, v.z); a.par = a.dist / 9 + 25; a.crashes = 0;
          Bubbles.say(vv => vv.set(v.x, 2.6, v.z), U.pick(['Bhai, ' + d[0] + ' chalo!', d[0] + ' le chalo, jaldi!', 'Assalam-o-Alaikum. ' + d[0] + ' jana hai.']), 'To ' + d[0] + ', please!', 3.5);
          this.setObjective({ x: d[1], z: d[2] }, 'Savari ko ' + d[0] + ' pohnchao', 'Take the passenger to ' + d[0]);
        }
      } else if (a.stage === 'drop') {
        const el = t - a.t0; g.hud.timer(U.clamp(1 - el / a.par, 0, 1), el < a.par ? 'Tip time: ' + Math.ceil(a.par - el) + 's' : 'Late! No tip');
        if (!inR) g.hud.hint('Rickshaw mein wapas baitho!', 'Get back in the rickshaw!');
        else if (U.dist2(v.x, v.z, a.dest[1], a.dest[2]) < 9 && Math.abs(v.speed) < 3) {
          const fare = Math.round((60 + a.dist * 0.4) / 10) * 10, fast = el < a.par && a.crashes < 2, tip = fast ? Math.round(fare * 0.5 / 10) * 10 : 0, pay = fare + tip;
          v.group.remove(a.pass.root); a.pass = null; g.hud.timer(null);
          a.count++; a.earned += pay; g.addMoney(Math.round(pay / 2)); Sfx.coin();
          Bubbles.say(vv => vv.set(v.x, 2.6, v.z), fast ? U.pick(['Waah! Kya speed hai, Formula One!', 'Itni jaldi? Kamaal!']) : a.crashes >= 2 ? 'Agli baar bus le lun ga!' : 'Shukriya bhai, Allah hafiz.', fast ? 'Wow, what speed!' : a.crashes >= 2 ? "Next time I'm taking the bus!" : 'Thanks brother, goodbye.', 3.5);
          g.hud.toast('Kiraya: Rs ' + fare + (tip ? ' + tip ' + tip : ''), 'Aapka hissa: Rs ' + Math.round(pay / 2) + ' · Savari ' + a.count + '/3', '#ffcc00');
          a.stage = 'wait'; a.waitT = a.count >= 3 ? 1.4 : 1.2;
        }
      }
    }
  },
  onCrash() { const a = this.active; if (a && a.k === 'rickshaw' && a.stage === 'drop') { a.crashes++; const v = this.game.player.vehicle; if (v) Bubbles.say(vv => vv.set(v.x, 2.6, v.z), U.pick(['Aaram se bhai! Jaan pyari hai!', 'Ya Allah! Dheere!', 'Rickshaw hai ya roller coaster?!']), U.pick(['Easy, brother! I value my life!', 'Oh God! Slow down!', 'Is this a rickshaw or a roller coaster?!']), 2.5); } }
};

// ---------- lost kites to collect (Patang Baaz) ----------
Object.assign(Kites, {
  pickups: [], found: [],
  initPickups(scene, game) {
    const spots = World.kiteSpots.map(([x, z]) => World.freeSpot(x, z, 0.8)).slice(0, 15);
    const geo = Kites.shape(); geo.scale(1.4, 1.4, 1.4);
    spots.forEach(([x, z], i) => {
      const g = new THREE.Group(), c = Kites.colors[i % Kites.colors.length];
      const k = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.35 })); k.position.y = 1.6; g.add(k);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.02), Chars.mat('#ffffff')); tail.position.y = 0.75; k.add(tail); tail.position.set(0, -1.3, 0);
      const ring = Marker.make(c, 4, 0.9); g.add(ring);
      g.position.set(x, 0, z); scene.add(g);
      this.pickups.push({ g, k, x, z, i, got: false });
    });
  },
  applySave(list) { this.found = list || []; for (const p of this.pickups) if (this.found.includes(p.i)) { p.got = true; p.g.visible = false; } },
  update(dt, t, game) {
    const p = game.player, r = p.vehicle ? 3.4 : 2.2;
    for (const k of this.pickups) {
      if (k.got) continue;
      k.k.rotation.y = t * 1.6 + k.i; k.k.position.y = 1.6 + Math.sin(t * 2 + k.i) * 0.25;
      if (U.dist2(p.x, p.z, k.x, k.z) < r) {
        k.got = true; k.g.visible = false; this.found.push(k.i); Sfx.pickup();
        const n = this.found.length, total = this.pickups.length;
        if (n >= total) { game.addMoney(1500); game.hud.toast('PATANG BAAZ!', 'Saari ' + total + ' patangein mil gayin! +Rs 1500', '#e6007e'); Sfx.win(); }
        else { game.addMoney(50); game.hud.toast('Patang mil gayi!', n + '/' + total + ' · +Rs 50', '#e6007e'); }
        game.save();
      }
    }
  }
});

// ---------- Gali cricket mini-game ----------
const Cricket = {
  on: false,
  init(scene) {
    this.scene = scene; const P = World.places.cricket;
    this.BX = P.x + 8; this.Z = P.z; // batsman x, facing -x toward the bowler
    const gb = new GeoBuilder(); // brick-stack wicket
    for (let i = 0; i < 4; i++) gb.box(0, i * 0.17, 0, 0.42, 0.16, 0.22, i % 2 ? '#a5532f' : '#b8643c');
    this.wicket = new THREE.Mesh(gb.build(), World.mats.plain); this.wicket.position.set(this.BX + 0.9, 0.05, this.Z); this.wicket.castShadow = true; scene.add(this.wicket);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshLambertMaterial({ color: '#c8f02a', emissive: '#4a5a00' })); this.ball.visible = false; scene.add(this.ball);
    this.bowler = World.places.cricket; // Bilal is the bowler (from Missions)
  },
  begin(game) {
    this.game = game; this.on = true; this.runs = 0; this.balls = 12; this.wk = 0; this.state = 'ready'; this.t = 0; this.msg = '';
    game.mode = 'cricket'; game.exitVehicle(true);
    const p = game.player; p.x = this.BX; p.z = this.Z; p.heading = -Math.PI / 2;
    this.batMesh = new THREE.Group(); this.batMesh.add(new THREE.Mesh(Chars.G.bat, Chars.mat('#d9b37a')), new THREE.Mesh(Chars.G.handle, Chars.mat('#333')));
    this.batMesh.position.set(0, -0.03, 0.03); p.model.handR.add(this.batMesh);
    this.b = Missions.bilal; this.b.p.root.visible = true; this.b.busy = true;
    this.keeper = Missions.kidsF[0]; this.keeper.x = this.BX + 5.5; this.keeper.z = this.Z - 0.6; this.keeper.base = -Math.PI / 2; this.keeper.p.root.position.set(this.keeper.x, 0, this.keeper.z);
    game.hud.cricket(this); this.next(1.2);
  },
  next(delay) { this.state = 'runup'; this.t = -delay; this.swung = -1; this.hit = false; this.ball.visible = false; this.fly = null; this.kind = 0; this.wicketFall = 0; },
  swing() {
    if (!this.on || this.swingT > 0) return;
    this.swingT = 0.28; Sfx.noise(0.12, 900, 0.8, 0.12);
    if (this.state === 'ball' && this.swung < 0) this.swung = this.game.time;
  },
  end(win) {
    const g = this.game; this.on = false; g.mode = 'play'; this.ball.visible = false; g.hud.cricket(null);
    g.player.model.handR.remove(this.batMesh); this.b.busy = false; this.b.p.root.position.set(this.b.x, 0, this.b.z);
    const k = this.keeper; k.x = World.places.cricket.x + 6; k.z = World.places.cricket.z - 2.4; k.p.root.position.set(k.x, 0, k.z); k.base = -1.4;
    Dialog.show(win ? [say('bilal', `Waah Ali bhai! ${this.runs} runs! Boom Boom Ali!`, `Wow Ali bhai! ${this.runs} runs! Boom Boom Ali!`), say('bilal', 'Yeh lo, team ki taraf se inaam!', "Here's a prize from the team!")]
      : [say('bilal', `Sirf ${this.runs} runs... koi baat nahi, kal phir khelenge!`, `Only ${this.runs} runs... never mind, we'll play again tomorrow!`)],
      () => { if (win) Missions.finish('cricket', 400, 'Gali ka Hero!'); else { Missions.active = null; Missions.done.cricket = Missions.done.cricket || false; } });
  },
  update(dt) {
    if (!this.on) return;
    const g = this.game, now = g.time, b = this.b, BX = this.BX, Z = this.Z;
    this.t += dt; this.swingT = Math.max(0, (this.swingT || 0) - dt);
    const p = g.player.model;
    // batting pose
    p.armL.rotation.set(0, 0, 0); p.armR.rotation.set(0, 0, 0); p.legL.rotation.set(0, 0, 0); p.legR.rotation.set(0, 0, 0); p.body.rotation.set(0, 0, 0); p.body.position.set(0, -0.04, 0);
    p.torso.rotation.set(0.12, 0, 0); p.foreL.rotation.set(-0.5, 0, 0); p.foreR.rotation.set(-0.5, 0, 0); p.shinL.rotation.set(0.25, 0, 0); p.shinR.rotation.set(0.3, 0, 0); p.head.rotation.set(0, 0.35, 0);
    const sw = this.swingT > 0 ? 1 - this.swingT / 0.28 : 0;
    p.armR.rotation.x = -2.3 + sw * 3.2; p.armR.rotation.z = -0.3; p.armL.rotation.x = -2.0 + sw * 2.8; p.armL.rotation.z = 0.5;
    p.torso.rotation.y = -0.5 + sw * 1.1; p.legL.rotation.x = -0.25; p.legR.rotation.x = 0.2;
    const RX0 = BX - 17, RX = BX - 12; // run-up start and release point
    if (this.state === 'runup') {
      const k = U.clamp(this.t / 1.3, 0, 1);
      b.x = U.lerp(RX0, RX, k); b.z = Z; b.heading = Math.PI / 2; b.p.root.position.set(b.x, 0, b.z); b.p.root.rotation.y = Math.PI / 2;
      Chars.animate(b.p, dt, this.t > 0 ? 6 : 0, 'walk', now);
      if (this.t >= 1.3) { // release
        const sp = U.rand(11, 15) + (12 - this.balls) * 0.3, D = BX - 0.5 - RX;
        this.T = D / sp; this.v = sp; this.line = U.rand(-0.4, 0.4); this.bounceX = BX - U.rand(2.2, 6); this.relT = now;
        this.tb = (this.bounceX - RX) / sp; this.vy0 = (0.05 - 2.0 + 0.5 * 9.8 * this.tb * this.tb) / this.tb;
        this.state = 'ball'; this.ball.visible = true; b.p.armR.rotation.x = -2.8;
      }
    } else if (this.state === 'ball') {
      const tt = now - this.relT; let x = RX + this.v * tt, y, z = Z + this.line * U.clamp(tt / this.T, 0, 1);
      if (tt < this.tb) y = 2.0 + this.vy0 * tt - 4.9 * tt * tt; else { const vyb = -(this.vy0 - 9.8 * this.tb) * 0.55, u = tt - this.tb; y = 0.05 + vyb * u - 4.9 * u * u; }
      this.ball.position.set(x, Math.max(0.05, y), z);
      if (this.swung > 0 && !this.hit) {
        const dt2 = this.swung - (this.relT + this.T), q = Math.abs(dt2);
        if (q < 0.17) {
          this.hit = true; Sfx.bat();
          const ang = U.clamp(dt2 * 5, -0.9, 0.9) + U.rand(-0.15, 0.15);
          let kind = q < 0.05 ? 6 : q < 0.1 ? 4 : U.R() < 0.6 ? 1 : 2;
          this.fly = { x: BX - 0.5, y: 0.8, z, vx: -Math.cos(ang) * (kind === 6 ? 24 : kind === 4 ? 26 : 11), vz: Math.sin(ang) * (kind === 6 ? 24 : kind === 4 ? 26 : 11), vy: kind === 6 ? 15 : kind === 4 ? 2.5 : 3 };
          this.kind = kind; this.state = 'fly'; this.t = 0;
        }
      }
      if (this.state === 'ball' && x >= BX + 0.7) { // passed the batsman
        if (Math.abs(this.line) < 0.24) { this.result('OUT!', 'Bowled! Eentein gir gayin', 0, true); this.wicketFall = 1; Sfx.crash(); }
        else this.result('Dot ball', 'Khaali gend', 0, false);
      }
    } else if (this.state === 'fly') {
      const f = this.fly; f.vy -= 9.8 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      if (f.z < Z - 4.2 || f.z > Z + 4.2) { if (f.y < 9) { f.vz *= -0.6; f.z = U.clamp(f.z, Z - 4.2, Z + 4.2); f.vx *= 0.8; } }
      if (f.y < 0.1) { f.y = 0.1; f.vy = -f.vy * 0.45; f.vx *= 0.75; f.vz *= 0.75; }
      this.ball.position.set(f.x, f.y, f.z);
      if (this.t > (this.kind === 6 ? 1.0 : 0.7) && !this.scored) {
        this.scored = true;
        if (this.kind === 6 && U.R() < 0.16) {
          Sfx.glass(); const w = U.pick(World.windowSpots);
          Bubbles.say(v => v.set(w[0], w[1] + 1.4, w[2]), 'Kis ne toda mera sheesha?!', 'Who broke my window?!', 3.5);
          Bubbles.say(v => v.set(b.x, 1.6, b.z), 'Bhaago!!', 'Run!!', 2.5);
          this.result('OUT!', 'Sheesha toot gaya! Gali ka qanoon', 0, true);
        } else if (this.kind === 6) { Sfx.cheer(); this.result('CHHAKKA!', 'Chhat ke upar se! +6', 6, false); }
        else if (this.kind === 4) { Sfx.cheer(); this.result('CHAUKA!', 'Deewar se lagi! +4', 4, false); }
        else this.result(this.kind + (this.kind === 1 ? ' run' : ' runs'), 'Bhaago bhaago!', this.kind, false);
      }
    } else if (this.state === 'result') {
      if (this.wicketFall > 0) { this.wicketFall -= dt; this.wicket.rotation.z = (1 - this.wicketFall) * 1.4; }
      if (this.t > 2.2) {
        this.wicket.rotation.z = 0; this.scored = false;
        if (this.runs >= 30) return this.end(true);
        if (this.balls <= 0 || this.wk >= 3) return this.end(false);
        this.next(0.4);
      }
    }
    if (this.state !== 'runup') { b.p.root.position.set(b.x, 0, b.z); Chars.animate(b.p, dt, 0, this.state === 'result' && this.lastRuns >= 4 ? 'wave' : 'idle', now); b.p.root.rotation.y = Math.PI / 2; }
    this.keeper.p.root.rotation.y = -Math.PI / 2;
  },
  result(big, small, runs, out) {
    this.state = 'result'; this.t = 0; this.balls--; this.runs += runs; this.lastRuns = runs; if (out) this.wk++;
    this.game.hud.cricketMsg(big, small); this.game.hud.cricket(this);
  },
  camera(cam) {
    const BX = this.BX, Z = this.Z;
    if (this.state === 'fly' || (this.state === 'result' && this.fly && this.kind && !this.wicketFall)) {
      const f = this.fly, tx = f ? f.x : BX, ty = f ? f.y : 1, tz = f ? f.z : Z;
      cam.position.lerp(new THREE.Vector3(BX + 3, 3 + Math.min(ty, 14) * 0.4, Z + 1.5), 0.1); cam.lookAt(tx, ty, tz);
    } else { cam.position.lerp(new THREE.Vector3(BX + 3.6, 2.3, Z + 0.9), 0.15); cam.lookAt(BX - 14, 1.0, Z); }
  }
};
