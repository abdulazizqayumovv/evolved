// Bots roam the island with whatever they were born with. They gather and hunt, and attack any player they catch sight of.
// How good they are is set in BOT (defs.js) so that a real player with equal gear wins.
import * as D from '../shared/defs.js';
const { ITEMS, SLOTS, BOT, BOT_TIERS, BOT_NAMES, SPRINT, WALK } = D;

const pick = (sim, l) => l[Math.floor(sim.rand() * l.length)];
const R = (sim, a, b) => a + Math.floor(sim.rand() * (b - a + 1));

export function newBot(sim, first) {
  const used = new Set([...sim.actors.values()].map(a => a.name)), free = BOT_NAMES.filter(n => !used.has(n));
  const b = sim.makeActor(true, free.length ? pick(sim, free) : 'Wanderer' + sim.id() % 100);
  b.look = D.randomLook(sim.rand); b.pid = 0;
  dress(sim, b); place(sim, b); sim.actors.set(b.id, b);
  if (!first) sim.metaChanged(b);
  return b;
}
// Somewhere on the island, out of the players' way if it can be
function place(sim, b) { for (let i = 0; i < 25; i++) { sim.placeRandom(b); if (!sim.players.some(p => Math.hypot(p.x - b.x, p.z - b.z) < 70)) return; } }

// Born with random gear: a tier by chance (BOT.odds), its weapon, some of its armour, and a few things in its pockets
export function dress(sim, b) {
  let r = sim.rand(), t = 0; while (t < 4 && (r -= BOT.odds[t]) > 0) t++;
  const T = BOT_TIERS[b.tier = t];
  b.hp = D.HP_MAX; b.inv.fill(null); for (const s of SLOTS) b.eq[s] = null; b.stock = {};
  b.weapon = D.makeSlot(pick(sim, T.w)); b.tool = D.makeSlot(t > 2 ? 'iron_hatchet' : t ? 'stone_hatchet' : 'rock'); b.knife = D.makeSlot(t > 2 ? 'iron_spear' : t ? 'spear' : 'rock');
  if (b.weapon.a !== undefined) b.weapon.a = 1;
  b.inv[0] = b.weapon; b.inv[1] = b.tool; b.inv[2] = b.knife; b.inv[3] = D.makeSlot('cooked_boar', 3); b.inv[5] = D.makeSlot(t > 2 ? 'iron_pickaxe' : t ? 'stone_pickaxe' : 'rock'); b.sel = 1;
  for (const id of T.eq) if (sim.rand() < BOT.wear) b.eq[ITEMS[id].slot] = D.makeSlot(id);
  let i = 6; for (const [id, lo, hi, p, from = 0] of BOT.pockets) if (t >= from && sim.rand() < p && i < b.inv.length) b.inv[i++] = D.makeSlot(id, R(sim, lo, hi));
  Object.assign(b, { enemy: null, job: null, thinkAt: 0, lookAt: 0, stuck: 0, brave: sim.rand(), ready: 0, side: sim.rand() < .5 ? -1 : 1, snack: 2 });
}
// What it drops: its pockets, what it has gathered, and now and then its weapon or a piece of armour, worn
export function botLoot(sim, b) {
  const l = b.inv.slice(6).filter(Boolean).map(s => ({ ...s }));
  for (const [id, n] of Object.entries(b.stock ?? {})) { const k = Math.floor(Math.min(n, 120)); if (k > 0 && ITEMS[id]) { const q = l.find(s => s.id === id); if (q) q.n = Math.min(ITEMS[id].stack ?? 999, q.n + k); else l.push(D.makeSlot(id, k)); } }
  for (const s of [b.weapon, ...SLOTS.map(k => b.eq[k])]) if (s && s.id !== 'rock' && sim.rand() < (ITEMS[s.id].kind === 'gun' ? .15 : .45)) { const q = { ...s }; if (q.d) q.d = Math.ceil(q.d * (.25 + sim.rand() * .4)); l.push(q); }
  return l;
}

// The nearest dry place, looked for once in a while
function shore(sim, b) {
  if (sim.now < (b.landAt ?? 0)) return b.land; b.landAt = sim.now + 1.5; b.land = null;
  for (let R = 2; R < 260; R += R < 40 ? 2 : 6) for (let i = 0; i < 24; i++) { const a = i * .2618, x = b.x + Math.sin(a) * R, z = b.z + Math.cos(a) * R; if (sim.w.h(x, z) > .45 && !sim.w.blocked(x, z, .5)) return b.land = { x, z }; }
}
const uphill = (sim, b) => { let best = 0, top = -1e9; for (let i = 0; i < 12; i++) { const a = i * .5236, h = sim.w.h(b.x - Math.sin(a) * 2.5, b.z - Math.cos(a) * 2.5); if (h > top) { top = h; best = a; } } return best; };
const dry = (sim, b, q) => { const l = Math.hypot(q.x - b.x, q.z - b.z), n = Math.ceil(l / 2.5); for (let i = 1; i < n; i++) if (sim.w.h(b.x + (q.x - b.x) * i / n, b.z + (q.z - b.z) * i / n) < .15) return false; return true; }; // no water on the way there

const alive = t => t && t.hp > 0 && !t.dead && t.conn !== null;
export function updateBot(sim, b, dt) {
  if (b.hp <= 0) {
    if (sim.now - b.deadAt > 9) { dress(sim, b); b.fresh = sim.now; b.vx = b.vz = b.vy = 0; b.hist.length = 0; place(sim, b); sim.metaChanged(b); }
    return;
  }
  if (sim.now >= b.thinkAt) { b.thinkAt = sim.now + .2 + sim.rand() * .1; think(sim, b); if (getOn(sim, b)) return; lookAhead(sim, b); }
  const j = b.job; let speed = 0, yaw = b.yaw; b.pitch *= .8;
  if (j) {
    const t = j.who ?? j, dx = t.x - b.x, dz = t.z - b.z, far = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz);
    if (j.k === 'fight') [speed, yaw] = fight(sim, b, t, far, to);
    else if (j.k === 'flee') { yaw = to + Math.PI + Math.sin(sim.now) * .4; speed = SPRINT * .93; }
    else if (far > j.near) { yaw = to; speed = j.k === 'hunt' ? SPRINT * .95 : far > 14 ? SPRINT * .8 : WALK; }
    else if (j.k === 'node' || j.k === 'hunt') {
      yaw = to; b.sel = j.k === 'hunt' ? 2 : D.NODES[t.t].g === 1 ? 5 : 1; b.pitch = j.k === 'hunt' ? Math.atan2(t.y + .4 - b.y - D.EYE, Math.max(.4, far)) : -.35;
      if (sim.now > b.ready && Math.abs(diff(b.yaw, yaw)) < .4) { b.ready = sim.now + 1.1 + sim.rand() * .3; sim.attack(b, yaw, b.pitch); }
    }
  }
  b.yaw += Math.max(-7 * dt, Math.min(7 * dt, diff(b.yaw, yaw)));
  speed *= D.slowOf(b.eq);
  const dir = b.walk ?? b.yaw; b.walk = null;
  let vx = -Math.sin(dir) * speed, vz = -Math.cos(dir) * speed;
  const bed = sim.w.h(b.x, b.z), wet = bed < -.3 && b.y < -.15, deep = wet && bed < -1.05 && b.y < -.9;
  if (wet) { // fell into the water: straight to the nearest bank, wading or swimming
    b.wet = (b.wet ?? 0) + dt; if (j && j.k !== 'fight') b.job = null; const q = shore(sim, b), c = q ? Math.atan2(b.x - q.x, b.z - q.z) : uphill(sim, b); speed = deep ? D.SWIM * .9 : WALK * .75; vx = -Math.sin(c) * speed; vz = -Math.cos(c) * speed; b.yaw += Math.max(-5 * dt, Math.min(5 * dt, diff(b.yaw, c)));
    if (b.wet > 25 && !sim.players.some(p => Math.hypot(p.x - b.x, p.z - b.z) < (b.wet > 60 ? 25 : 90))) { b.wet = 0; b.hist.length = 0; b.vx = b.vy = b.vz = 0; return place(sim, b); } // no way out and nobody is looking
  } else {
    b.wet = 0; if (speed && sim.w.h(b.x + vx * .35, b.z + vz * .35) < .25) { const c = uphill(sim, b); vx = -Math.sin(c) * speed; vz = -Math.cos(c) * speed; b.around = 0; if (j && j.k !== 'fight' && !j.out) b.job = null; } // never into the sea, a river or a lake
  }
  if (sim.now < b.around) { const c = Math.cos(b.side * (b.bend ?? 1.25)), s = Math.sin(b.side * (b.bend ?? 1.25)), X = vx * c - vz * s, Z = vx * s + vz * c; if (wet || sim.w.h(b.x + X * .35, b.z + Z * .35) > .15) [vx, vz] = [X, Z]; }
  if (speed && !wet && !b.slide && sim.now >= b.around && b.y - bed < .3 && sim.w.steep(b.x + vx * .3, b.z + vz * .3)) { b.bend = 1.35; b.around = sim.now + .6; if (sim.now - (b.cliffAt ?? -9) < 1.4) b.side = -b.side; b.cliffAt = sim.now; if (j && j.k !== 'fight' && !j.out && sim.rand() < .2) { if (j.k === 'node') b.skip = j.who; b.job = null; } } // a steep slope ahead: along it, not over it
  if (b.slide) { const q = sim.w.steep(b.x, b.z); if (q) { vx = -q[0] * 4 + vx * .2; vz = -q[1] * 4 + vz * .2; } }
  b.vx = vx; b.vz = vz; if (deep) b.vy = Math.max(-2, Math.min(2, (-1.36 - b.y) * 2.2));
  const ox = b.x, oz = b.z, hit = sim.w.move(b, dt, deep); if (b.fell < -10) { sim.land(b, b.fell * b.fell / 2 / D.GRAVITY); if (b.hp <= 0) return; } b.fell = 0;
  if (speed && hit) { // walk around whatever is in the way
    b.stuck += dt; if (b.stuck > .25) { b.stuck = 0; b.side = sim.rand() < .7 ? b.side : -b.side; b.bend = 1.25; b.around = sim.now + .5 + sim.rand() * .6; if (b.ground && sim.rand() < .4) b.vy = D.JUMP; }
    if (Math.hypot(b.x - ox, b.z - oz) < speed * dt * .2) b.jam = (b.jam ?? 0) + dt; if (b.jam > 2.5) { b.jam = 0; if (b.job?.k === 'node') b.skip = b.job.who; b.job = null; b.thinkAt = sim.now + .4; }
  } else b.jam = Math.max(0, (b.jam ?? 0) - dt);
  b.flags = (speed > .3 ? (speed > WALK + .5 ? 3 : 1) : 0) | (b.ground || b.slide || deep ? 0 : 4); // 4: in the air
}
// Is a player near enough to see it vanish or appear at q? hard: only a clear view counts
const watched = (sim, q, hard = false) => sim.players.some(p => { const d = Math.hypot(p.x - q.x, p.z - q.z); return d < 90 && (!hard || d < 12 || sim.w.clear(p.x, p.y + 1.5, p.z, q.x, (q.y ?? sim.w.h(q.x, q.z)) + 1.2, q.z)); });
// Somebody who has not got anywhere for a while (a bank, a cliff, a corner between rocks) looks around for a clear way and walks it
function getOn(sim, b) {
  const j = b.job, t = j?.who ?? j, busy = b.eat || b.enemy || (j && j.k !== 'go' && Math.hypot(t.x - b.x, t.z - b.z) < j.near + 1.2);
  if (busy || !b.mark || Math.hypot(b.x - b.mark.x, b.z - b.mark.z) > 5) { if (!busy && b.mark) b.lostWay = 0; b.mark = { x: b.x, z: b.z, at: sim.now }; return false; }
  if (sim.now - b.mark.at < 7) return false; b.mark.at = sim.now; b.lostWay = (b.lostWay ?? 0) + 1;
  if (b.lostWay > 4 && !watched(sim, b, b.lostWay > 7)) { b.lostWay = 0; b.mark = null; b.job = null; b.hist.length = 0; b.vx = b.vy = b.vz = 0; place(sim, b); return true; } // nobody is looking
  let best = null, far = 0; for (let i = 0, a = sim.rand() * 6.28; i < 20; i++, a += .31416) {
    const dx = Math.sin(a), dz = Math.cos(a); let n = 1; for (; n < 18; n++) { const x = b.x + dx * n, z = b.z + dz * n; if (sim.w.h(x, z) < .5 || (n > 1 && (sim.w.steep(x, z) || sim.w.blocked(x, z, .4)))) break; } if (n * (.8 + sim.rand() * .4) > far) { far = n; best = { x: b.x + dx * (n - 1), z: b.z + dz * (n - 1) }; }
  }
  if (best && far > 3) { b.job = { k: 'go', ...best, near: 1, till: sim.now + 7, out: true }; b.around = 0; } return false;
}
// Sees a tree or a rock in the way in time and bends around it on the shorter side
function lookAhead(sim, b) {
  const v = Math.hypot(b.vx, b.vz); if (v < 1.5 || sim.now < b.around) return; const dx = b.vx / v, dz = b.vz / v, q = sim.w.ray(b.x, b.y + .7, b.z, dx, 0, dz, 2.8);
  if (q?.type !== 'node' || q.ref === b.job?.who) return; b.side = dx * (q.ref.z - b.z) - dz * (q.ref.x - b.x) > 0 ? -1 : 1; b.bend = .8; b.around = sim.now + .4;
}
const nearest = (sim, b, l) => { let n = null, d = 1e9; for (const q of l) { const k = Math.hypot(q.x - b.x, q.z - b.z) + sim.rand() * 7; if (q !== b.skip && k < d) { d = k; n = q; } } return n; }; // not always the very same one
const diff = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };

// The nearest player it can see: in front of it (or very close), in the open, not just born, and not already hunted by BOT.pack others
function sighted(sim, b) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw); let best = null, d = BOT.sight;
  for (const p of sim.players) {
    if (!alive(p) || p.noclip || sim.now - p.fresh < BOT.grace) continue;
    const dx = p.x - b.x, dz = p.z - b.z, far = Math.hypot(dx, dz); if (far > d || Math.abs(p.y - b.y) > 12) continue;
    if (far > 6 && (dx * fx + dz * fz) / far < -.2) continue; // behind its back
    let n = 0; for (const o of sim.actors.values()) if (o.bot && o !== b && o.hp > 0 && o.enemy === p) n++; if (n >= BOT.pack) continue;
    if (!sim.w.clear(b.x, b.y + 1.5, b.z, p.x, p.y + 1.1, p.z)) continue;
    best = p; d = far;
  }
  return best;
}

function think(sim, b) {
  const calm = sim.now - b.hurtAt > 9;
  if (b.hp < 70 && calm && b.snack > 0 && !b.eat) { b.sel = 3; b.eat = sim.now + 1.4; b.snack--; b.job = null; return; }
  if (b.eat) return;
  if (!b.enemy && sim.now > b.lookAt) { b.lookAt = sim.now + .3 + sim.rand() * .3; const p = sighted(sim, b); if (p) { b.enemy = p; b.enemyAt = b.seenAt = sim.now; } }
  const e = b.enemy;
  if (e && !b.sees && b.hp < 60 && b.snack > 0 && Math.hypot(e.x - b.x, e.z - b.z) > 16) { b.sel = 3; b.eat = sim.now + 1.4; b.snack--; b.job = null; return; } // out of sight: a quick bite
  if (e && (!alive(e) || e.noclip || Math.hypot(e.x - b.x, e.z - b.z) > 55 || sim.now - Math.max(b.enemyAt ?? 0, b.seenAt ?? 0) > 9 || (e.k && !e.angry))) { b.enemy = null; b.job = null; b.lookAt = sim.now + 3; }
  if (b.enemy) {
    const t = b.enemy; if (b.job?.who !== t) { b.ready = Math.max(b.ready, sim.now + BOT.react * (.8 + sim.rand() * .6)); b.sel = 0; }
    b.sees = sim.w.clear(b.x, b.y + 1.5, b.z, t.x, t.y + 1.1, t.z); if (b.sees) b.seenAt = sim.now;
    const scared = b.hp < 28 && b.brave < .55;
    b.job = { k: scared ? 'flee' : 'fight', who: t }; return;
  }
  const j = b.job;
  if (j?.k === 'node' && j.who.alive) { if (sim.now < j.till) return; b.skip = j.who; } // cannot get there: try another one
  if (j?.k === 'hunt' && sim.animals.has(j.who.id) && sim.now < j.till) return;
  if (j?.k === 'go' && Math.hypot(j.x - b.x, j.z - b.z) > j.near && sim.now < j.till) return;
  // find something to do
  const q = sim.rand(); b.sel = 1; b.job = null;
  if (q < .45) {
    const l = sim.w.nodesNear(b.x, b.z, 30).filter(n => D.isTree(n.t) || n.t === 'stone' || n.t === 'iron'), n = nearest(sim, b, l);
    if (n && dry(sim, b, n)) b.job = { k: 'node', who: n, near: n.r + 1.5, till: sim.now + 22 }; else if (n) b.skip = n;
  } else if (q < .62) {
    const a = nearest(sim, b, [...sim.animals.values()].filter(a => (a.k === 'chicken' || (a.k === 'boar' && b.tier && b.hp > 60)) && Math.hypot(a.x - b.x, a.z - b.z) < 30)); if (a && dry(sim, b, a)) b.job = { k: 'hunt', who: a, near: 1.9, till: sim.now + 16 };
  }
  if (!b.job) for (let i = 0; i < 12; i++) { // roams: a long way, now and then towards the middle of the island
    const a = i < 3 && sim.rand() < .3 ? Math.atan2(-b.z, -b.x) + sim.rand() * 1.4 - .7 : sim.rand() * 6.28, r = 20 + sim.rand() * 55, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, y = sim.w.h(x, z);
    if (y > .9 && y < 24 && Math.max(Math.abs(x), Math.abs(z)) < D.WORLD * .46 && (i > 8 || dry(sim, b, { x, z }))) { b.job = { k: 'go', x, z, near: 2, till: sim.now + 20 }; break; }
  }
}

function fight(sim, b, t, far, to) {
  let s = b.inv[0], it = ITEMS[s.id];
  const ranged = it.kind === 'bow' || it.kind === 'gun';
  if (ranged && (far < 4.5 || (it.kind === 'gun' && !s.a && far < 9))) { b.sel = 2; s = b.inv[2]; it = ITEMS[s.id]; }
  else if (b.sel !== 0) { b.sel = 0; b.reload = 0; b.ready = Math.max(b.ready, sim.now + .45); }
  const h = (t.k ? D.ANIMALS[t.k].h * .6 : 1.15) + t.y - b.y - D.EYE, pitch = Math.atan2(h, Math.max(far, .5));
  b.pitch = pitch;
  const facing = Math.abs(diff(b.yaw, to)) < .35;
  if (it.kind === 'tool') {
    if (far < it.reach + .1 && b.sees !== false && facing && sim.now > b.ready && sim.now > b.cd) { b.ready = sim.now + it.cd * BOT.swing * (.9 + sim.rand() * .35); sim.attack(b, to, pitch); }
    if (far < it.reach * .62) { b.walk = to + b.side * 1.9; return [WALK * .7, to]; }
    if (far > 6 && !t.k && ['gun', 'bow'].includes(sim.held(t) && ITEMS[sim.held(t).id].kind)) b.walk = to + Math.sin(sim.now * 4 + b.id) * .55; // zigzags towards somebody who shoots
    return [far > it.reach * .85 ? SPRINT * .93 : WALK * .6, to];
  }
  if (it.kind === 'gun' && !s.a) { sim.reload(b); b.walk = to + Math.PI * .7 * b.side; return [WALK * .8, to]; }
  if (sim.now > b.ready && sim.now > b.cd && b.sees && facing && far < (it.kind === 'bow' ? 34 : 45)) {
    b.ready = sim.now + (it.kind === 'bow' ? (it.draw + it.cd) * BOT.swing + .4 : .6) + sim.rand() * .5;
    const e = () => (sim.rand() + sim.rand() - 1) * 2 * BOT.aim * (it.kind === 'bow' ? 1.5 : 1), time = it.kind === 'bow' ? far / it.speed : 0;
    const lx = t.x + (t.vx || 0) * time - b.x, lz = t.z + (t.vz || 0) * time - b.z;
    sim.attack(b, Math.atan2(-lx, -lz) + e(), pitch + (it.kind === 'bow' ? 4.5 * time / it.speed - .01 : 0) + e());
  }
  if (sim.rand() < .01) b.side = -b.side;
  b.walk = far > 20 || !b.sees ? to : to + b.side * (far < 9 ? 2.1 : 1.5);
  // stands still while drawing the bow or taking aim: that is the moment to hit it
  const aiming = sim.now > b.ready - .75 || sim.now < b.ready - 1.5;
  return [far > 20 || !b.sees ? SPRINT * .85 : aiming ? 0 : WALK * .7, to];
}
