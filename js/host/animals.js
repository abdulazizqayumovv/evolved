// Boars and bears go for anybody who comes too close, player or bot, and for whoever hurt them. Hens and roosters run away,
// seagulls fly off but snatch light things out of hands, fish live in the sea, the river and the lakes.
// Nobody who stands on a rock, a barrel, a car or a floor can be reached by them.
import * as D from '../shared/defs.js';
const { ANIMALS, WORLD } = D;

const spot = (sim, test, fresh, tries = 400) => {
  for (let i = 0; i < tries; i++) {
    const inner = fresh && i % 2 === 0 ? WORLD * .72 : WORLD * .94, x = (sim.rand() - .5) * inner, z = (sim.rand() - .5) * inner, y = sim.w.h(x, z);
    if (test(x, y, z) && (!fresh || i % 3 === 2 || i > tries * .7 || sim.w.fresh(x, z)) && !sim.players.some(p => Math.hypot(p.x - x, p.z - z) < 30)) return [x, y, z];
  }
};
const fits = {
  boar: (w) => (x, y, z) => y > 2.5 && y < 18 && w.slope(x, z) < .6,
  bear: (w) => (x, y, z) => y > 6 && y < 28 && w.slope(x, z) < .7,
  horse: (w) => (x, y, z) => y > 2.2 && y < 16 && w.slope(x, z) < .35 && !w.nodesNear(x, z, 2).length,
  chicken: (w) => (x, y, z) => y > 1.8 && y < 14 && w.slope(x, z) < .6,
  rooster: (w) => (x, y, z) => y > 1.8 && y < 14 && w.slope(x, z) < .6,
  gull: () => (x, y) => y > .3 && y < 2.4,
  sardine: () => (x, y) => y < -1 && y > -3.5,
  salmon: () => (x, y) => y < -1.5 && y > -6,
  tuna: () => (x, y) => y < -2.6 && y > -9,
};

export function newAnimal(sim, k, x, y, z) {
  const d = ANIMALS[k], a = { id: sim.id(), k, x, y, z, vx: 0, vy: 0, vz: 0, ground: true, yaw: sim.rand() * 6.28, hp: d.hp, dead: false, think: sim.rand() * 3, go: false, hist: [], angry: null, angryTill: 0, scared: 0, cd: 0, air: false, home: [x, y, z], carry: 0, ...d.ride && { coat: 1 + Math.floor(sim.rand() * 5), rider: 0, kept: false } };
  sim.animals.set(a.id, a); return a;
}
export function spawnAnimals(sim, only) {
  for (const [k, d] of Object.entries(ANIMALS)) {
    if (only && k !== only) continue;
    if (only && [...sim.animals.values()].filter(a => a.k === k && !a.dead && !a.kept).length >= d.n) continue; // released birds count too
    let herd = null;
    for (let i = 0; i < (only ? 1 : d.n); i++) {
      const ok = (x, y, z) => fits[k](sim.w)(x, y, z) && !sim.w.near(x, z, 2).length && !sim.w.blocked(x, z, 1.5); let p = null;
      const band = d.school ?? (d.ride ? 4 : 0), wide = d.swim ? 7 : 18;
      if (band && herd && i % band) for (let j = 0; j < 30 && !p; j++) { const x = herd[0] + (sim.rand() - .5) * wide, z = herd[2] + (sim.rand() - .5) * wide, y = sim.w.h(x, z); if (ok(x, y, z)) p = [x, y, z]; } // close to the others: herds, and fish in schools
      p ??= spot(sim, ok, d.swim); if (!p) continue; herd = p;
      newAnimal(sim, k, p[0], d.swim ? Math.max(p[1] + .4, -1.1 - sim.rand()) : p[1], p[2]);
    }
  }
}

const perched = (w, t, a) => { const g = w.ground(t.x, t.z, t.y, .12); return g - w.h(t.x, t.z) > .5 && t.y - w.h(a.x, a.z) > .5; }; // has something under the feet that lifts them off the ground
const turn = (a, want, max) => { let d = (want - a.yaw) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; a.yaw += Math.max(-max, Math.min(max, d)); return Math.abs(d); };
const face = (a, x, z) => Math.atan2(-(x - a.x), -(z - a.z));

export function updateAnimal(sim, a, dt) {
  const d = ANIMALS[a.k], w = sim.w;
  if (a.dead) { // land animals drop, fish float up
    if (d.swim) a.y = Math.min(-.12, a.y + dt * .7); else { const g = Math.max(w.h(a.x, a.z), -.15); a.vy -= 16 * dt; a.y = Math.max(g, a.y + a.vy * dt); if (a.y === g) a.vy = 0; }
    a.air = false; return;
  }
  if (a.rider) { // goes where its rider goes
    const p = sim.actors.get(a.rider); if (p?.horse === a.id && p.hp > 0) { a.x = p.x; a.y = p.y; a.z = p.z; a.yaw = p.heading; a.air = !!(p.flags & 4); a.vx = a.vy = a.vz = 0; a.angry = null; a.scared = 0; a.home = [a.x, a.y, a.z]; return; } a.rider = 0;
  }
  if (d.ride && a.hp < d.hp) a.hp = Math.min(d.hp, a.hp + dt * .25);
  // animals nobody can see are updated only now and then
  if ((sim.tickNo + a.id) % 4 === 0) { a.seen = sim.players.some(p => Math.hypot(p.x - a.x, p.z - a.z) < 110); a.danger = nearest(sim, a); if (d.near && !a.angry && a.seen) provoked(sim, a, d); }
  if (!a.seen && !a.angry && (sim.tickNo + a.id) % 4) return;
  if (!a.seen && !a.angry) dt *= 4;
  if (d.fly) return gull(sim, a, d, dt);
  let speed = 0, want = a.yaw;
  if (a.angry) {
    const t = a.angry, far = Math.hypot(t.x - a.x, t.z - a.z);
    if (!d.fights || t.hp <= 0 || t.dead || !sim.actors.has(t.id) || sim.now > a.angryTill || far > (a.hurtBy ? 45 : 24) || (t.conn === null) || w.h(t.x, t.z) < -1.4 || Math.abs(t.y - a.y) > 4) { a.angry = null; a.think = 0; a.calm = sim.now + 4; }
    else {
      const up = perched(w, t, a); want = face(a, t.x, t.z); speed = far > d.reach * .7 ? d.run : 0;
      if (up && far < d.reach + 2.2) { want += (a.id % 2 ? 1 : -1) * (far < d.reach + .8 ? 1.9 : 1.35); speed = d.walk * 1.7; } // walks around it and waits a while
      if (!up && far < d.reach && Math.abs(t.y - a.y) < 1.8 && sim.now > a.cd && w.clear(a.x, a.y + d.h * .7, a.z, t.x, t.y + 1, t.z)) { a.cd = sim.now + d.cd; sim.around(a.x, a.z, { t: 'swing', id: a.id }, 60); sim.hurt(t, d.dmg * (.85 + sim.rand() * .3), a, d.name); a.angryTill = Math.max(a.angryTill, sim.now + 8); }
    }
  }
  if (!a.angry) {
    const run = a.scared > sim.now ? a.from : !d.fights && !d.ride && a.danger && sim.now > (a.tame ?? 0) && a.danger.d < (d.swim ? 3.2 : 5) ? a.danger.a : null;
    if (run && !d.fights) { want = face(a, run.x, run.z) + Math.PI + Math.sin(sim.now * 2 + a.id) * .5; speed = d.run * (d.swim ? .85 : 1); }
    else {
      a.think -= dt;
      if (a.think <= 0) { a.go = sim.rand() < (d.swim ? .9 : .55); a.think = 2 + sim.rand() * 5; a.dir = Math.hypot(a.x - a.home[0], a.z - a.home[2]) > (a.kept ? 6 : d.ride ? 22 : 35) ? face(a, a.home[0], a.home[2]) : sim.rand() * 6.28; }
      if (a.go) { speed = d.walk; want = a.dir ?? a.yaw; }
    }
  }
  turn(a, want, dt * (speed > d.walk ? 6 : 2.5));
  a.vx = -Math.sin(a.yaw) * speed; a.vz = -Math.cos(a.yaw) * speed;
  // keep land animals dry and fish wet
  const ax = a.x - Math.sin(a.yaw) * 1.4, az = a.z - Math.cos(a.yaw) * 1.4, ah = w.h(ax, az);
  if (d.swim) {
    if (ah > (a.k === 'sardine' ? -.75 : -1)) { a.vx = a.vz = 0; a.yaw += dt * 5; a.dir = a.yaw + 1.5; }
    a.x += a.vx * dt; a.z += a.vz * dt;
    const want2 = Math.max(w.h(a.x, a.z) + .3, -1.1 - .5 * Math.sin(sim.now * .3 + a.id)); a.y += (Math.min(want2, -.35) - a.y) * Math.min(1, dt * 2);
    if (Math.max(Math.abs(a.x), Math.abs(a.z)) > WORLD * .47) a.dir = face(a, a.home[0], a.home[2]);
    return;
  }
  if (ah < .35 && !a.angry) { a.vx = a.vz = 0; a.yaw += dt * 5; a.dir = a.yaw + 1.5; }
  const hit = w.move(a, dt, false, d.r * .8, d.h);
  if (hit && speed) { if (a.angry) { if (a.ground && !perched(w, a.angry, a)) a.vy = 4.5; a.yaw += (a.id % 2 ? 1 : -1) * dt * 9; } else { a.dir = a.yaw + (a.id % 2 ? 1.3 : -1.3); a.yaw += (a.id % 2 ? 1 : -1) * dt * 4; } }
  if (a.y < -.8) a.y = -.8;
}

// Too close: a boar or bear attacks on its own, players and bots alike. Somebody who has just woken up gets a moment.
function provoked(sim, a, d) {
  if (sim.now < (a.calm ?? 0)) return;
  for (const p of sim.actors.values()) if (p.hp > 0 && !p.sleep && sim.now - p.fresh > 12 && Math.hypot(p.x - a.x, p.z - a.z) < d.near && Math.abs(p.y - a.y) < 3 && sim.w.h(p.x, p.z) > -1 && !perched(sim.w, p, a) && sim.w.clear(a.x, a.y + d.h, a.z, p.x, p.y + 1.2, p.z)) {
    a.angry = p; a.hurtBy = false; a.angryTill = sim.now + 10; a.cd = Math.max(a.cd, sim.now + .7); sim.around(a.x, a.z, { t: 'growl', id: a.id }, 60); return;
  }
}
function nearest(sim, a) {
  let d = 14, who = null;
  for (const p of sim.actors.values()) if (p.hp > 0 && !p.sleep) { const q = Math.hypot(p.x - a.x, p.z - a.z); if (q < d) { d = q; who = p; } }
  return who && { a: who, d };
}

function gull(sim, a, d, dt) {
  const w = sim.w, g = Math.max(w.h(a.x, a.z), 0);
  a.think -= dt;
  if (a.steal) return snatch(sim, a, d, dt);
  if ((sim.tickNo + a.id) % 20 === 0 && !a.carry && a.scared < sim.now && a.seen) for (const p of sim.players) { // anything tasty in a hand nearby?
    const s = sim.held(p); if (p.hp > 0 && s && D.isLight(s.id) && sim.now > (p.gullAt ?? 0) && sim.now - p.fresh > 15 && Math.hypot(p.x - a.x, p.z - a.z) < 34 && !w.sheltered(p) && sim.rand() < .3) { a.steal = p; a.air = true; a.giveUp = sim.now + 9; p.gullAt = sim.now + 45; sim.around(a.x, a.z, { t: 'growl', id: a.id }, 60); return; }
  }
  if (a.carry && sim.now > a.eatAt) a.carry = 0;
  if (!a.air) {
    a.y = g; a.vx = a.vz = 0;
    if ((a.danger && a.danger.d < 7) || a.scared > sim.now || a.think <= 0) { a.air = true; a.think = 12 + sim.rand() * 22; a.high = 6 + sim.rand() * 9; a.spin = sim.rand() < .5 ? -1 : 1; a.scared = 0; }
    else if (sim.rand() < dt * .4) a.yaw = sim.rand() * 6.28;
    return;
  }
  const away = Math.hypot(a.x - a.home[0], a.z - a.home[2]), land = a.think < 0;
  if (away > (land ? 6 : 30)) turn(a, face(a, a.home[0], a.home[2]), dt * (land ? 2.5 : 1.2)); else a.yaw += (a.spin ?? 1) * dt * .45;
  const sp = land && away < 12 ? 4 : d.run; a.vx = -Math.sin(a.yaw) * sp; a.vz = -Math.cos(a.yaw) * sp;
  a.x += a.vx * dt; a.z += a.vz * dt;
  const aim = land && away < 25 ? g : g + (a.high ?? 9); a.y = Math.max(a.y + Math.max(-3 * dt, Math.min(3.2 * dt, aim - a.y)), Math.max(w.h(a.x, a.z), 0) + (land ? 0 : 1)); // up and over the hills
  if (land && a.y - g < .25 && w.h(a.x, a.z) > .2) { a.air = false; a.think = 8 + sim.rand() * 20; }
  if (a.think < -40) a.think = 10;
}
function snatch(sim, a, d, dt) { // dives at the hand, grabs one thing and flies off with it
  const p = a.steal, s = p.hp > 0 && p.conn && sim.held(p), off = () => { a.steal = null; a.think = 14 + sim.rand() * 12; a.high = 11 + sim.rand() * 6; a.spin = sim.rand() < .5 ? -1 : 1; };
  if (!s || !D.isLight(s.id) || sim.now > a.giveUp || a.scared > sim.now) return off();
  const far = Math.hypot(p.x - a.x, p.z - a.z), y = p.y + 1.25; a.yaw = face(a, p.x, p.z); a.vx = -Math.sin(a.yaw) * 10.5; a.vz = -Math.cos(a.yaw) * 10.5;
  a.x += a.vx * dt; a.z += a.vz * dt; a.y += Math.max(-9 * dt, Math.min(6 * dt, y + Math.min(5, far * .3) - a.y)); a.y = Math.max(a.y, sim.w.h(a.x, a.z) + .2);
  if (far < 1.1 && Math.abs(a.y - y) < 1.2) {
    a.carry = s.id; a.eatAt = sim.now + 25; if (--s.n <= 0) p.inv[p.sel] = null; p.eat = 0; p.gullAt = sim.now + 100; sim.sendInv(p);
    sim.toast(p, `A seagull stole your ${D.ITEMS[a.carry].name.toLowerCase()}!`); off();
  }
}
