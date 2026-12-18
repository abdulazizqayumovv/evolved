// Bots live like players: they gather and hunt. They only fight whoever hurt them or walks into their house, and run when badly hurt.
// How good they are is set in BOT (defs.js) so that a real player with equal gear wins.
import * as D from '../shared/defs.js';
import { settle, nextStep, raise, abandon, stockUp, spot, doorOf } from './homes.js';
const { ITEMS, SLOTS, BOT, BOT_TIERS, BOT_NAMES, SPRINT, WALK } = D;

const pick = (sim, l) => l[Math.floor(sim.rand() * l.length)];
const tierOf = p => { const a = D.armorPts(p.eq), w = p.inv.some(s => s?.id === 'musket') ? 4 : p.inv.some(s => s && (s.id === 'pistol' || s.id === 'iron_spear')) ? 3 : p.inv.some(s => s && (s.id === 'bow' || s.id === 'machete')) ? 2 : p.inv.some(s => s && (s.id === 'spear' || s.id === 'knife')) ? 1 : 0; return Math.max(w, a > 34 ? 4 : a > 22 ? 3 : a > 13 ? 2 : a > 5 ? 1 : 0); };

export function newBot(sim, first) {
  const used = new Set([...sim.actors.values()].map(a => a.name)), free = BOT_NAMES.filter(n => !used.has(n));
  const back = [...sim.known.values()].filter(r => r.bot && r.home && !used.has(r.name)); // owners of houses come back first
  const r = back.length ? pick(sim, back) : null, b = sim.makeActor(true, r ? r.name : free.length ? pick(sim, free) : 'Wanderer' + sim.id() % 100);
  b.look = r?.look ?? D.randomLook(sim.rand); b.pid = r?.pid ?? 0; b.stock = {};
  dress(sim, b); place(sim, b); sim.actors.set(b.id, b);
  if (!first) sim.metaChanged(b);
  return b;
}
const homeOf = (sim, b) => b.pid ? sim.known.get(b.pid)?.home : null;
function place(sim, b) { // bots with a house appear not far from it
  sim.placeRandom(b); const h = homeOf(sim, b); if (!h) return;
  for (let i = 0; i < 40; i++) { const a = sim.rand() * 6.28, r = 18 + sim.rand() * 35, x = h.g[0] * D.CELL + Math.cos(a) * r, z = h.g[1] * D.CELL + Math.sin(a) * r, y = sim.w.h(x, z); if (y > 1.2 && y < 24 && !sim.w.near(x, z, 2).length && !sim.w.nodesNear(x, z, 1).length && !sim.w.blocked(x, z, 1)) { Object.assign(b, { x, y, z }); return; } }
}
// A river or a lake can cut a bot off from its house. If it has not come back for a while and no player is
// near enough to notice, it simply appears on the right side of the water.
function comeBack(sim, b, h) {
  const x = h.g[0] * D.CELL, z = h.g[1] * D.CELL; if (Math.hypot(x - b.x, z - b.z) < 60) { b.lost = sim.now; return; }
  if (sim.now - (b.lost ??= sim.now) < 40 || sim.players.some(p => Math.hypot(p.x - b.x, p.z - b.z) < 130 || Math.hypot(p.x - x, p.z - z) < 180)) return;
  b.lost = sim.now; b.hist.length = 0; b.vx = b.vy = b.vz = 0; place(sim, b);
}
// Gear follows what the real players have, one step up or down
export function dress(sim, b) {
  const ps = sim.players, base = ps.length ? ps.reduce((t, p) => t + tierOf(p), 0) / ps.length : .6;
  const t = b.tier = Math.max(0, Math.min(4, Math.round(base + sim.rand() * 2.2 - 1.2))), T = BOT_TIERS[t];
  b.hp = D.HP_MAX; b.inv.fill(null); for (const s of SLOTS) b.eq[s] = null;
  b.weapon = D.makeSlot(pick(sim, T.w)); b.tool = D.makeSlot(t > 2 ? 'iron_hatchet' : t ? 'stone_hatchet' : 'rock'); b.knife = D.makeSlot(t > 2 ? 'iron_spear' : t ? 'spear' : 'rock');
  if (b.weapon.a !== undefined) b.weapon.a = 1;
  b.inv[0] = b.weapon; b.inv[1] = b.tool; b.inv[2] = b.knife; b.inv[3] = D.makeSlot('cooked_boar', 3); b.inv[4] = D.makeSlot('hammer'); b.inv[5] = D.makeSlot(t > 2 ? 'iron_pickaxe' : t ? 'stone_pickaxe' : 'rock'); b.sel = 1;
  for (const id of T.eq) if (sim.rand() < .8) b.eq[ITEMS[id].slot] = D.makeSlot(id);
  Object.assign(b, { energy: 100, tired: false, sit: 0, enemy: null, guardAt: 0, skip: null, job: null, thinkAt: 0, stuck: 0, brave: sim.rand(), ready: 0, side: sim.rand() < .5 ? -1 : 1, snack: 2 });
}
export function botLoot(sim, b) {
  const l = [], add = (id, n) => l.push(D.makeSlot(id, n)), r = n => 1 + Math.floor(sim.rand() * n), t = b.tier;
  add('wood', 20 + r(60)); add('stone', 10 + r(40)); if (t) { add('rope', r(3)); add('cooked_boar', r(3)); } else add('cooked_chicken', r(2));
  if (t >= 2) add('arrow', 4 + r(8)); if (t >= 3) { add('iron_bar', 2 + r(6)); add('bullet', 2 + r(4)); }
  for (const s of [b.weapon, ...SLOTS.map(k => b.eq[k])]) if (s && s.id !== 'rock' && sim.rand() < (ITEMS[s.id].kind === 'gun' ? .12 : .4)) { const q = { ...s }; if (q.d) q.d = Math.ceil(q.d * (.25 + sim.rand() * .4)); l.push(q); }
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
  const j = b.job, h = homeOf(sim, b); let speed = 0, yaw = b.yaw; b.pitch *= .8;
  const inside = h && within(b, h), thief = h && j?.k === 'fight' && within(j.who, h); // somebody is in its house
  if (inside && !thief && !(j?.k === 'home' && j.stage)) { // whatever it is up to, first through the door
    openUp(sim, h); const t = way(b, h, false); yaw = Math.atan2(b.x - t.x, b.z - t.z); speed = j?.k === 'fight' || j?.k === 'flee' ? WALK : 2.4;
  } else if (j?.k === 'home') {
    const at = spot(h ?? j.h, j.stage ? -1.2 : 1.8), far = Math.hypot(at.x - b.x, at.z - b.z);
    if (j.stage === 2) { b.sel = 1; if (sim.now > j.rest) b.job = null; }
    else if (far < (j.stage ? .35 : .6)) { if (j.stage++) { j.rest = sim.now + 6 + sim.rand() * 14; const r = sim.known.get(b.pid); if (r?.home) stockUp(sim, b, r); } else openUp(sim, h ?? j.h); }
    else { const t = j.stage ? way(b, h ?? j.h, true) : round(b, h ?? j.h, at); yaw = Math.atan2(b.x - t.x, b.z - t.z); speed = j.stage ? 2.2 : far > 14 ? SPRINT * .8 : far > 3 ? WALK : 2.2; if (j.stage) openUp(sim, h ?? j.h); }
  } else if (j) {
    const t = j.who ?? j, dx = t.x - b.x, dz = t.z - b.z, far = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz);
    if (thief && !inside && !(b.sees && (far < 2 || ITEMS[b.inv[0].id].kind !== 'tool'))) { // in through the door, not against the wall
      const o = spot(h, 1.8), k = Math.hypot(o.x - b.x, o.z - b.z), q = atDoor(b, h) ? spot(h, -1.2) : round(b, h, o);
      b.sel = 0; if (k < 2.8) openUp(sim, h); yaw = Math.atan2(b.x - q.x, b.z - q.z); speed = k > 3 ? SPRINT * .93 : WALK;
    } else if (j.k === 'fight') { [speed, yaw] = fight(sim, b, t, far, to); if (h && !inside && !b.sees) { const q = round(b, h, t); if (q !== t) { b.walk = Math.atan2(b.x - q.x, b.z - q.z); speed = SPRINT * .85; } } } // around its own house, not into it
    else if (j.k === 'flee') { yaw = to + Math.PI + Math.sin(sim.now) * .4; speed = SPRINT * .93; }
    else if (far > j.near) { yaw = to; speed = j.k === 'hunt' ? SPRINT * .95 : far > 14 ? SPRINT * .8 : WALK; }
    else if (j.k === 'node' || j.k === 'hunt') {
      yaw = to; b.sel = j.k === 'hunt' ? 2 : D.NODES[t.t].g === 1 ? 5 : 1; b.pitch = j.k === 'hunt' ? Math.atan2(t.y + .4 - b.y - D.EYE, Math.max(.4, far)) : -.35;
      if (sim.now > b.ready && Math.abs(diff(b.yaw, yaw)) < .4) { b.ready = sim.now + 1.1 + sim.rand() * .3; sim.attack(b, yaw, b.pitch); }
    } else if (j.k === 'build') {
      const st = h && nextStep(sim, h); b.sel = 4;
      if (!st || (b.stock[st.item] ?? 0) < st.n) b.job = null;
      else {
        const q = st.p, x = q.g ? (q.g[0] + (q.g[3] === 1 ? 0 : .5)) * D.CELL : q.x, z = q.g ? (q.g[1] + (q.g[3] === 0 && q.k !== 'foundation' && q.k !== 'floor' ? 0 : .5)) * D.CELL : q.z; yaw = Math.atan2(b.x - x, b.z - z);
        if (sim.now > b.ready) {
          b.ready = sim.now + 1 + sim.rand() * .5; sim.around(b.x, b.z, { t: 'swing', id: b.id, q: 1 }, 60);
          if (raise(sim, b.pid, h, st)) { b.stock[st.item] -= st.n; b.fails = 0; if (!nextStep(sim, h)) stockUp(sim, b, sim.known.get(b.pid)); }
          else if ((b.fails = (b.fails ?? 0) + 1) > 4) { b.fails = 0; abandon(sim, sim.known.get(b.pid)); b.job = null; }
        }
      }
    }
  }
  b.yaw += Math.max(-7 * dt, Math.min(7 * dt, diff(b.yaw, yaw)));
  if (b.sit && !b.enemy) speed = 0; else b.sit = 0; const fast = speed > WALK + .3; D.tire(b, dt, b.sit ? 'sit' : fast ? 'run' : ''); if (fast && b.tired) speed = WALK; // they get tired like everybody else
  speed *= D.slowOf(b.eq);
  const dir = b.walk ?? b.yaw; b.walk = null;
  let vx = -Math.sin(dir) * speed, vz = -Math.cos(dir) * speed;
  const bed = sim.w.h(b.x, b.z), wet = bed < -.3 && b.y < -.15, deep = wet && bed < -1.05 && b.y < -.9;
  if (wet) { // fell into the water: straight to the nearest bank, wading or swimming
    b.wet = (b.wet ?? 0) + dt; b.sit = 0; if (j && j.k !== 'fight') b.job = null; const q = shore(sim, b), c = q ? Math.atan2(b.x - q.x, b.z - q.z) : uphill(sim, b); speed = deep ? D.SWIM * .9 : WALK * .75; vx = -Math.sin(c) * speed; vz = -Math.cos(c) * speed; b.yaw += Math.max(-5 * dt, Math.min(5 * dt, diff(b.yaw, c)));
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
// walking in and out: straight through the middle of the doorway
const within = (b, h) => b.x > h.g[0] * D.CELL - .1 && b.x < (h.g[0] + h.w) * D.CELL + .1 && b.z > h.g[1] * D.CELL - .1 && b.z < (h.g[1] + h.d) * D.CELL + .1 && Math.abs(b.y - h.y) < 1.4;
function way(b, h, inn) {
  const i = spot(h, -1.2), o = spot(h, 1.8), dx = (o.x - i.x) / 3, dz = (o.z - i.z) / 3, along = (b.x - i.x) * dx + (b.z - i.z) * dz - 1.2, side = Math.abs((b.x - i.x) * dz - (b.z - i.z) * dx);
  return inn ? (along > .5 && side > .3 ? o : i) : along < -.5 && side > .3 ? i : o;
}
const atDoor = (b, h) => { const i = spot(h, -1.2), o = spot(h, 1.8), dx = (o.x - i.x) / 3, dz = (o.z - i.z) / 3, out = (b.x - i.x) * dx + (b.z - i.z) * dz; return out > 0 && out < 4 && Math.abs((b.x - i.x) * dz - (b.z - i.z) * dx) < .45; }; // right in front of it
// The way to t when its own house stands in between: past the better corner
const cuts = (h, a, t, m) => { // does the straight line a-t cross the house?
  let lo = 0, hi = 1; for (const [p, q, s, e] of [[a.x, t.x, h.g[0] * D.CELL - m, (h.g[0] + h.w) * D.CELL + m], [a.z, t.z, h.g[1] * D.CELL - m, (h.g[1] + h.d) * D.CELL + m]]) {
    const d = q - p; if (Math.abs(d) < 1e-6) { if (p < s || p > e) return false; continue; } const u = (s - p) / d, v = (e - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); }
  return lo < hi;
};
function round(b, h, t) {
  if (!cuts(h, b, t, .3)) return t; let best = t, d = 1e9;
  for (const x of [h.g[0] * D.CELL - 1, (h.g[0] + h.w) * D.CELL + 1]) for (const z of [h.g[1] * D.CELL - 1, (h.g[1] + h.d) * D.CELL + 1]) {
    const c = { x, z }, near = Math.hypot(x - b.x, z - b.z); if (near < .5) continue;
    const l = near + Math.hypot(x - t.x, z - t.z) + (cuts(h, b, c, .3) ? 40 : 0) + (cuts(h, c, t, .3) ? 5 : 0); if (l < d) { d = l; best = c; }
  } return best;
}
// Is a player near enough to see it vanish or appear at q? hard: only a clear view counts
const watched = (sim, q, hard = false) => sim.players.some(p => { const d = Math.hypot(p.x - q.x, p.z - q.z); return d < 90 && (!hard || d < 12 || sim.w.clear(p.x, p.y + 1.5, p.z, q.x, (q.y ?? sim.w.h(q.x, q.z)) + 1.2, q.z)); });
// Somebody who has not got anywhere for a while (a bank, a cliff, a corner between rocks) looks around for a clear way and walks it
function getOn(sim, b) {
  const j = b.job, t = j?.who ?? j, h = homeOf(sim, b), busy = b.eat || b.sit || b.enemy || (h && within(b, h)) || (j && j.k !== 'go' && (j.stage > 0 || Math.hypot(t.x - b.x, t.z - b.z) < j.near + 1.2));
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
const fromHome = (h, q) => Math.hypot((h.g[0] + h.w / 2) * D.CELL - q.x, (h.g[1] + h.d / 2) * D.CELL - q.z);
function openUp(sim, h) { const d = doorOf(sim, h); if (d && !d.open) sim.swingDoor(d, true); if (d) d.shutAt = sim.now + 2.5; }
const diff = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };

function think(sim, b) {
  const calm = sim.now - b.hurtAt > 9;
  if (b.hp < 70 && calm && b.snack > 0 && !b.eat) { b.sel = 3; b.eat = sim.now + 1.4; b.snack--; b.job = null; return; }
  if (b.eat) return;
  const own = homeOf(sim, b);
  if (!b.enemy && own?.full && fromHome(own, b) < BOT.guard) { // a stranger in the house: out with them
    const p = sim.players.find(p => p.hp > 0 && sim.now - p.fresh > 5 && within(p, own));
    if (p) { b.enemy = p; b.guardAt = b.enemyAt = sim.now; if (sim.now > (b.saidAt ?? 0)) { b.saidAt = sim.now + 20; sim.toast(p, `${b.name} wants you out of this house`); } }
  }
  const e = b.enemy, robs = e && own?.full && within(e, own); if (robs) b.enemyAt = sim.now;
  if (e && b.guardAt && !robs && b.hurtAt < b.guardAt && fromHome(own ?? { g: [0, 0], w: 0, d: 0 }, e) > BOT.guard) b.enemyAt = b.seenAt = -99; // driven away, and did no harm: let them go
  if (e && !b.sees && b.hp < 60 && b.snack > 0 && Math.hypot(e.x - b.x, e.z - b.z) > 16) { b.sel = 3; b.eat = sim.now + 1.4; b.snack--; b.job = null; return; } // out of sight: a quick bite
  if (e && (!alive(e) || Math.hypot(e.x - b.x, e.z - b.z) > 55 || sim.now - Math.max(b.enemyAt ?? 0, b.seenAt ?? 0) > 9 || (e.k && !e.angry))) { b.enemy = null; b.guardAt = 0; b.job = null; }
  if (b.enemy) {
    const t = b.enemy; if (b.job?.who !== t) { b.ready = Math.max(b.ready, sim.now + BOT.react * (.8 + sim.rand() * .6)); b.sel = 0; }
    b.sees = sim.w.clear(b.x, b.y + 1.5, b.z, t.x, t.y + 1.1, t.z); if (b.sees) b.seenAt = sim.now;
    const scared = b.hp < 28 && b.brave < .55;
    b.job = { k: scared ? 'flee' : 'fight', who: t }; return;
  }
  const j = b.job;
  if (b.sit) { if (b.energy < 97) return; b.sit = 0; } else if (b.energy < 16 && calm && b.ground && !(own && within(b, own)) && sim.w.slope(b.x, b.z) < .5) { b.sit = sim.rand() < .5 ? 1 : 2; b.job = null; return; } // out of breath: sits down for a while
  if (j?.k === 'node' && j.who.alive) { if (sim.now < j.till) return; b.skip = j.who; } // cannot get there: try another one
  if (j?.k === 'hunt' && sim.animals.has(j.who.id) && sim.now < j.till) return;
  if (j?.k === 'go' && Math.hypot(j.x - b.x, j.z - b.z) > j.near && sim.now < j.till) return;
  if ((j?.k === 'build' || j?.k === 'home') && sim.now < j.till && homeOf(sim, b)) return;
  // find something to do
  let q = sim.rand(), need = b.pid ? null : 'wood'; b.sel = 1; b.job = null;
  if (!homeOf(sim, b) && (b.stock.wood ?? 0) >= 110 && sim.now > (b.siteAt ?? 0)) { b.siteAt = sim.now + 8; settle(sim, b); }
  const h = homeOf(sim, b); if (h) comeBack(sim, b, h);
  if (h && sim.now > (sim.known.get(b.pid).raid ?? 0)) { // after a raid it keeps away for a while
    const st = nextStep(sim, h), f = spot(h, 1.8);
    if (st && (b.stock[st.item] ?? 0) >= st.n) {
      const id = st.p.k + (st.p.g ?? ''); if (b.due?.id !== id || sim.now - b.due.seen > 90) b.due = { id, at: sim.now }; b.due.seen = sim.now; // wants to build this and cannot get there
      if (sim.now - b.due.at > 70 && !within(b, h)) { b.due.at = sim.now; const y = sim.w.ground(f.x, f.z, h.y + .4); if (Math.hypot(f.x - b.x, f.z - b.z) > 2.5 && !watched(sim, b, true) && !watched(sim, { x: f.x, z: f.z, y }, true)) { Object.assign(b, { x: f.x, z: f.z, y, vx: 0, vy: 0, vz: 0, mark: null }); b.hist.length = 0; } }
      b.job = { k: 'build', x: f.x, z: f.z, near: 1.4, till: sim.now + 75 }; return; }
    if (st) { need = st.item; q *= .6; }
    else if (q > .9) { b.job = { k: 'home', h, stage: 0, x: f.x, z: f.z, near: 0, till: sim.now + 90 }; return; }
  }
  if (q < .5) {
    const l = sim.w.nodesNear(b.x, b.z, 30).filter(n => (D.isTree(n.t) || n.t === 'stone' || n.t === 'iron') && (need === 'iron_bar' || n.t !== 'iron')), want = need && l.filter(n => need === 'wood' ? D.NODES[n.t].g === 0 : need === 'stone' ? n.t === 'stone' : n.t === 'iron'), n = (want?.length && nearest(sim, b, want)) || nearest(sim, b, l);
    if (n && dry(sim, b, n)) b.job = { k: 'node', who: n, near: n.r + 1.5, till: sim.now + 22 }; else if (n) b.skip = n;
  } else if (q < .68) {
    const a = nearest(sim, b, [...sim.animals.values()].filter(a => (a.k === 'chicken' || (a.k === 'boar' && b.tier && b.hp > 60)) && Math.hypot(a.x - b.x, a.z - b.z) < 30)); if (a && dry(sim, b, a)) b.job = { k: 'hunt', who: a, near: 1.9, till: sim.now + 16 };
  }
  if (!b.job) for (let i = 0; i < 12; i++) {
    const back = h && Math.hypot(h.g[0] * D.CELL - b.x, h.g[1] * D.CELL - b.z) > 85, a = back ? Math.atan2(h.g[1] * D.CELL - b.z, h.g[0] * D.CELL - b.x) + sim.rand() * 1.4 - .7 : sim.rand() * 6.28, r = 18 + sim.rand() * 45, x = b.x + Math.cos(a) * r, z = b.z + Math.sin(a) * r, y = sim.w.h(x, z);
    if (y > .9 && y < 24 && Math.max(Math.abs(x), Math.abs(z)) < D.WORLD * .46 && (i > 8 || dry(sim, b, { x, z }))) { b.job = { k: 'go', x, z, near: 2, till: sim.now + 18 }; break; }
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
