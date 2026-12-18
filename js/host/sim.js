// The whole game runs here, inside the host player's browser. Clients only ask; this decides.
// No DOM, no network: messages go out through the function given to connect().
import * as D from '../shared/defs.js';
import { World, SEED, rayBody } from '../shared/world.js';
import { updateBot, newBot, botLoot } from './bots.js';
import { cleanHome, firstHomes, homes } from './homes.js';
import { spawnAnimals, updateAnimal, newAnimal } from './animals.js';
import { moveOld } from './move.js';
import { STATION } from '../shared/island.js';

const { ITEMS, STRUCTS, NODES, ANIMALS, SLOTS, HP_MAX, INV } = D;
const num = (v, d = 0) => Number.isFinite(v) ? v : d;
const int = (v, a, b) => { v = v | 0; return v < a ? a : v > b ? b : v; };
const own = Object.hasOwn;
export const cleanName = s => String(s ?? '').replace(/[^\p{L}\p{N}_\-. ]/gu, '').trim().slice(0, 16) || 'Survivor';

export class Sim {
  constructor(save = null, opt = {}) {
    this.opt = { bots: true, animals: true, ...opt };
    this.rand = opt.rand ?? Math.random;
    this.w = new World(SEED);
    this.now = 0; this.tickNo = 0;              // seconds since this host took over
    this.conns = new Map();                     // cid -> { cid, send, p }
    this.actors = new Map();                    // id -> player or bot
    this.animals = new Map(); this.bags = new Map(); this.arrows = new Map(); this.bombs = new Map();
    this.known = new Map();                     // pid -> saved record
    this.tribes = new Map(); this.invites = new Map();
    this.nextId = 1; this.nextCid = 1; this.nextPid = 1; this.nextSid = 1; this.nextTribe = 1;
    this.boats = this.w.boats;
    this.regrow = [];                           // [time, node]
    if (save) this.load(save);
    if (this.opt.machines !== false) this.machines(); // tests may leave them out
    if (this.opt.animals) spawnAnimals(this);
    this.balanceBots(true);
    if (this.opt.bots && this.opt.homes !== false && !homes(this)) firstHomes(this); // an island without any starts with a few bot houses
  }
  id() { do this.nextId = this.nextId % 65000 + 1; while (this.actors.has(this.nextId) || this.animals.has(this.nextId) || this.bags.has(this.nextId) || this.bombs.has(this.nextId) || this.boats.has(this.nextId)); return this.nextId; }
  wall() { return Date.now(); }
  raining() { return D.rain(this.wall()); }
  get players() { return [...this.conns.values()].filter(c => c.p).map(c => c.p); }

  // ------------------------------------------------------------ sending
  tell(p, m) { p.conn?.send(JSON.stringify(m)); }
  all(m) { const s = JSON.stringify(m); for (const c of this.conns.values()) if (c.p) c.send(s); }
  around(x, z, m, R = D.VIEW_DIST) { const s = JSON.stringify(m); for (const c of this.conns.values()) if (c.p && Math.hypot(c.p.x - x, c.p.z - z) < R) c.send(s); }
  toast(p, text, bad = true) { this.tell(p, { t: 'toast', text, bad }); }

  // ------------------------------------------------------------ connections
  connect(send) {
    const c = { cid: this.nextCid++, send, p: null, seen: this.now };
    this.conns.set(c.cid, c);
    return c.cid;
  }
  disconnect(cid) {
    const c = this.conns.get(cid); if (!c) return;
    this.conns.delete(cid);
    if (c.p) {
      const p = c.p; p.conn = null; if (p.boat) this.leaveBoat(p); if (p.horse) this.unmount(p); this.remember(p);
      if (p.hp > 0) this.lieDown(p, D.SLEEP); else { this.actors.delete(p.id); this.all({ t: 'gone', id: p.id }); }
      this.all({ t: 'feed', text: `${p.name} left` });
      this.balanceBots(); this.roster();
    }
  }
  // Whoever leaves stays lying there for a minute and can be killed meanwhile. Coming back puts them on the same spot.
  lieDown(p, secs) {
    Object.assign(p, { sleep: this.now + secs, vx: 0, vy: 0, vz: 0, flags: 0, sit: 0, open: null, reload: 0, eat: 0, pitch: 0 });
    p.y = this.w.h(p.x, p.z) < -1 && p.y < -.5 ? Math.max(p.y, -.9) : this.w.ground(p.x, p.z, p.y);
  }
  restore(p, rec) { // from the saved record
    p.hp = Math.min(HP_MAX, rec.hp); p.inv = D.cleanInv(rec.inv, INV);
    for (const s of SLOTS) { const q = D.cleanSlot(rec.eq?.[s]); p.eq[s] = q && ITEMS[q.id].slot === s ? q : null; }
    p.food = Math.max(0, Math.min(100, num(rec.food, 100))); p.water = Math.max(0, Math.min(100, num(rec.water, 100)));
    if (![rec.x, rec.z].every(Number.isFinite)) return this.placeRandom(p);
    p.x = num(rec.x); p.z = num(rec.z); p.y = this.w.ground(p.x, p.z, num(rec.y)); if (p.y < -1.3 && num(rec.y) > -2) p.y = -1.3; // afloat, not at the bottom
    p.yaw = num(rec.yaw); p.fresh = this.now - 99;
  }
  receive(cid, data) {
    const c = this.conns.get(cid); if (!c) return;
    try {
      if (typeof data !== 'string') return c.p && this.onMove(c.p, data);
      if (data.length > 40000) return;
      const m = JSON.parse(data);
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') return this.hello(c, m);
      const p = c.p; if (!p) return;
      if (p.hp <= 0 && m.t !== 'respawn' && m.t !== 'chat' && m.t !== 'ping') return;
      if (own(OPS, m.t)) OPS[m.t].call(this, p, m);
    } catch (e) { console.warn('bad message', e); }
  }
  hello(c, m) {
    if (c.p) return;
    if (m.v !== D.PROTOCOL) return c.send(JSON.stringify({ t: 'no', why: 'version' }));
    if (this.players.length >= D.MAX_PLAYERS) return c.send(JSON.stringify({ t: 'no', why: 'full' }));
    const key = String(m.key ?? '').slice(0, 64); if (key.length < 8) return;
    for (const o of [...this.conns.values()]) if (o.p?.key === key) { o.send(JSON.stringify({ t: 'no', why: 'twice' })); this.disconnect(o.cid); } // the newest tab wins
    let rec = [...this.known.values()].find(r => r.key === key);
    if (!rec) { rec = { pid: this.nextPid++, key }; this.known.set(rec.pid, rec); }
    for (const a of [...this.actors.values()]) if (a.sleep && a.pid === rec.pid) { this.actors.delete(a.id); this.all({ t: 'gone', id: a.id }); } // wakes up
    // The player's own copy wins when it is newer: they may have played on another host since.
    const mine = m.rec;
    if (mine && typeof mine === 'object' && num(mine.at) > num(rec.at) + 3000 && num(mine.at) < this.wall() + 600e3)
      Object.assign(rec, { hp: num(mine.hp), food: mine.food, water: mine.water, inv: mine.inv, eq: mine.eq, at: mine.at, kills: int(mine.kills, 0, 1e6), deaths: int(mine.deaths, 0, 1e6) }, mine.w >= D.ISLAND && { x: num(mine.x), y: num(mine.y), z: num(mine.z) }); // places on the island before this one mean nothing here
    rec.learnt = D.cleanLearnt([...D.cleanLearnt(rec.learnt), ...D.cleanLearnt(mine?.learnt)]); // what was learnt here or on any other host
    const p = this.makeActor(false, cleanName(m.name));
    Object.assign(p, { pid: rec.pid, key, conn: c, kills: num(rec.kills), deaths: num(rec.deaths), tribe: this.tribes.has(rec.tribe) ? rec.tribe : 0, learnt: rec.learnt });
    rec.name = p.name; rec.on = this.wall(); p.look = rec.look = D.cleanLook(m.look ?? rec.look); const killer = rec.killer, moved = rec.moved, rowed = rec.boat, rode = rec.horse; delete rec.killer; delete rec.moved;
    if (num(rec.hp) > 0 && Array.isArray(rec.inv)) {
      this.restore(p, rec); if (this.w.h(p.x, p.z) < -8) this.placeRandom(p);
    } else this.fresh(p);
    c.p = p; this.actors.set(p.id, p); p.dare = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); // a fresh word for each visit: an old signature is worth nothing
    this.conns.delete(c.cid); this.conns.set(c.cid, c);
    this.balanceBots();
    this.tell(p, {
      t: 'welcome', id: p.id, pid: p.pid, seed: this.w.seed, now: this.now, wall: this.wall(), dare: p.dare,
      x: p.x, y: p.y, z: p.z, yaw: p.yaw, kills: p.kills, deaths: p.deaths, learnt: p.learnt,
      dead: this.w.nodes.filter(n => !n.alive).map(n => n.i), worn: this.w.nodes.filter(n => n.alive && n.left !== undefined).map(n => [n.i, n.left]),
      structs: [...this.w.structs.values()].map(s => this.pubStruct(s)),
      bags: [...this.bags.values()].map(b => this.pubBag(b)), boats: [...this.boats.values()].map(b => this.pubBoat(b, true)), rides: [...this.actors.values()].filter(a => a.horse).map(a => [a.horse, a.id]),
      metas: [...this.actors.values()].map(a => this.meta(a)), save: this.save(),
    });
    this.all({ t: 'meta', m: this.meta(p) });
    if (this.wall() - (this.bornAt ??= this.wall()) > 10e3) this.all({ t: 'chat', sys: 1, text: `${p.name} joined` }); // in everyone's chat; not when a new host has just taken over and all come back at once
    this.sendInv(p); this.tell(p, { t: 'hp', hp: p.hp }); this.tellNeeds(p); this.sendTribe(p); this.roster();
    for (const b of this.bombs.values()) this.tell(p, { t: 'dyn', d: [b.id, b.x, b.y, b.z, b.at - this.now] });
    if (rowed) { const b = [...this.boats.values()].find(b => this.w.aside(b, p.x, p.z) < .6); if (b) this.board(p, b); } // was rowing when the host changed
    if (rode) { const a = [...this.animals.values()].find(a => a.k === 'horse' && !a.dead && !a.rider && Math.hypot(a.x - p.x, a.z - p.z) < 4); if (a) this.mount(p, a); }
    if (killer && p.deaths) this.toast(p, `${killer} killed you while you were away`);
    if (moved) this.toast(p, 'The island has a new shape. Your base moved here with you', false);
  }

  // ------------------------------------------------------------ people
  makeActor(bot, name) {
    return { id: this.id(), bot, name, pid: 0, tribe: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: true, yaw: this.rand() * 6.28, pitch: 0, hp: HP_MAX,
      inv: Array(INV).fill(null), eq: { head: null, chest: null, legs: null, feet: null, hands: null }, sel: 0, flags: 0, cd: 0, reload: 0, eat: 0, hist: [],
      food: 100, water: 100, sit: 0, boat: 0, seat: 0, row: 0, horse: 0, heading: 0, kills: 0, deaths: 0, look: [0, 1, 0, 0], stock: bot ? {} : null, sleep: 0, hurtAt: -99, fresh: this.now, moveAt: this.now, open: null, born: this.now, swing: 0 };
  }
  fresh(p, bed) { // new life: in the own bed or at a random place, with a rock and a snack
    p.hp = HP_MAX; p.food = p.water = 100; p.sit = 0; p.inv = Array(INV).fill(null);
    for (const s of SLOTS) p.eq[s] = null;
    p.inv[0] = D.makeSlot('rock'); p.inv[1] = D.makeSlot('cooked_chicken', 2); p.sel = 0;
    p.vx = p.vy = p.vz = 0; p.top = undefined; p.fresh = this.now; p.open = null; p.reload = 0; p.hist.length = 0;
    if (bed) { p.x = bed.x; p.z = bed.z; p.y = this.w.ground(p.x, p.z, bed.y + .1); } else this.placeRandom(p);
  }
  placeRandom(p) {
    const R = () => (this.rand() - .5) * D.WORLD * .8; let best = null, bs = -1;
    for (let i = 0, ok = 0; i < 400 && ok < 10; i++) {
      const x = R(), z = R(), y = this.w.h(x, z);
      if (y < 1.4 || y > 20 || this.w.slope(x, z) > .6 || this.w.near(x, z, 4).length || this.w.nodesNear(x, z, 1.5).length || this.w.blocked(x, z, 1.2)) continue;
      ok++; let d = 60;
      for (const a of this.actors.values()) if (a !== p && a.hp > 0) d = Math.min(d, Math.hypot(a.x - x, a.z - z));
      for (const a of this.animals.values()) if (ANIMALS[a.k].fights) d = Math.min(d, Math.hypot(a.x - x, a.z - z) * 2);
      if (d > bs) { bs = d; best = [x, y, z]; }
    }
    [p.x, p.y, p.z] = best ?? [0, this.w.h(0, 0), 0];
  }
  held(p) { return p.inv[p.sel]; }
  def(p) { const s = this.held(p); return s ? ITEMS[s.id] : D.FIST; }
  meta(a) { const b = this.backOf(a); a.backKey = b.join(); return { id: a.id, n: a.name, e: SLOTS.map(s => a.eq[s]?.id ?? 0), l: a.look, tr: a.tribe, trn: this.tribes.get(a.tribe)?.name ?? '', b }; }
  backOf(a) { // the big weapons carried but not held, tied on the back: a gun, a spear and a bow at most, one of each
    const out = [], seen = new Set(), inv = Array.isArray(a.inv) ? a.inv : [];
    for (let i = 0; i < inv.length && out.length < 2; i++) { if (i === a.sel) continue; const id = inv[i]?.id, it = ITEMS[id], k = !it ? 0 : it.long ? 'gun' : it.thrust ? 'spear' : it.kind === 'bow' ? 'bow' : 0; if (k && !seen.has(k)) { seen.add(k); out.push(id); } }
    return out;
  }
  backCheck(a) { if (this.backOf(a).join() !== a.backKey) this.metaChanged(a); }
  metaChanged(a) { this.all({ t: 'meta', m: this.meta(a) }); }
  sendInv(p) { this.tell(p, { t: 'inv', inv: p.inv, eq: p.eq }); this.backCheck(p); }
  friends(a, b) { return a.id === b.id || (a.tribe && a.tribe === b.tribe); }
  friendOf(p) { return pid => { if (pid === p.pid) return true; const r = this.known.get(pid); return !!(p.tribe && r && this.tribeOf(pid) === p.tribe); }; }
  tribeOf(pid) { for (const t of this.tribes.values()) if (t.who.includes(pid)) return t.id; return 0; }
  roster() {
    this.all({ t: 'roster', l: [...this.actors.values()].filter(a => !a.sleep).map(a => [a.id, a.name, a.kills, a.deaths, a.tribe]).sort((a, b) => b[2] - a[2]) });
  }
  balanceBots(first) {
    if (!this.opt.bots) return;
    const want = D.botCount(this.players.length), bots = [...this.actors.values()].filter(a => a.bot);
    for (let i = bots.length; i < want; i++) newBot(this, first);
    if (bots.length > want) { // send home the ones nobody is looking at
      const far = b => Math.min(...this.players.map(p => Math.hypot(p.x - b.x, p.z - b.z)), 1e9);
      const house = b => b.pid ? 1 : 0; bots.sort((a, b) => house(a) - house(b) || far(b) - far(a)); // owners of houses stay longest
      for (const b of bots.slice(0, bots.length - want)) { this.actors.delete(b.id); this.all({ t: 'gone', id: b.id }); }
    }
    if (!first) this.roster();
  }

  // ------------------------------------------------------------ movement from clients
  onMove(p, buf) {
    const v = ArrayBuffer.isView(buf) ? new DataView(buf.buffer, buf.byteOffset, buf.byteLength) : new DataView(buf);
    if (v.byteLength === 17 && v.getUint8(0) === 3) return this.onRow(p, v);
    if (v.byteLength < 23 || v.getUint8(0) !== 2 || p.hp <= 0) return;
    const x = v.getFloat32(1), y = v.getFloat32(5), z = v.getFloat32(9), yaw = v.getFloat32(13), pitch = v.getFloat32(17), fl = v.getUint8(21), sel = v.getUint8(22);
    if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
    p.yaw = yaw; p.pitch = Math.max(-1.56, Math.min(1.56, pitch)); p.flags = fl & 15;
    if (sel < D.HOTBAR && sel !== p.sel) { p.sel = sel; p.reload = 0; p.eat = 0; this.backCheck(p); }
    const dt = Math.min(1.5, this.now - p.moveAt), d = Math.hypot(x - p.x, z - p.z); if (p.horse && v.byteLength >= 27) { const q = v.getFloat32(23); if (Number.isFinite(q)) p.heading = q % 6.28319; }
    p.row = p.boat && fl & 64 ? 1 : 0; if (p.boat) { p.top = undefined; p.sit = 0; p.moveAt = this.now; p.budget = 4; return; } // the boat carries you
    p.sit = 0; /* nobody sits down on the ground any more */
    if (p.dev && (p.noclip || p.fast > 1) && !p.horse) { p.moveAt = this.now; p.budget = 4; p.waitTp = false; p.top = undefined; p.x = x; p.y = y; p.z = z; return; } // the maker's cheats: anywhere, at any speed, no falls
    p.budget = Math.min(p.horse ? 14 : 9, (p.budget ?? 4) + dt * (p.horse ? D.HORSE.gallop : D.SPRINT * D.slowOf(p.eq)) * 1.12); p.moveAt = this.now;
    if (p.waitTp && d > 3) return; // an older position, from before the teleport arrived
    p.waitTp = false;
    if (d > p.budget || y > p.y + 6 || y < this.w.h(x, z) - 1.5) { p.waitTp = true; p.top = undefined; return this.tell(p, { t: 'tp', x: p.x, y: p.y, z: p.z }); }
    p.budget -= d; p.x = x; p.y = y; p.z = z;
    if (fl & 4) p.top = Math.max(p.top ?? y, y); else if (p.top !== undefined) { const drop = p.top - y; p.top = undefined; if (!(fl & 8) && !(p.nofall > this.now)) this.land(p, drop - (p.horse ? 1.6 : 0)); } // how far they fell; a horse lands softer
  }
  land(p, drop) { const d = D.fallHurt(drop); if (d > 0 && !(this.w.h(p.x, p.z) < -1 && p.y < -.4)) this.hurt(p, d / (1 - D.armorPts(p.eq) / 100), null, 'a long fall'); }

  // ------------------------------------------------------------ horses
  // The rider's computer moves both; the horse is simply where its rider is
  mount(p, a) {
    Object.assign(p, { horse: a.id, heading: a.yaw, sit: 0, x: a.x, y: a.y, z: a.z, budget: 6, top: undefined }); p.hist.length = 0; Object.assign(a, { rider: p.id, kept: true, used: this.wall(), angry: null, scared: 0 });
    this.tell(p, { t: 'tp', x: p.x, y: p.y, z: p.z }); this.all({ t: 'ride', h: a.id, p: p.id, y: a.yaw });
  }
  unmount(p) {
    const a = this.animals.get(p.horse); p.horse = 0; if (!a) return; Object.assign(a, { rider: 0, air: false, go: false, think: 5, used: this.wall(), home: [a.x, a.y, a.z], vx: 0, vy: 0, vz: 0 }); this.all({ t: 'ride', h: a.id, p: 0 });
    for (const o of [1.57, -1.57, 2.4, -2.4, 3.14, .8, -.8, 0]) { // down on the side with room
      const x = a.x - Math.sin(a.yaw + o) * 1.15, z = a.z - Math.cos(a.yaw + o) * 1.15, y = this.w.ground(x, z, a.y + .3), q = { x, y, z, vx: 0, vy: 0, vz: 0, ground: true }; if (Math.abs(y - a.y) > 1.4 || this.w.move(q, 1e-4) || !this.w.clear(a.x, a.y + 1.2, a.z, x, y + 1.2, z)) continue; p.x = x; p.y = y; p.z = z; break;
    }
    p.vx = p.vz = 0; p.top = undefined; p.waitTp = true; p.budget = 4; p.hist.length = 0; this.tell(p, { t: 'tp', x: p.x, y: p.y, z: p.z });
  }

  // ------------------------------------------------------------ boats
  // The one who sits furthest back with a paddle in hand steers: their computer moves the boat and this one checks it. Without anybody it glides on and stops.
  pubBoat(b, at) { const o = { id: b.id, o: b.o, s: b.seats, d: b.driver, hp: Math.round(b.hp) }; if (at) o.p = [b.x, b.z, b.yaw]; return o; }
  addBoat(c, pid) { const b = { id: this.id(), o: pid, x: c.x, z: c.z, yaw: num(c.r), v: 0, w: 0, hp: D.BOAT.hp, seats: D.BOAT.seats.map(() => 0), driver: 0, heard: 0, ...c.hp && { hp: c.hp } }; this.boats.set(b.id, b); this.all({ t: 'boat', b: this.pubBoat(b, true) }); return b; }
  place(p, b) { const k = D.BOAT.seats[p.seat]; p.x = b.x + Math.sin(b.yaw) * k; p.z = b.z + Math.cos(b.yaw) * k; p.y = D.BOAT.floor; p.vx = -Math.sin(b.yaw) * b.v; p.vz = -Math.cos(b.yaw) * b.v; p.vy = 0; p.ground = true; }
  board(p, b) {
    const i = b.seats.indexOf(0); if (i < 0) return this.toast(p, 'The boat is full'); p.boat = b.id; p.seat = i; p.sit = 0; b.seats[i] = p.id; this.place(p, b); this.steer(b); this.all({ t: 'boat', b: this.pubBoat(b) });
    if (!p.inv.some(s => s && ITEMS[s.id].row)) this.toast(p, 'You need a paddle to row. Craft one from wood and rope', false);
  }
  leaveBoat(p) {
    const b = this.boats.get(p.boat); p.boat = p.row = 0; if (!b) return; b.seats[p.seat] = 0; const q = this.w.ashore(b), c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    if (q) [p.x, p.y, p.z] = q; else { const k = p.seat % 2 ? -1.25 : 1.25; p.x += c * k; p.z -= s * k; p.y = Math.max(-1.2, this.w.h(p.x, p.z)); } // over the side, into the water
    p.vx = p.vz = 0; p.waitTp = true; p.budget = 4; p.hist.length = 0; this.steer(b); this.all({ t: 'boat', b: this.pubBoat(b) }); this.tell(p, { t: 'tp', x: p.x, y: p.y, z: p.z });
  }
  steer(b) { const p = b.seats.map(id => this.actors.get(id)).find(a => a?.hp > 0 && ITEMS[a.inv[a.sel]?.id]?.row), id = p?.id ?? 0; if (id === b.driver) return false; b.driver = id; b.heard = this.now; return true; }
  moveBoats(dt) {
    for (const b of this.boats.values()) {
      if (this.steer(b)) this.all({ t: 'boat', b: this.pubBoat(b) });
      if (!b.driver || this.now - b.heard > 1) { b.w *= Math.exp(-dt * 2); b.v *= Math.exp(-dt * D.BOAT.drag); if (Math.abs(b.v) > .02 || Math.abs(b.w) > .02) this.w.sail(b, dt); else b.v = b.w = 0; }
      b.seats.forEach((id, i) => { const p = id && this.actors.get(id); if (!p || p.boat !== b.id) b.seats[i] = 0; else this.place(p, b); });
    }
  }
  onRow(p, v) { // from the one who steers: where the boat is now
    const b = this.boats.get(p.boat); if (!b || b.driver !== p.id) return; const [x, z, yaw, sp] = [1, 5, 9, 13].map(o => v.getFloat32(o)); if (![x, z, yaw, sp].every(Number.isFinite)) return;
    const dt = Math.min(1.5, this.now - b.heard), d = Math.hypot(x - b.x, z - b.z); b.budget = Math.min(8, (b.budget ?? 3) + dt * D.BOAT.v * (1 + 2 * D.BOAT.more) * 1.5); b.heard = this.now;
    if (d > b.budget || (this.w.afloat(x, z, yaw, b, .06) && !this.w.afloat(b.x, b.z, b.yaw, b))) return this.tell(p, { t: 'boat', b: this.pubBoat(b, true) });
    b.budget -= d; b.x = x; b.z = z; b.yaw = yaw % 6.28319; b.v = Math.max(-9, Math.min(9, sp));
  }
  hitBoat(b, d, by) {
    if (!d) { if (by && this.def(by).weapon) this.weaponTip(by); return; } b.hp -= d; this.around(b.x, b.z, { t: 'fx', k: b.hp > 0 ? 'wood' : 'break', p: [b.x, .5, b.z] }, 70); if (b.hp > 0) return;
    this.sink(b); this.dropBag(b.x, 0, b.z, [D.makeSlot('wood', 60)], 240, '', true);
  }
  sink(b) { for (const id of [...b.seats]) { const p = id && this.actors.get(id); if (p) { this.leaveBoat(p); this.toast(p, 'The boat is gone'); } } this.boats.delete(b.id); this.all({ t: 'boatx', id: b.id }); }

  // ------------------------------------------------------------ fighting
  at(e, time) { // where was e at that moment (people on slow connections still hit what they see)
    const h = e.hist; if (!h?.length || time >= h[h.length - 1][0]) return e;
    for (let i = h.length - 2; i >= 0; i--) if (h[i][0] <= time) {
      const a = h[i], b = h[i + 1], k = (time - a[0]) / (b[0] - a[0] || 1);
      return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k, z: a[3] + (b[3] - a[3]) * k };
    }
    return { x: h[0][1], y: h[0][2], z: h[0][3] };
  }
  // nearest living thing along a ray
  trace(from, ox, oy, oz, dx, dy, dz, max, { fat = 0, time = this.now, corpses = false } = {}) {
    let d = max, who = null, head = false;
    for (const a of this.actors.values()) {
      if (a === from || a.hp <= 0 || Math.abs(a.x - ox) > max + 4 || Math.abs(a.z - oz) > max + 4) continue;
      const q = this.at(a, time), up = a.horse ? 1.25 : 0, t = rayBody(ox, oy, oz, dx, dy, dz, q.x, q.y + up, q.z, (a.sleep ? .9 : .42) + fat, (a.sleep ? .5 : D.tall(a) + .1 - up) + fat);
      if (t < d) { d = t; who = a; head = !a.sleep && oy + dy * t > q.y + D.tall(a) - .33; }
    }
    for (const a of this.animals.values()) {
      if ((a.dead && !corpses) || (a.rider && a.rider === from?.id) || Math.abs(a.x - ox) > max + 4 || Math.abs(a.z - oz) > max + 4) continue;
      const k = ANIMALS[a.k], q = this.at(a, time), t = rayBody(ox, oy, oz, dx, dy, dz, q.x, q.y - fat, q.z, k.r + fat + .08, k.h + fat * 2);
      if (t < d) { d = t; who = a; head = false; }
    }
    return who && { d, who, head };
  }
  attack(p, yaw, pitch, time = this.now, charge = 1) {
    const it = this.def(p), slot = this.held(p);
    if (p.hp <= 0 || this.now < p.cd - (it.auto ? it.cd * .9 : .06) || p.eat || it.plan) return false; // the hammer swings, and what it hits goes up a tier; the plan only builds
    const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp, oy = p.y + D.eye(p);
    p.yaw = yaw; p.pitch = pitch;
    if (it.kind === 'bow') {
      if (!p.bot && D.take(p.inv, 'arrow', 1)) { this.toast(p, 'No arrows'); return false; }
      p.cd = this.now + it.cd; this.wear(p); this.sendInv(p);
      const c = Math.max(.25, Math.min(1, num(charge, 1))), sp = it.speed * (.45 + .55 * c);
      const a = { id: this.id(), by: p, dmg: it.dmg * (.35 + .65 * c), x: p.x + dx * .4, y: oy + dy * .4 - .08, z: p.z + dz * .4, vx: dx * sp, vy: dy * sp + .6, vz: dz * sp, t: 0, sd: it.sd };
      this.arrows.set(a.id, a);
      this.around(p.x, p.z, { t: 'arrow', id: a.id, by: p.id, p: [a.x, a.y, a.z], v: [a.vx, a.vy, a.vz] });
      return true;
    }
    if (it.kind === 'gun') {
      if (!slot.a || p.reload) { this.reload(p); return false; }
      slot.a--; p.cd = (it.auto ? Math.max(p.cd, this.now) : this.now) + it.cd; this.wear(p); this.sendInv(p); /* held down, an automatic keeps to its own pace however the shots arrive */
      const rx = (this.rand() + this.rand() - 1) * it.spread, ry = (this.rand() + this.rand() - 1) * it.spread;
      const c2 = Math.cos(pitch + ry), sx = -Math.sin(yaw + rx) * c2, sy = Math.sin(pitch + ry), sz = -Math.cos(yaw + rx) * c2;
      const wall = this.w.ray(p.x, oy, p.z, sx, sy, sz, it.range), far = wall ? wall.d : it.range;
      const hit = this.trace(p, p.x, oy, p.z, sx, sy, sz, far, { fat: .06, time }), d = hit ? hit.d : far;
      this.around(p.x, p.z, { t: 'shot', by: p.id, w: it.id, to: [p.x + sx * d, oy + sy * d, p.z + sz * d], h: hit ? 2 : wall ? 1 : 0 }, 260);
      if (hit) this.hurt(hit.who, it.dmg * (hit.head ? D.HEAD.shot : 1) * (1 - .35 * d / it.range), p, it.name);
      else if (wall?.type === 'struct') this.hitStruct(wall.ref, it.sd, p);
      return true;
    }
    if (it.kind !== 'tool') { if (it.kind === 'food') return false; }
    const w = it.kind === 'tool' ? it : D.FIST;
    p.cd = this.now + w.cd;
    if (p.bot) this.around(p.x, p.z, { t: 'swing', id: p.id, q: 1 }, 60); // players announce theirs when they start (OPS.sw)
    if (p.bot && this.rand() < D.BOT.miss) return true;
    const wall = this.w.ray(p.x, oy, p.z, dx, dy, dz, w.reach + 1, { leaf: true }), boat = p.boat ? null : this.w.boatRay(p.x, oy, p.z, dx, dy, dz, w.reach + .2);
    const hit = this.trace(p, p.x, oy, p.z, dx, dy, dz, Math.min(w.reach, (wall && wall.type !== 'land' ? wall.d : 9) + .1), { fat: .22, time, corpses: true });
    if (hit) {
      this.wear(p);
      if (hit.who.dead) this.skin(p, hit.who, w.skin); else this.hurt(hit.who, w.dmg * (hit.head ? D.HEAD.blow : 1), p, w.name);
    } else if (boat && !(wall && wall.type !== 'land' && wall.d < boat.d)) { if (!w.weapon) this.wear(p); this.hitBoat(boat.b, w.sd[0], p);
    } else if (wall && wall.d <= w.reach + (wall.type === 'node' ? .4 : 0)) {
      if (wall.type === 'node') this.harvest(p, wall.ref, w, wall);
      else if (wall.type === 'struct' && w.build) OPS.upgrade.call(this, p, { s: wall.ref.s }); // the building hammer repairs and upgrades what it hits
      else if (wall.type === 'struct') { if (!w.weapon) this.wear(p); this.hitStruct(wall.ref, w.sd, p, true); this.around(p.x, p.z, { t: 'fx', k: 'wood', p: [wall.x, wall.y, wall.z] }, 60); }
      else if (wall.type === 'solid') this.around(p.x, p.z, { t: 'fx', k: wall.ref.site?.t === 'car' ? 'metal' : wall.ref.site && !wall.ref.site.t ? 'wood' : 'stone', /* the dock has no name */ p: [wall.x, wall.y, wall.z] }, 60);
    }
    return true;
  }
  wear(p) {
    if (p.bot) return;
    const s = this.held(p); if (!s || s.d === undefined) return;
    if (--s.d <= 0) { p.inv[p.sel] = null; this.toast(p, `${ITEMS[s.id].name} broke`); this.sendInv(p); }
    else if (s.d % 5 === 0) this.sendInv(p);
  }
  reload(p) {
    const s = this.held(p), it = this.def(p);
    if (it.kind !== 'gun' || s.a >= D.magOf(s.id) || p.reload) return;
    if (!p.bot && !D.count(p.inv, it.ammo)) return this.toast(p, `No ${ITEMS[it.ammo].name.toLowerCase()}s`);
    p.reload = this.now + it.reload * (p.bot ? D.BOT.reload : 1);
    this.tell(p, { t: 'reload', s: it.reload });
  }
  hurt(v, dmg, by, how) {
    if (v.dead || v.hp <= 0) return;
    if (by?.bot && !v.k && by.enemy !== v) return; // a bot's axe or arrow never hurts a bystander
    if (v.k) { // animal
      v.hp -= dmg; v.angry = by; v.angryTill = this.now + 14; v.scared = this.now + 7; v.from = by;
      this.around(v.x, v.z, { t: 'fx', k: 'blood', p: [v.x, v.y + ANIMALS[v.k].h * .7, v.z], id: v.id }, 70);
      if (v.hp <= 0) { v.hp = 0; if (v.rider) { const r = this.actors.get(v.rider); if (r) { this.unmount(r); this.toast(r, 'Your horse is dead'); } v.rider = 0; } v.dead = true; v.deadAt = this.now; v.parts = ANIMALS[v.k].parts; v.vx = v.vz = 0; if (v.carry) { this.dropBag(v.x, this.w.h(v.x, v.z), v.z, [D.makeSlot(v.carry)], 180, '', true); v.carry = 0; } }
      if (by?.conn) this.tell(by, { t: 'hit', k: v.hp <= 0 ? 1 : 0 });
      return;
    }
    const pts = D.armorPts(v.eq), real = dmg * (1 - pts / 100);
    if (by && how && pts) { // blows wear armour out, one piece at a time
      const worn = SLOTS.filter(s => v.eq[s]), s = worn[Math.floor(this.rand() * worn.length)];
      if (!v.bot && --v.eq[s].d <= 0) { this.toast(v, `${ITEMS[v.eq[s].id].name} broke`); v.eq[s] = null; this.metaChanged(v); }
      if (!v.bot) this.sendInv(v);
    }
    v.hp = Math.max(0, v.hp - real); v.hurtAt = this.now; if (how) v.eat = 0; if (v.sleep && v.hp > 0) this.remember(v);
    if (by && by !== v) { v.enemy = by; v.enemyAt = this.now; }
    this.around(v.x, v.z, { t: 'fx', k: 'blood', p: [v.x, v.y + 1.1, v.z], id: v.id }, 70);
    this.tell(v, { t: 'hp', hp: v.hp, by: by && by !== v ? [by.x, by.z] : null, d: real });
    if (by?.conn && by !== v) this.tell(by, { t: 'hit', k: v.hp <= 0 ? 1 : 0 });
    if (v.hp <= 0) this.die(v, by, how);
  }
  die(v, by, how) {
    if (v.boat) this.leaveBoat(v); if (v.horse) this.unmount(v); v.deaths++; v.deadAt = this.now; v.open = null; v.reload = 0; v.eat = 0; v.sit = 0;
    const loot = v.bot ? botLoot(this, v) : [...v.inv, ...SLOTS.map(s => v.eq[s])].filter(s => s && s.id !== 'rock');
    if (loot.length) { // beside the body, not inside it, and never through a wall
      const a = [0, 1, 2, 3, 4, 5, 6, 7].map(i => v.yaw + i * .785).find(a => { const x = v.x + Math.cos(a), z = v.z - Math.sin(a), g = this.w.ground(x, z, v.y + .3); return Math.abs(g - v.y) < .7 && !this.w.blocked(x, z, .3) && this.w.clear(v.x, v.y + .6, v.z, x, g + .4, z); });
      this.dropBag(v.x + (a === undefined ? 0 : Math.cos(a)), v.y + .3, v.z - (a === undefined ? 0 : Math.sin(a)), loot, 300, v.name);
    }
    v.inv.fill(null); for (const s of SLOTS) v.eq[s] = null;
    const name = by?.k ? `a ${ANIMALS[by.k].name.toLowerCase()}` : by?.name;
    if (by && !by.k && by !== v) { by.kills++; if (by.conn) this.tell(by, { t: 'score', kills: by.kills, deaths: by.deaths }); }
    this.all({ t: 'kill', v: v.name, by: by === v ? '' : name ?? '', how: how ?? '', vi: v.id, bi: by?.id ?? 0 });
    this.tell(v, { t: 'dead', by: by === v || !by ? '' : name, how: how ?? '', kills: v.kills, deaths: v.deaths });
    this.sendInv(v); this.metaChanged(v); this.roster();
    if (v.sleep) { v.sleep = this.now + 8; this.remember(v); const r = this.known.get(v.pid); if (r) r.killer = name || 'Something'; }
  }

  // ------------------------------------------------------------ gathering
  gain(p, id, n) {
    n = Math.round(n); if (n <= 0) return;
    const left = D.give(p.inv, D.makeSlot(id, n));
    if (left < n) this.tell(p, { t: 'got', id, n: n - left });
    if (left) { this.dropBag(p.x, p.y, p.z, [D.makeSlot(id, left)], 120); this.toast(p, 'Inventory full, dropped on the ground'); }
    this.sendInv(p);
  }
  smash(p, n, w, at) { // barrels, crates, metal drums and road signs
    if (!n.alive) return; const L = D.LOOT[n.t], roll = ([id, lo, hi]) => D.makeSlot(id, lo + Math.floor(this.rand() * (hi - lo + 1)));
    n.left = (n.left ?? NODES[n.t].hp) - Math.max(8, w.dmg);
    this.around(p.x, p.z, { t: 'fx', k: NODES[n.t].metal ? 'metal' : 'wood', p: [at.x, at.y, at.z], n: n.i, by: p.id, l: Math.max(0, n.left) }, 60); this.wear(p);
    if (n.left > 0) return;
    this.depleteNode(n, p);
    if (n.t === 'drum') for (const u of this.w.nodesNear(n.x, n.z, 1)) if (u.on === n.i && u.alive) this.smash(p, u, { dmg: 1e4 }, { x: u.x, y: u.y + .4, z: u.z }); // the one on top falls and bursts
    const items = (L.sure ?? []).map(roll), pool = [...(L.pool ?? [])];
    for (let k = pool.length ? L.n ?? (this.rand() < .5 ? 2 : 1) - (L.sure ? 1 : 0) : 0; k > 0; k--) { // never more than two things from the pool
      let q = this.rand() * pool.reduce((t, e) => t + e[3], 0), i = 0; while ((q -= pool[i][3]) > 0 && i < pool.length - 1) i++;
      const [id, lo, hi] = pool.splice(i, 1)[0]; items.push(D.makeSlot(id, lo + Math.floor(this.rand() * (hi - lo + 1))));
    }
    this.dropBag(n.x, n.y, n.z, items, 180, '', true);
  }
  weaponTip(p) { if (p.bot || this.now < (p.armsAt ?? 0)) return; p.armsAt = this.now + 4; this.toast(p, 'Weapons only hurt people and animals'); }
  harvest(p, n, w, at) {
    if (w.weapon && NODES[n.t].g !== 2) { // a weapon gets nothing out of trees, rocks, barrels and crates, and does not harm them
      const d = NODES[n.t]; this.around(p.x, p.z, { t: 'fx', k: d.g === 1 ? 'stone' : 'wood', p: [at.x, at.y, at.z], n: n.i, by: p.id, l: n.left ?? d.hp }, 60); return this.weaponTip(p);
    }
    if (NODES[n.t].g === 3) return this.smash(p, n, w, at);
    const d = NODES[n.t], q = w.gather[d.g], amount = Array.isArray(q) ? Math.max(1, Math.round((q[0] + Math.floor(this.rand() * (q[1] - q[0] + 1))) * (d.rate ?? 1))) : q * (d.rate ?? 1), left = n.left ?? d.hp;
    this.around(p.x, p.z, { t: 'fx', k: d.g === 0 ? 'wood' : d.g === 1 ? 'stone' : 'leaf', p: [at.x, at.y, at.z], n: n.i, by: p.id, l: amount < 1 ? left : Math.max(0, left - amount) }, 60);
    if (amount < 1) return this.toast(p, 'Use a pickaxe or a rock for this');
    if (!n.alive) return;
    this.wear(p);
    n.left = (n.left ?? d.hp) - amount;
    if (!p.bot) this.gain(p, d.gives, Math.min(amount, n.left + amount)); else if (p.stock) { const id = d.gives === 'iron_ore' ? 'iron_bar' : d.gives; p.stock[id] = Math.min(400, (p.stock[id] ?? 0) + amount); }
    if (d.drops && n.nuts && !p.bot && n.left > 0 && (n.shook ?? 0) < D.NUT_SHAKE.most && this.rand() < D.NUT_SHAKE.chance) { // a blow shakes a coconut loose now and then
      n.shook = (n.shook ?? 0) + 1; const a = this.rand() * 6.28319, r = 1 + this.rand() * 1.2; this.dropBag(n.x + Math.sin(a) * r, n.y, n.z + Math.cos(a) * r, [D.makeSlot(d.drops[0], 1)], 180, '', true);
    }
    if (n.left <= 0 && d.felled && !p.bot) { const [lo, hi] = d.felled; this.gain(p, 'leaf', lo + Math.floor(this.rand() * (hi - lo + 1))); } // the crown comes down within reach
    if (n.left <= 0) { this.depleteNode(n, p); if (d.drops && n.nuts && !p.bot) { const [id, lo, hi] = d.drops, a = Math.atan2(n.x - p.x, n.z - p.z) + .6, r = Math.min(3, d.h * .4), k = Math.max(0, lo + Math.floor(this.rand() * (hi - lo + 1)) - (n.shook ?? 0)); if (k) this.dropBag(n.x + Math.sin(a) * r, n.y, n.z + Math.cos(a) * r, [D.makeSlot(id, k)], 180, '', true); } n.shook = 0; } // a palm throws down the coconuts it still has
  }
  depleteNode(n, p) {
    n.alive = false; n.left = undefined;
    this.regrow.push([this.now + NODES[n.t].time * (.8 + this.rand() * .5), n]);
    this.all({ t: 'node', i: n.i, a: 0, r: p ? Math.atan2(n.x - p.x, n.z - p.z) : 0 });
  }
  skin(p, a, knife) {
    const k = ANIMALS[a.k]; if (!a.dead || a.parts <= 0) return;
    const part = 1 / k.parts; a.parts--;
    if (p.bot) { if (a.parts <= 0) this.removeAnimal(a); return; }
    for (const [id, n] of Object.entries(k.loot)) {
      const all = Math.round(n * (knife && id !== 'bone' ? 1.5 : 1));
      this.gain(p, id, Math.round(all * part * (k.parts - a.parts)) - Math.round(all * part * (k.parts - a.parts - 1)));
    }
    if (a.parts <= 0) this.removeAnimal(a);
  }
  removeAnimal(a) { this.animals.delete(a.id); this.all({ t: 'gone', id: a.id }); this.animalsBack ??= []; this.animalsBack.push([this.now + ANIMALS[a.k].time, a.k]); }

  // ------------------------------------------------------------ bags and containers
  dropBag(x, y, z, items, secs, name = '', loose = false) {
    for (const b of this.bags.values()) if (!b.name && !name && !b.loose && !loose && Math.hypot(b.x - x, b.z - z) < 1.6 && Math.abs(b.y - y) < 1.5) {
      for (const s of items) { const left = D.give(b.inv, s); if (left) b.inv.push({ ...s, n: left }); }
      b.till = Math.max(b.till, this.now + secs); this.contChanged('b', b.id); return b;
    }
    const b = { id: this.id(), x, y: Math.max(this.w.ground(x, z, y), -.1), z, inv: [], till: this.now + secs, name };
    for (const s of items) { const left = D.give(b.inv, s); if (left) b.inv.push({ ...s, n: left }); }
    if (loose) b.loose = true;
    this.bags.set(b.id, b); this.all({ t: 'bag', b: this.pubBag(b) });
    return b;
  }
  pubBag(b) { const o = [b.id, b.x, b.y, b.z]; if (b.loose) o.push(b.inv.filter(Boolean).map(s => s.id)); return o; }
  collect(p, b) { // loose things go straight into the pockets
    let moved = false;
    b.inv.forEach((s, i) => { if (!s) return; const left = D.give(p.inv, s); if (left < s.n) { moved = true; this.tell(p, { t: 'got', id: s.id, n: s.n - left }); } if (left) s.n = left; else b.inv[i] = null; });
    if (moved) this.sendInv(p);
    if (!b.inv.some(Boolean)) { this.bags.delete(b.id); this.all({ t: 'bagx', id: b.id }); }
    else if (this.now > (p.fullAt ?? 0)) { p.fullAt = this.now + 4; this.toast(p, 'Inventory full'); }
  }
  container(p) { // the container this player has open, if still in reach
    const o = p.open; if (!o) return null;
    const c = o.k === 'b' ? this.bags.get(o.id) : this.w.structs.get(o.id);
    if (!c?.inv || Math.hypot(c.x - p.x, c.z - p.z) > REACH || Math.abs(c.y - p.y) > 4) { p.open = null; this.tell(p, { t: 'shut' }); return null; }
    return c;
  }
  contMsg(o, c) { return { t: 'cont', k: o.k === 'b' ? 'bag' : c.k, id: o.id, inv: c.inv, name: c.name ?? '', lit: !!c.lit, ...(c.k === 'toolbox' && { need: this.w.upkeep(c), low: c.low ?? [] }) }; }
  contChanged(k, id) {
    for (const p of this.players) if (p.open?.k === k && p.open.id === id) {
      const c = k === 'b' ? this.bags.get(id) : this.w.structs.get(id);
      if (c) this.tell(p, this.contMsg(p.open, c)); else { p.open = null; this.tell(p, { t: 'shut' }); }
    }
  }
  touched(p) { // after items moved
    const o = p.open; if (!o) return;
    if (o.k === 'b') { const b = this.bags.get(o.id); if (b && !b.inv.some(Boolean)) { this.bags.delete(b.id); this.all({ t: 'bagx', id: b.id }); } }
    this.contChanged(o.k, o.id);
  }

  // ------------------------------------------------------------ structures
  pubStruct(s) { const o = { s: s.s, k: s.k, o: s.o, m: s.m, hp: Math.round(s.hp) }; if (s.g) o.g = s.g; else { o.x = s.x; o.z = s.z; o.r = s.r; } o.y = s.y; if (s.k === 'coop' && s.inv) o.n = D.birds(s.inv); if (s.k === 'net' && s.inv) o.n = D.fishIn(s.inv); if (s.k === 'collector') o.n = Math.round(s.lv ?? 0); if (s.auth) o.auth = s.auth; if (s.open) o.open = 1; if (s.lit) o.lit = 1; if (s.lock) o.lock = s.lock; return o; } // a code is never sent
  machines() { // every gas station has a recycler that belongs to nobody (owner 0): anyone may use it, nobody can break or take it
    for (const st of this.w.sites) if (st.t === 'station') {
      const [a, b, fa, fb] = STATION.machine, c = Math.cos(st.rot), n = Math.sin(st.rot), x = st.x + a * c + b * n, z = st.z - a * n + b * c, r = Math.atan2(fa * c + fb * n, -fa * n + fb * c), y = st.y + .02;
      const old = [...this.w.structs.values()].find(s => s.k === 'recycler' && !s.o && Math.hypot(s.x - st.x, s.z - st.z) < 25);
      if (!old) this.addStruct({ k: 'recycler', x, y, z, r }, 0); else if (Math.hypot(old.x - x, old.z - z) > .5) { this.w.remove(old.s); Object.assign(old, { x, y, z, r }); this.w.add(old); } // a world saved when it stood elsewhere: carried over, with what is in it
    }
  }
  addStruct(c, pid, tier = 0, extra) {
    const s = { s: this.nextSid++, k: c.k, o: pid, m: tier, hp: STRUCTS[c.k].hp[tier], y: c.y, ...extra };
    if (c.k === 'foundation') for (const n of this.w.nodesNear((c.g[0] + .5) * D.CELL, (c.g[1] + .5) * D.CELL, 2)) if (NODES[n.t].pick) this.depleteNode(n);
    if (c.g) s.g = c.g; else { s.x = c.x; s.z = c.z; s.r = c.r; }
    if (STRUCTS[c.k].slots) s.inv = Array(STRUCTS[c.k].slots).fill(null);
    if (c.k === 'toolbox') s.auth = [pid]; if (c.g) s.free = D.TOOLBOX.grace * 60;
    this.w.add(s); this.all({ t: 'st', s: this.pubStruct(s) });
    return s;
  }
  dropStruct(s) {
    this.w.remove(s.s);
    const gone = [s, ...this.w.collapse(s.x, s.z)];
    for (const g of gone) {
      const items = g.inv?.filter(Boolean); g.inv = null;
      if (items?.length) this.dropBag(g.x, g.y, g.z, items, 300);
      this.contChanged('s', g.s);
    }
    this.all({ t: 'stx', l: gone.map(g => g.s) });
  }
  hitStruct(s, sd, by, blow = false) { // tools only break loose things, weapons nothing at all. Walls, doors and floors fall to dynamite alone, or to blows inside your own toolbox
    if (by?.bot && !by.enemy) return;
    if (!s.o) { if (by && !by.bot && this.now > (by.tipAt ?? 0)) { by.tipAt = this.now + 8; this.toast(by, 'This machine is bolted down, nobody can break it'); } return; }
    const mine = by && this.friendOf(by)(s.o);
    if (blow && by && !by.bot && this.w.may(s.x, s.z, by.pid) === true) { // inside a toolbox you have opened anything can be knocked down: every blow in a row hits twice as hard as the one before
      if (!sd[0] && !sd[1] && this.def(by).weapon) return this.weaponTip(by);
      const c = by.wreck; by.wreck = c && c.s === s.s && this.now - c.at < D.WRECK.gap ? { s: s.s, n: Math.min(c.n + 1, 20), at: this.now } : { s: s.s, n: 0, at: this.now };
      return this.harm(s, Math.max(D.WRECK.least, sd[0], sd[1]) * 2 ** by.wreck.n);
    }
    if (STRUCTS[s.k].place && (mine || !(s.lock || this.w.sheltered(s)))) { if (!sd[0] && by && this.def(by).weapon) this.weaponTip(by); return this.harm(s, sd[0]); } // what stands inside a house is safe too
    if (by && !by.bot && !mine && this.now > (by.tipAt ?? 0)) { by.tipAt = this.now + 8; this.toast(by, 'Only dynamite breaks this'); }
  }
  harm(s, d) {
    if (!d || !s.o || !this.w.structs.has(s.s)) return; // what belongs to nobody stands for ever, dynamite or not
    s.hp -= d;
    if (s.hp <= 0) { this.dropStruct(s); this.around(s.x, s.z, { t: 'fx', k: 'break', p: [s.x, s.y + 1, s.z] }); }
    else this.around(s.x, s.z, { t: 'sthp', s: s.s, hp: Math.round(s.hp) }, 60);
  }

  blast(c) {
    const B = D.BLAST, { x, y, z } = c; this.bombs.delete(c.id); this.all({ t: 'boom', id: c.id, p: [x, y, z] });
    const reached = [...this.actors.values(), ...this.animals.values()].filter(a => a.hp > 0 && !a.dead).map(a => { const up = a.k ? ANIMALS[a.k].h / 2 : a.sleep ? .3 : 1; return [a, Math.hypot(a.x - x, a.y + up - y, a.z - z), up]; }).filter(q => q[1] < B.reach)
      .map(([a, d, up]) => [a, B.dmg * (1 - d / B.reach) * (this.w.clear(x, y, z, a.x, a.y + up, a.z) ? 1 : .35)]); // a wall in between helps
    const main = this.w.structs.get(c.s), gap = (v, a, b) => Math.max(a - v, 0, v - b), owners = new Set();
    const side = this.w.near(x, z, 2).filter(s => s !== main && s.box.some(b => Math.hypot(gap(x, b[0], b[3]), gap(y, b[1], b[4]), gap(z, b[2], b[5])) < B.r));
    if (main) { owners.add(main.o); this.harm(main, B.wall); }
    for (const s of side) { owners.add(s.o); this.harm(s, B.wall * B.side); }
    for (const b of [...this.boats.values()]) { const d = Math.max(0, this.w.aside(b, x, z)); if (d < 4 && Math.abs(y) < 3) this.hitBoat(b, 300 * (1 - d / 4), c.by); }
    for (const o of owners) { const r = this.known.get(o); if (r?.bot) r.raid = this.now + 150; }
    for (const a of this.actors.values()) if (a.bot && a.hp > 0 && owners.has(a.pid) && a !== c.by) { a.enemy = c.by; a.enemyAt = this.now; } // blowing up a house is an attack on its owner
    for (const [a, d] of reached) this.hurt(a, d, c.by, 'Dynamite');
  }

  // ------------------------------------------------------------ tribes
  sendTribe(p) {
    const t = this.tribes.get(p.tribe);
    this.tell(p, { t: 'tribe', tribe: t ? { id: t.id, name: t.name, boss: t.boss === p.pid, pids: t.who, who: t.who.map(pid => { const a = this.players.find(q => q.pid === pid); return { pid, name: this.known.get(pid)?.name ?? '?', id: a?.id ?? 0, boss: pid === t.boss }; }) } : null });
  }
  tribeChanged(t) { for (const p of this.players) if (p.tribe === t.id) this.sendTribe(p); this.roster(); }
  leaveTribe(p) {
    const t = this.tribes.get(p.tribe); p.tribe = 0;
    if (!t) return;
    t.who = t.who.filter(i => i !== p.pid);
    if (!t.who.length) this.tribes.delete(t.id); else { if (t.boss === p.pid) t.boss = t.who[0]; this.tribeChanged(t); }
    this.metaChanged(p); this.sendTribe(p); this.roster();
  }

  // ------------------------------------------------------------ the clock
  tick(dt = 1 / D.TICK) {
    this.now += dt; this.tickNo++;
    for (const a of this.actors.values()) {
      if (a.bot) updateBot(this, a, dt);
      if (a.reload && this.now >= a.reload) {
        a.reload = 0; const s = this.held(a);
        if (s && ITEMS[s.id].kind === 'gun') { const it = ITEMS[s.id], room = D.magOf(s.id) - s.a, n = a.bot ? room : Math.min(room, D.count(a.inv, it.ammo)); if (n > 0) { if (!a.bot) D.take(a.inv, it.ammo, n); s.a += n; this.sendInv(a); } } // fills the magazine with what there is
      }
      if (a.eat && this.now >= a.eat) this.swallow(a);
      if (a.hp > 0) { a.hist.push([this.now, a.x, a.y, a.z]); if (a.hist.length > 16) a.hist.shift(); }
    }
    for (const a of this.animals.values()) { updateAnimal(this, a, dt); a.hist.push([this.now, a.x, a.y, a.z]); if (a.hist.length > 16) a.hist.shift(); }
    this.moveBoats(dt); this.moveArrows(dt);
    for (const b of this.bombs.values()) if (this.now >= b.at) this.blast(b);
    // loose things on the ground wait to be picked up with E; walking over them takes nothing
    this.snapshot(this.tickNo % D.SNAP_EVERY !== 0);
    if (this.tickNo % 10 === 0) this.slow(10 * dt);
  }
  swallow(p) {
    const i = p.eatFrom ?? p.sel; p.eat = 0; p.eatFrom = undefined; const s = p.inv[i], it = s && ITEMS[s.id]; if (it?.kind !== 'food') return;
    if (--s.n <= 0) p.inv[i] = null;
    this.sendInv(p); p.food = Math.min(100, p.food + (it.fill ?? 0)); p.water = Math.min(100, p.water + (it.water ?? 0)); this.tellNeeds(p);
    if (it.heal < 0) p.hurtAt = this.now; if (!it.heal) return;
    if (it.heal > 0) { p.hp = Math.min(HP_MAX, p.hp + it.heal); this.tell(p, { t: 'hp', hp: p.hp, heal: it.heal }); }
    else { this.toast(p, 'Raw meat hurts! Cook it on a campfire'); p.hp = Math.max(0, p.hp + it.heal); this.tell(p, { t: 'hp', hp: p.hp, d: -it.heal }); if (p.hp <= 0) this.die(p, null, 'raw meat'); }
  }
  moveArrows(dt) {
    for (const a of this.arrows.values()) {
      const vy = a.vy - 9 * dt, mx = a.vx * dt, my = (a.vy + vy) / 2 * dt, mz = a.vz * dt, L = Math.hypot(mx, my, mz) || .001, dx = mx / L, dy = my / L, dz = mz / L;
      const wall = this.w.ray(a.x, a.y, a.z, dx, dy, dz, L), hit = this.trace(a.by, a.x, a.y, a.z, dx, dy, dz, wall ? wall.d : L, { fat: .1 });
      a.t += dt;
      if (hit || wall || a.t > 5 || a.y < -1.5) {
        this.arrows.delete(a.id); const d = hit ? hit.d : wall ? wall.d : 0;
        this.around(a.x, a.z, { t: 'arrowx', id: a.id, p: [a.x + dx * d, a.y + dy * d, a.z + dz * d], h: hit ? hit.who.id : 0, s: wall && !hit ? 1 : 0 });
        if (hit) this.hurt(hit.who, a.dmg * (hit.head ? D.HEAD.shot : 1), a.by, 'Bow'); else if (wall?.type === 'struct') this.hitStruct(wall.ref, a.sd, a.by);
        continue;
      }
      a.x += mx; a.y += my; a.z += mz; a.vy = vy;
    }
  }
  slow(dt) { // twice a second
    this.regrow = this.regrow.filter(([t, n]) => {
      if (t > this.now || (n.on !== undefined && !this.w.nodes[n.on]?.alive)) return true; // a drum on top comes back only onto the one under it
      if (this.w.near(n.x, n.z, 1).length || [...this.actors.values()].some(a => Math.hypot(a.x - n.x, a.z - n.z) < 2.5)) return true;
      n.alive = true; this.all({ t: 'node', i: n.i, a: 1 }); return false;
    });
    if (this.animalsBack?.length) this.animalsBack = this.animalsBack.filter(([t, k]) => t > this.now || (spawnAnimals(this, k), false));
    for (const a of this.animals.values()) if (a.dead && this.now - a.deadAt > 75) this.removeAnimal(a);
    for (const b of this.bags.values()) if (this.now > b.till) { this.bags.delete(b.id); this.all({ t: 'bagx', id: b.id }); this.contChanged('b', b.id); }
    const wet = this.raining(); if (wet) for (const s of this.w.structs.values()) if (s.k === 'collector' && !((s.lv ?? 0) >= 100) && !this.w.sheltered(s)) this.fill(s, dt * wet * 100 / D.COLLECTOR.full);
    for (const s of this.w.structs.values()) if (s.inv && D.BURN[s.k]) this.burn(s, dt); else if (s.k === 'recycler' && s.inv) this.recycle(s, dt); else if (s.k === 'coop' && s.inv) this.coop(s, dt); else if (s.k === 'net' && s.inv) this.fish(s, dt); else if (s.shutAt && this.now > s.shutAt && ![...this.actors.values()].some(a => a.hp > 0 && Math.hypot(a.x - s.x, a.z - s.z) < .9)) this.swingDoor(s, false); // bots close up behind them
    for (const a of [...this.actors.values()]) if (a.sleep && this.now > a.sleep) { this.actors.delete(a.id); this.all({ t: 'gone', id: a.id }); }
    for (const p of this.players) {
      if (p.hp > 0 && p.open) this.container(p);
      if (p.hp > 0) this.needs(p, dt);
      if (p.hp > 0 && !p.boat && this.w.h(p.x, p.z) < -9.5) this.hurt(p, 4, null, ''); // strong currents far from the island
    }
    if (this.tickNo % (D.TICK * 60) === 0) { this.decay(); this.upkeep(60); }
  }
  fill(s, n) { // water in a rain collector, more or less
    s.lv = Math.max(0, Math.min(100, (s.lv ?? 0) + n)); if (n < 0 || Math.abs(s.lv - (s.told ?? -9)) >= 4 || s.lv >= 100) { s.told = s.lv; this.all({ t: 'coop', s: s.s, n: Math.round(s.lv) }); }
  }
  fish(s, dt) { // swims into the net by itself
    const n = D.fishIn(s.inv); if (n !== s.was) { s.was = n; this.all({ t: 'coop', s: s.s, n }); }
    if (n >= D.NET.max) return; s.lay = (s.lay ?? 20 * this.rand()) + dt; if (s.lay < D.NET.every) return; s.lay = 0;
    const r = this.rand(), id = this.w.fresh(s.x, s.z) ? r < .45 ? 'raw_salmon' : 'raw_sardine' : r < .12 ? 'raw_tuna' : r < .4 ? 'raw_salmon' : 'raw_sardine';
    if (!D.give(s.inv, D.makeSlot(id))) this.contChanged('s', s.s);
  }
  upkeep(secs) { // toolboxes pay for what stands around them; what nobody pays for falls apart
    const T = D.TOOLBOX, day = secs / D.DAY;
    for (const b of this.w.boxes) {
      const need = this.w.upkeep(b), was = (b.low ?? []).join(); b.debt ??= {}; b.low = [];
      for (const [k, n] of Object.entries(need)) {
        const owe = (b.debt[k] ?? 0) + n * day, whole = Math.floor(owe), left = whole ? D.take(b.inv, k, whole) : D.count(b.inv, k) ? 0 : 1;
        b.debt[k] = left ? Math.min(1, owe) : owe - whole; if (left) b.low.push(k);
      }
      if (b.low.length && b.low.join() !== was) for (const p of this.players) if (b.auth.includes(p.pid)) this.toast(p, `Your toolbox needs ${b.low.map(k => ITEMS[k].name.toLowerCase()).join(' and ')}. The base is falling apart`);
      this.contChanged('s', b.s);
    }
    for (const s of [...this.w.structs.values()]) if (s.g && this.w.structs.has(s.s) && !this.known.get(s.o)?.bot) { // bots look after their houses themselves
      if (s.free > 0) { s.free -= secs; continue; }
      const b = this.w.boxAt(s.x, s.z); if (b && !b.low.includes(D.TIER_ITEM[s.m])) continue;
      s.hp -= STRUCTS[s.k].hp[s.m] * day / T.days[s.m]; if (s.hp <= 0) this.dropStruct(s); else this.around(s.x, s.z, { t: 'sthp', s: s.s, hp: Math.round(s.hp) }, 60);
    }
  }
  recycle(s, dt) { // tubes and signs become scrap and iron, one after the other, without any fuel
    const i = s.inv.findIndex(q => q && D.RECYCLE[q.id]), on = i >= 0;
    if (on !== !!s.lit) { s.lit = on; this.all({ t: 'lit', s: s.s, l: on ? 1 : 0 }); this.contChanged('s', s.s); }
    if (!on) { s.work = 0; return; }
    s.work = (s.work ?? 0) + dt; const id = s.inv[i].id, [out, secs] = D.RECYCLE[id]; if (s.work < secs) return;
    s.work = 0; D.take(s.inv, id, 1);
    for (const [k, n] of out) { const left = D.give(s.inv, D.makeSlot(k, n)); if (left) this.dropBag(s.x + 1, s.y, s.z, [D.makeSlot(k, left)], 180); }
    this.contChanged('s', s.s); if (this.conns.size) this.around(s.x, s.z, { t: 'fx', k: 'metal', p: [s.x, s.y + 1, s.z] }, 30);
  }
  burn(s, dt) {
    const table = D.BURN[s.k], i = s.inv.findIndex(q => q && table[q.id]), fuel = s.inv.some(q => q?.id === 'wood');
    const lit = i >= 0 && (fuel || s.heat > 0);
    if (lit !== !!s.lit) { s.lit = lit; this.all({ t: 'lit', s: s.s, l: lit ? 1 : 0 }); this.contChanged('s', s.s); }
    if (!lit) { s.work = 0; return; }
    if (!(s.heat > 0)) { D.take(s.inv, 'wood', 1); D.give(s.inv, D.makeSlot('charcoal')); s.heat = 4; }
    s.heat -= dt; s.work = (s.work ?? 0) + dt;
    const [out, secs] = table[s.inv[i].id];
    if (s.work >= secs) {
      s.work = 0; const id = s.inv[i].id; D.take(s.inv, id, 1);
      if (D.give(s.inv, D.makeSlot(out))) this.dropBag(s.x + 1, s.y, s.z, [D.makeSlot(out)], 180);
    }
    this.contChanged('s', s.s);
  }
  coop(s, dt) { // hens lay eggs; with a rooster around chicks hatch
    const C = D.COOP, [h, r, e] = D.birds(s.inv);
    if (h && e < C.eggs) { s.lay = (s.lay ?? 0) + dt * h; if (s.lay >= C.egg) { s.lay -= C.egg; D.give(s.inv, D.makeSlot('raw_egg')); } }
    if (h && r && h + r < C.max) { s.hatch = (s.hatch ?? 0) + dt; if (s.hatch >= C.hatch) { s.hatch = 0; D.give(s.inv, D.makeSlot(this.rand() < .75 ? 'hen' : 'rooster')); } }
    const n = D.birds(s.inv), k = n.join(); if (k !== s.was) { s.was = k; this.all({ t: 'coop', s: s.s, n }); this.contChanged('s', s.s); }
  }
  tellNeeds(p) { this.tell(p, { t: 'need', f: p.food, w: p.water }); }
  needs(p, dt) { // hunger and thirst. Wounds heal slowly, faster when you are well fed, not at all when you starve; an empty stomach never takes the last bit of health
    const N = D.NEEDS, run = !p.boat && !p.horse && p.flags & 2 ? 1.5 : 1, was = Math.ceil(p.hp); p.food = Math.max(0, p.food - dt * 100 / N.food * run); p.water = Math.max(0, p.water - dt * 100 / N.water * run);
    if (!p.food || !p.water) { if (p.hp > N.floor) p.hp = Math.max(N.floor, p.hp - N.hurt * dt * ((p.food ? 0 : 1) + (p.water ? 0 : 1))); }
    else if (p.hp > 0 && p.hp < HP_MAX && this.now - p.hurtAt > N.rest) p.hp = Math.min(HP_MAX, p.hp + (p.food > N.good && p.water > N.good ? N.heal : N.slow) * dt);
    if (!p.bot) { const O = D.OXYGEN, sub = !p.noclip && D.underwater(this.w, p); p.air = Math.max(0, Math.min(100, (p.air ?? 100) + dt * 100 * (sub ? -1 / O.secs : 1 / O.back))); // breath held under water
      if (sub && !p.air && p.hp > 0) { p.choke = (p.choke ?? 0) + dt; if (p.choke >= 1) { p.choke -= 1; this.hurt(p, O.hurt / (1 - D.armorPts(p.eq) / 100), null, 'drowning'); } } else p.choke = 0; }
    if (Math.ceil(p.hp) !== was) this.tell(p, { t: 'hp', hp: p.hp });
    const k = Math.ceil(p.food) * 101 + Math.ceil(p.water); if (k !== p.needKey) { p.needKey = k; this.tellNeeds(p); }
  }
  decay() {
    const t = this.wall();
    for (const a of this.actors.values()) if (a.bot) { const r = this.known.get(a.pid); if (r) r.on = t; }
    for (const p of this.players) { const r = this.known.get(p.pid); if (r) r.on = t; const tr = this.tribes.get(p.tribe); if (tr) for (const id of tr.who) { const q = this.known.get(id); if (q) q.on = t; } }
    for (const s of [...this.w.structs.values()]) if (s.o && this.w.structs.has(s.s) && t - num(this.known.get(s.o)?.on) > D.DECAY_MS) this.dropStruct(s);
    for (const b of [...this.boats.values()]) if (t - num(this.known.get(b.o)?.on) > D.DECAY_MS && !b.seats.some(Boolean)) this.sink(b);
    for (const r of [...this.known.values()]) if (r.bot && t - num(r.on) > D.DECAY_MS) this.known.delete(r.pid);
  }

  // ------------------------------------------------------------ positions, 14 bytes each
  snapshot(nearOnly) { // nearOnly: just for the player on this computer
    const U = D.POS;
    for (const c of this.conns.values()) {
      const p = c.p; if (!p || (nearOnly && !c.here) || c.busy?.()) continue;
      const l = [];
      for (const a of this.actors.values()) if (a !== p && Math.hypot(a.x - p.x, a.z - p.z) < D.VIEW_DIST) l.push(a);
      for (const a of this.animals.values()) if (Math.hypot(a.x - p.x, a.z - p.z) < (a.rider ? D.VIEW_DIST : a.coat ? 125 : 95)) l.push(a);
      const sea = [...this.boats.values()].filter(b => Math.hypot(b.x - p.x, b.z - p.z) < D.VIEW_DIST + 10);
      const v = new DataView(new ArrayBuffer(11 + (l.length + sea.length) * 14)); let o = 11;
      v.setUint8(0, 1); v.setFloat64(1, this.now); v.setUint16(9, l.length + sea.length);
      for (const b of sea) { // a boat is long: its direction is sent twice as finely
        v.setUint16(o, b.id); v.setUint8(o + 2, D.BOAT.num); v.setInt16(o + 3, Math.round(b.x * U)); v.setInt16(o + 7, Math.round(b.z * U)); v.setUint16(o + 9, Math.round(((b.yaw % 6.28319 + 6.28319) % 6.28319) / 6.28319 * 65536) & 65535); v.setUint8(o + 13, Math.ceil(Math.max(0, b.hp) / D.BOAT.hp * 255)); o += 14;
      }
      for (const a of l) {
        const s = !a.k && a.inv[a.sel], dead = a.k ? a.dead : a.hp <= 0;
        v.setUint16(o, a.id); v.setUint8(o + 2, a.k ? ANIMALS[a.k].num : 1);
        v.setInt16(o + 3, Math.round(a.x * U)); v.setInt16(o + 5, Math.round(a.y * U)); v.setInt16(o + 7, Math.round(a.z * U));
        v.setUint8(o + 9, Math.round(((a.yaw % 6.28319 + 6.28319) % 6.28319) / 6.28319 * 256) & 255);
        v.setInt8(o + 10, Math.round((a.pitch || 0) * 80));
        v.setUint8(o + 11, (dead ? 128 : 0) | (a.k ? (a.air ? 1 : 0) : (a.boat ? a.row ? 14 : 15 : a.sit ? 11 + a.sit : a.flags & 15) | (a.reload ? 16 : 0) | (a.eat ? 32 : 0) | (a.sleep ? 64 : 0)));
        v.setUint8(o + 12, s ? D.ITEM_NUM[s.id] : a.coat ? a.coat + (a.kept ? 8 : 0) + (a.rider ? 16 : 0) : a.carry ? D.ITEM_NUM[a.carry] : 0);
        v.setUint8(o + 13, Math.ceil(Math.max(0, a.hp) / (a.k ? ANIMALS[a.k].hp : HP_MAX) * 255));
        o += 14;
      }
      c.send(v.buffer);
    }
  }

  // ------------------------------------------------------------ saving
  remember(p) {
    const r = this.known.get(p.pid); if (!r) return;
    Object.assign(r, { learnt: p.learnt ?? r.learnt ?? [], name: p.name, hp: Math.round(p.hp), food: Math.round(p.food), water: Math.round(p.water), boat: p.boat ? 1 : 0, horse: p.horse ? 1 : 0, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(2), inv: p.inv, eq: p.eq, kills: p.kills, deaths: p.deaths, tribe: p.tribe, look: p.look, at: this.wall(), on: this.wall() });
  }
  save() {
    for (const p of this.players) this.remember(p);
    const t = this.wall(), owners = new Set([...this.w.structs.values()].map(s => s.o));
    return {
      v: D.PROTOCOL, seed: this.w.seed, at: t, nextPid: this.nextPid, nextSid: this.nextSid, nextTribe: this.nextTribe,
      players: [...this.known.values()].filter(r => owners.has(r.pid) || t - num(r.on) < 30 * 864e5),
      structs: [...this.w.structs.values()].map(s => ({ ...this.pubStruct(s), inv: s.inv, free: s.free > 0 ? Math.round(s.free) : undefined, code: s.code, pass: s.pass, debt: s.debt })),
      boats: [...this.boats.values()].map(b => ({ o: b.o, x: +b.x.toFixed(2), z: +b.z.toFixed(2), r: +b.yaw.toFixed(3), hp: Math.round(b.hp) })),
      horses: [...this.animals.values()].filter(a => a.kept && !a.dead && t - num(a.used) < D.HORSE.days * 864e5).sort((a, b) => b.used - a.used).slice(0, D.HORSE.most).map(a => ({ x: +a.x.toFixed(2), y: +a.y.toFixed(2), z: +a.z.toFixed(2), r: +a.yaw.toFixed(2), hp: Math.round(a.hp), c: a.coat, u: a.used })),
      tribes: [...this.tribes.values()], sleep: [...this.actors.values()].filter(a => a.sleep && a.hp > 0).map(a => [a.pid, Math.round(a.sleep - this.now)]),
    };
  }
  load(s) { // comes from disk or from the previous host, so check everything
    if (!s || ![2, 3, 4, 5, 6, 7, 8, 9, 10, 11, D.PROTOCOL].includes(s.v) || s.seed !== this.w.seed) return;
    if (s.v < D.ISLAND) s = moveOld(this, s); else if (s.v < 11 && s.structs?.length) { // the caves have grown, then the roads, the desert and the stations came: only a base that would now stand in stone, in the ground, in the air or on a road is moved
      const w = this.w, C = D.CELL, off = new Set(); if (s.v >= 9) for (const q of s.structs) if (q?.k === 'foundation' && Array.isArray(q.g)) { const l = [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]].map(([a, b]) => w.h((q.g[0] + a) * C, (q.g[1] + b) * C)); if (q.y < Math.max(...l) - .15 || q.y > Math.min(...l) + 3.2 || (s.v === 10 && (w.road((q.g[0] + .5) * C, (q.g[1] + .5) * C) < 6 || w.blocked((q.g[0] + .5) * C, (q.g[1] + .5) * C, 1)))) off.add(q.g[0] + ',' + q.g[1]); }
      s = moveOld(this, s, s.v < 9 ? w.grown : (x, z) => off.has(Math.floor(x / C) + ',' + Math.floor(z / C)) || (w.grown(x, z) && w.blocked(x, z, .5)));
    }
    this.nextPid = int(s.nextPid, 1, 1e9); this.nextSid = int(s.nextSid, 1, 1e9); this.nextTribe = int(s.nextTribe, 1, 1e9);
    for (const r of s.players ?? []) if (r && Number.isInteger(r.pid) && typeof r.key === 'string') this.known.set(r.pid, { ...r, name: cleanName(r.name), look: D.cleanLook(r.look), home: r.bot ? cleanHome(r.home) : undefined, raid: 0 });
    for (const t of s.tribes ?? []) if (t && Number.isInteger(t.id) && Array.isArray(t.who) && t.who.length) this.tribes.set(t.id, { id: t.id, name: cleanName(t.name), boss: t.boss | 0, who: t.who.map(i => i | 0) });
    const now = this.wall();
    for (const q of s.structs ?? []) {
      const d = own(STRUCTS, q?.k) && STRUCTS[q.k]; if (!d || !Number.isInteger(q.s) || !Number.isFinite(q.y)) continue;
      if (now - num(this.known.get(q.o)?.on, now) > D.DECAY_MS) continue;
      const m = int(q.m, 0, d.hp.length - 1), o = { s: q.s, k: q.k, o: q.o | 0, m, hp: Math.max(1, Math.min(d.hp[m], num(q.hp, 1))), y: q.y, open: !!q.open && !this.known.get(q.o)?.bot };
      if (d.place) { if (![q.x, q.z].every(Number.isFinite)) continue; Object.assign(o, { x: q.x, z: q.z, r: num(q.r) }); }
      else if (Array.isArray(q.g) && q.g.length === 4 && q.g.every(Number.isInteger)) o.g = q.g; else continue;
      if (d.slots) o.inv = D.cleanInv(q.inv, d.slots); if (q.k === 'collector') o.lv = Math.max(0, Math.min(100, num(q.n)));
      if (d.lock && (q.lock || (s.v === 2 && q.k === 'door'))) o.lock = 1; // in version 2 every door was locked
      const ids = l => Array.isArray(l) ? l.filter(Number.isInteger).slice(0, 200) : [];
      if (o.lock && q.lock === 2 && isCode(q.code)) Object.assign(o, { lock: 2, code: q.code, pass: ids(q.pass) });
      if (q.k === 'toolbox') { o.auth = ids(q.auth); o.debt = {}; for (const k of D.TOOLBOX.takes) o.debt[k] = Math.max(0, Math.min(1, num(q.debt?.[k]))); }
      if (o.g) o.free = s.v < 5 ? 3 * 3600 : Math.max(0, Math.min(3 * 3600, num(q.free))); // bases from before get three hours to find a toolbox
      this.w.add(o); this.nextSid = Math.max(this.nextSid, o.s + 1);
      if (o.k === 'foundation') for (const n of this.w.nodesNear(o.x, o.z, 2.2)) { n.alive = false; this.regrow.push([60, n]); }
    }
    for (const p of s.structs?.length ? [...this.w.structs.values()] : []) if (this.w.structs.has(p.s) && !this.w.supported(p)) this.w.remove(p.s);
    for (const b of Array.isArray(s.boats) ? s.boats.slice(0, 200) : []) if (b && [b.x, b.z, b.r].every(Number.isFinite) && now - num(this.known.get(b.o)?.on, now) < D.DECAY_MS && !this.w.afloat(b.x, b.z, b.r, null, .05)) this.addBoat({ x: b.x, z: b.z, r: b.r, hp: Math.max(1, Math.min(D.BOAT.hp, num(b.hp, 1))) }, b.o | 0);
    for (const q of Array.isArray(s.horses) ? s.horses.slice(0, D.HORSE.most) : []) if (q && [q.x, q.y, q.z].every(Number.isFinite) && now - num(q.u) < D.HORSE.days * 864e5) Object.assign(newAnimal(this, 'horse', q.x, this.w.ground(q.x, q.z, q.y + .3), q.z), { yaw: num(q.r), hp: Math.max(1, Math.min(ANIMALS.horse.hp, num(q.hp, 1))), coat: int(q.c, 1, 5), kept: true, used: num(q.u) });
    for (const [pid, secs] of Array.isArray(s.sleep) ? s.sleep.filter(Array.isArray) : []) { // bodies of those who left a moment ago
      const rec = this.known.get(pid), left = Math.min(D.SLEEP, num(secs)) - (now - num(s.at)) / 1000; if (!rec || left <= 0 || !(num(rec.hp) > 0) || !Array.isArray(rec.inv)) continue;
      const p = this.makeActor(false, rec.name); Object.assign(p, { pid, key: rec.key, conn: null, look: rec.look, kills: num(rec.kills), deaths: num(rec.deaths), tribe: this.tribes.has(rec.tribe) ? rec.tribe : 0 });
      this.restore(p, rec); this.lieDown(p, left); this.actors.set(p.id, p);
    }
  }
}
const REACH = D.REACH_USE + 1.2;

// ---------------------------------------------------------------- what a client may ask for
const isCode = c => typeof c === 'string' && /^\d{4}$/.test(c);
const ONLY = { coop: [id => ITEMS[id].kind === 'live' || id === 'raw_egg', 'Only hens, roosters and eggs go into the coop'], toolbox: [id => D.TOOLBOX.takes.includes(id), 'The toolbox takes wood, stone and iron bars'], net: [id => D.NET.fish.includes(id), 'Only raw fish goes into the net'] };
const welcome = (sim, p, id) => { const c = p.open && sim.container(p), r = c && ONLY[c.k]; if (!r || r[0](id)) return true; sim.toast(p, r[1]); return false; };
const area = (sim, p, a) => a === 'inv' ? p.inv : a === 'cont' ? sim.container(p)?.inv : null;
const hand = (p, i) => { if (Number.isInteger(i) && i >= 0 && i < D.HOTBAR && i !== p.sel) { p.sel = i; p.reload = 0; p.eat = 0; } };
const OPS = {
  ping(p, m) { this.tell(p, { t: 'pong', c: m.c }); },
  async dev(p, m) { // proof that this is the game's maker: the host's word, signed with the private dev key
    if (p.dev || !p.dare || typeof m.sig !== 'string' || m.sig.length > 200) return;
    try {
      const key = await crypto.subtle.importKey('jwk', D.DEV_PUB, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), sig = Uint8Array.from(atob(m.sig), c => c.charCodeAt(0));
      if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, new TextEncoder().encode(D.DEV_WORD(p.dare)))) return;
    } catch { return; }
    p.dev = true; p.noclip = false; p.fast = 1; this.tell(p, { t: 'dev' });
  },
  kill(p) { if (p.hp > 0 && !p.sleep) { p.hp = 0; this.tell(p, { t: 'hp', hp: 0 }); this.die(p, null, 'their own hand'); } },
  cheat(p, m) {
    if (!p.dev) return;
    if (m.k === 'noclip') { p.noclip = !!m.on; p.top = undefined; if (!p.noclip) p.nofall = this.now + 30; } // a fall right after flying does not hurt
    else if (m.k === 'speed') p.fast = [1, 2, 4].includes(m.n) ? m.n : 1;
    else if (m.k === 'fill') { p.hp = HP_MAX; p.food = p.water = p.air = 100; this.tell(p, { t: 'hp', hp: p.hp, heal: 1 }); this.tellNeeds(p); }
  },
  respawn(p, m) {
    if (p.hp > 0 || this.now - p.deadAt < 2.5) return;
    const b = this.w.structs.get(m.bed); this.fresh(p, b?.k === 'bed' && b.o === p.pid ? b : null); p.waitTp = true; p.budget = 4;
    this.tell(p, { t: 'spawn', x: p.x, y: p.y, z: p.z }); this.tell(p, { t: 'hp', hp: p.hp }); this.sendInv(p); this.metaChanged(p);
  },
  atk(p, m) {
    if (Number.isInteger(m.s) && m.s >= 0 && m.s < D.HOTBAR && m.s !== p.sel) { p.sel = m.s; p.reload = 0; p.eat = 0; }
    this.attack(p, num(m.y), Math.max(-1.56, Math.min(1.56, num(m.p))), Math.max(this.now - .7, Math.min(this.now, num(m.rt, this.now))), num(m.c, 1));
  },
  sw(p) { if (this.now - (p.swAt ?? 0) > .25) { p.swAt = this.now; this.around(p.x, p.z, { t: 'swing', id: p.id }, 60); } },
  reload(p) { this.reload(p); },
  scope(p, m) { // a scope from the bag onto a rifle: the one in the hand, else the first without one
    const i = m.i, s = Number.isInteger(i) && i >= 0 && i < p.inv.length ? p.inv[i] : null, sc = s && ITEMS[s.id].sc; if (!sc) return;
    const fits = q => q && ITEMS[q.id].rail; let g = fits(p.inv[p.sel]) ? p.sel : p.inv.findIndex(q => fits(q) && !q.sc); if (g < 0) g = p.inv.findIndex(fits);
    if (g < 0) return this.toast(p, 'You have no rifle a scope fits on'); const gun = p.inv[g], old = gun.sc; if (old === sc) return this.toast(p, `That ${ITEMS[gun.id].name.toLowerCase()} has this scope already`);
    p.inv[i] = null; gun.sc = sc; if (old) D.give(p.inv, D.makeSlot('scope' + old)); this.sendInv(p); this.toast(p, `${ITEMS[s.id].name} on the ${ITEMS[gun.id].name.toLowerCase()}`);
  },
  unscope(p, m) { const g = m.g, gun = Number.isInteger(g) && g >= 0 && g < p.inv.length ? p.inv[g] : null; if (!gun?.sc) return; if (!p.inv.includes(null)) return this.toast(p, 'No room in your bag for the scope'); D.give(p.inv, D.makeSlot('scope' + gun.sc)); delete gun.sc; this.sendInv(p); },
  eat(p, m) {
    if (m.bag) { const s = Number.isInteger(m.s) && p.inv[m.s]; if (!s || ITEMS[s.id]?.kind !== 'food' || p.eat || p.hp <= 0) return; p.eatFrom = m.s; p.eat = this.now + 1.1; return; } // a double click in the inventory: eaten from where it lies, just as slowly
    if (Number.isInteger(m.s) && m.s >= 0 && m.s < D.HOTBAR) p.sel = m.s;
    if (this.def(p).kind === 'food' && !p.eat) { p.eatFrom = undefined; p.eat = this.now + 1.1; }
  },
  mv(p, m) { // move n items from slot (a,i) to slot (b,j)
    const get = (k, i) => k === 'eq' ? (SLOTS.includes(i) ? [p.eq, i] : null) : (o => o && Number.isInteger(i) && i >= 0 && i < o.length ? [o, i] : null)(area(this, p, k));
    const A = get(m.a, m.i), B = get(m.b, m.j); if (!A || !B || (A[0] === B[0] && A[1] === B[1])) return;
    const s = A[0][A[1]], t = B[0][B[1]]; if (!s) return;
    const fits = (q, k, i) => !q || k !== 'eq' || ITEMS[q.id].slot === i;
    const n = Math.max(1, Math.min(s.n, m.n | 0 || s.n)), max = ITEMS[s.id].stack;
    if (!fits(s, m.b, m.j) || (m.b === 'cont' && m.a !== 'cont' && !welcome(this, p, s.id)) || (m.a === 'cont' && m.b !== 'cont' && t && t.id !== s.id && !welcome(this, p, t.id))) return;
    if (t && t.id === s.id && max > 1) { const k = Math.min(n, max - t.n); t.n += k; s.n -= k; if (!s.n) A[0][A[1]] = null; }
    else if (!t && n < s.n) { B[0][B[1]] = { ...s, n }; s.n -= n; }
    else if (n === s.n && fits(t, m.a, m.i)) { B[0][B[1]] = s; A[0][A[1]] = t ?? null; }
    this.afterMove(p, m.a === 'eq' || m.b === 'eq');
  },
  qm(p, m) { // quick move: to the open container, onto the body, or into the bag
    const from = m.a === 'eq' ? p.eq : area(this, p, m.a), s = from && (m.a === 'eq' ? SLOTS.includes(m.i) : Number.isInteger(m.i)) && from[m.i]; if (!s) return;
    const c = this.container(p), it = ITEMS[s.id]; let left;
    if (m.a !== 'inv') left = D.give(p.inv, s);
    else if (c) { if (!welcome(this, p, s.id)) return; left = D.give(c.inv, s); }
    else if (it.kind === 'armor') { const old = p.eq[it.slot]; p.eq[it.slot] = s; p.inv[m.i] = old; return this.afterMove(p, true); }
    else { // hotbar <-> backpack
      const hot = m.i < D.HOTBAR, a = hot ? D.HOTBAR : 0, b = hot ? INV : D.HOTBAR;
      for (let j = a; j < b; j++) if (!p.inv[j]) { p.inv[j] = s; p.inv[m.i] = null; break; }
      return this.afterMove(p);
    }
    if (left) s.n = left; else from[m.i] = null;
    this.afterMove(p, m.a === 'eq');
  },
  drop(p, m) {
    const from = m.a === 'eq' ? (SLOTS.includes(m.i) ? p.eq : null) : Number.isInteger(m.i) ? area(this, p, m.a) : null, s = from?.[m.i]; if (!s) return;
    const n = Math.max(1, Math.min(s.n, m.n | 0 || s.n)), kind = ITEMS[s.id].animal;
    if (kind) for (let i = 0; i < n; i++) { const q = this.rand() * 1.2 - .6, x = p.x - Math.sin(p.yaw + q) * 1.2, z = p.z - Math.cos(p.yaw + q) * 1.2; newAnimal(this, kind, x, this.w.ground(x, z, p.y), z).tame = this.now + 20; } // a live bird walks off
    else { // lies in front of the player until somebody picks it up
      const q = [1.4, .7, 0].find(q => { const x = p.x - Math.sin(p.yaw) * q, z = p.z - Math.cos(p.yaw) * q, g = this.w.ground(x, z, p.y + .3); return !q || (Math.abs(g - p.y) < 1.3 && this.w.clear(p.x, p.y + 1, p.z, x, g + .4, z)); });
      this.dropBag(p.x - Math.sin(p.yaw) * q, p.y, p.z - Math.cos(p.yaw) * q, [{ ...s, n }], 240, '', true).still = true;
    }
    s.n -= n; if (!s.n) from[m.i] = null;
    this.afterMove(p, m.a === 'eq');
  },
  craft(p, m) {
    const r = D.RECIPES.find(q => q.id === m.id); if (!r) return;
    if (!D.knows(p.learnt, r.id)) return this.toast(p, D.UNLOCK[r.id].by ? `Learn to make a rifle at a workbench first` : `Unlock it at a workbench first`);
    if (r.near && !this.w.near(p.x, p.z, 2).some(s => s.k === r.near && Math.hypot(s.x - p.x, s.z - p.z) < 4.5)) return this.toast(p, `Stand next to a ${STRUCTS[r.near].name.toLowerCase()}`);
    if (!D.hasAll(p.inv, r.cost)) return this.toast(p, 'Not enough materials');
    for (const [k, n] of Object.entries(r.cost)) D.take(p.inv, k, n);
    this.gain(p, r.id, r.n);
  },
  learn(p, m) { // pays scrap at a workbench once; known for good after that
    const u = D.UNLOCK[m.id]; if (!u?.scrap || p.bot) return; p.learnt ??= [];
    if (p.learnt.includes(m.id)) return this.toast(p, 'You know this already', false);
    if (!this.w.near(p.x, p.z, 2).some(s => s.k === 'workbench' && Math.hypot(s.x - p.x, s.z - p.z) < 4.5)) return this.toast(p, 'Stand next to a workbench');
    if (D.count(p.inv, 'scrap') < u.scrap) return this.toast(p, `You need ${u.scrap} scrap metal`);
    D.take(p.inv, 'scrap', u.scrap); p.learnt = [...p.learnt, m.id]; this.remember(p);
    this.sendInv(p); this.tell(p, { t: 'learnt', l: p.learnt }); this.toast(p, `You can make the ${ITEMS[m.id].name.toLowerCase()} now${ITEMS[m.id].ammo ? ', and its cartridges' : ''}`, false);
  },
  build(p, m) { // what the building plan makes, and loose things from the hand
    const c = m.c, d = c && own(STRUCTS, c.k) && STRUCTS[c.k]; if (!d || !Number.isFinite(c.y)) return;
    const plan = !!this.def(p).plan && D.PLAN.includes(c.k), cost = plan ? D.planCost(c.k) : null;
    if (this.players.length && [...this.w.structs.values()].filter(s => s.o === p.pid).length >= D.MAX_STRUCTS_EACH) return this.toast(p, 'You have built the maximum');
    let q;
    if (d.place) {
      if ((this.held(p)?.id !== c.k && !plan) || ![c.x, c.z].every(Number.isFinite)) return;
      if (c.k === 'net' || c.k === 'boat') c.y = 0; if (p.boat) return this.toast(p, 'Get out of the boat first');
      if (c.k === 'boat' && [...this.boats.values()].filter(b => b.o === p.pid).length >= D.BOAT.each) return this.toast(p, `You have ${D.BOAT.each} boats already`);
      if (c.k === 'bed' && [...this.w.structs.values()].filter(s => s.k === 'bed' && s.o === p.pid).length >= D.MAX_BEDS) return this.toast(p, `You have ${D.MAX_BEDS} beds already`);
      q = { k: c.k, x: c.x, y: c.y, z: c.z, r: num(c.r) };
    } else {
      if (!plan || !Array.isArray(c.g) || c.g.length !== 4 || !c.g.every(Number.isInteger) || c.g[2] < 0 || c.g[2] > 6 || c.g[3] < 0 || c.g[3] > 3) return;
      q = { k: c.k, g: [...c.g], y: this.trueY(c) };
      if (q.y === null) return this.toast(p, 'Needs a foundation or a wall under it');
    }
    const x = q.g ? (q.g[0] + .5) * D.CELL : q.x, z = q.g ? (q.g[1] + .5) * D.CELL : q.z;
    if (Math.hypot(x - p.x, z - p.z) > D.REACH_BUILD + 2.5) return;
    const err = this.w.check(q, this.friendOf(p), p.pid); if (err) return this.toast(p, err);
    if (cost) { const short = Object.entries(cost).find(([id, n]) => D.count(p.inv, id) < n); if (short) return this.toast(p, `You need ${short[1]} ${ITEMS[short[0]].name.toLowerCase()}`); for (const [id, n] of Object.entries(cost)) D.take(p.inv, id, n); }
    else { const s = this.held(p); if (--s.n <= 0) p.inv[p.sel] = null; }
    if (c.k === 'boat') { this.addBoat(q, p.pid); this.toast(p, 'Press E to get in. Hold a paddle to row', false); } else this.addStruct(q, p.pid); this.sendInv(p);
    if (c.k === 'toolbox') this.toast(p, 'Put wood, stone and iron bars in it, or the base falls apart', false);
    if (c.k === 'bed') this.toast(p, 'You can wake up here after you die', false);
    if (c.k === 'foundation' && !p.boxTip && !this.w.boxAt(x, z)) { p.boxTip = true; this.toast(p, 'Place a toolbox too, or the base will slowly fall apart', false); }
    this.around(p.x, p.z, { t: 'fx', k: 'build', p: [x, q.y + .5, z] }, 50);
  },
  upgrade(p, m) {
    const s = this.w.structs.get(m.s), d = s && STRUCTS[s.k]; if (!d || d.place || !this.def(p).build || !this.inReach(p, s)) return;
    const may = this.w.may(s.x, s.z, p.pid); if (may === false) return this.toast(p, 'Only those who opened the toolbox can build here');
    if (!may && !this.friendOf(p)(s.o)) return this.toast(p, 'This is not your base');
    const full = d.hp[s.m], fix = s.hp < full, to = fix ? s.m : s.m + 1; // repair first
    if (to >= d.hp.length) return this.toast(p, 'Already iron, the strongest', false);
    const it = D.TIER_ITEM[to], n = fix ? Math.max(1, Math.ceil(d.cost[to] * .5 * (1 - s.hp / full))) : d.cost[to], name = ITEMS[it].name.toLowerCase() + (to === 2 && n > 1 ? 's' : '');
    if (D.count(p.inv, it) < n) return this.toast(p, `You need ${n} ${name}${fix ? ' to repair' : ''}`);
    D.take(p.inv, it, n); s.m = to; s.hp = d.hp[to];
    this.sendInv(p); this.all({ t: 'st', s: this.pubStruct(s) });
    this.around(s.x, s.z, { t: 'fx', k: 'build', p: [s.x, s.y + 1, s.z] }, 50);
  },
  demolish(p, m) {
    const b = this.boats.get(m.boat); if (b) { // carried away in one piece, if nobody sits in it
      if (!this.def(p).build || this.w.aside(b, p.x, p.z) > REACH) return; if (!this.friendOf(p)(b.o)) return this.toast(p, 'This is not your boat'); if (b.seats.some(Boolean)) return this.toast(p, 'Somebody sits in it'); this.sink(b); return this.gain(p, 'boat', 1);
    }
    const s = this.w.structs.get(m.s); if (!s || !this.def(p).build || !this.inReach(p, s)) return;
    if (!this.friendOf(p)(s.o)) return this.toast(p, 'This is not your base');
    const d = STRUCTS[s.k], lock = s.lock; this.dropStruct(s); if (lock) this.gain(p, lock === 2 ? 'code_lock' : 'lock', 1);
    if (d.place) this.gain(p, s.k, 1); else this.gain(p, 'wood', d.cost[0] / 2);
  },
  use(p, m) { // E
    if (p.boat) return this.leaveBoat(p);
    if (m.k === 'h') { // up onto a horse, or down
      if (p.horse) return this.unmount(p); const a = this.animals.get(m.id); if (!a || a.dead || !ANIMALS[a.k].ride || a.rider || Math.hypot(a.x - p.x, a.z - p.z) > 4 || Math.abs(a.y - p.y) > 2.5) return; return this.mount(p, a);
    }
    if (p.horse && m.k === 'o') return;
    if (m.k === 'o') { const b = this.boats.get(m.id); if (b && this.w.aside(b, p.x, p.z) < D.REACH_USE && Math.abs(p.y) < 3) this.board(p, b); return; }
    if (m.k === 'b') {
      const b = this.bags.get(m.id); if (!b || Math.hypot(b.x - p.x, b.z - p.z) > REACH) return;
      if (b.loose) return this.collect(p, b);
      p.open = { k: 'b', id: b.id }; return this.tell(p, this.contMsg(p.open, b));
    }
    if (m.k === 'a') { const a = this.animals.get(m.id); if (a && Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < 3.6 && !a.dead && ANIMALS[a.k].live) { this.removeAnimal(a); this.gain(p, ANIMALS[a.k].live, 1); } return; } // live birds only: a dead animal has to be chopped
    if (m.k === 'w') { // a drink
      const x = num(m.x, 1e9), z = num(m.z, 1e9); if (this.now < (p.sipAt ?? 0) || Math.hypot(x - p.x, z - p.z) > REACH || this.w.h(x, z) > .05) return; p.sipAt = this.now + .5;
      if (!this.w.fresh(x, z)) return this.toast(p, 'Salt water. Drink from a river or a lake, or eat fruit');
      p.water = Math.min(100, p.water + 25); this.tellNeeds(p); return this.around(x, z, { t: 'fx', k: 'drink', p: [x, 0, z] }, 30);
    }
    if (m.k === 'n') {
      const n = this.w.nodes[m.id]; if (!n?.alive || !NODES[n.t].pick || Math.hypot(n.x - p.x, n.z - p.z) > REACH) return;
      this.gain(p, NODES[n.t].gives, n.left ?? NODES[n.t].hp); return this.depleteNode(n, p);
    }
    const s = this.w.structs.get(m.id); if (!s || !this.inReach(p, s)) return;
    const mine = s.lock === 2 ? s.o === p.pid || s.pass.includes(p.pid) : this.friendOf(p)(s.o);
    if (s.lock && !mine && !(s.k === 'door' && this.w.indoors(s, p.x, p.z))) return s.lock === 2 ? this.tell(p, { t: 'code', s: s.s }) : this.toast(p, 'Locked'); // from the inside every door opens, so nobody is trapped
    if (s.k === 'door' || s.k === 'gate') return this.swingDoor(s, !s.open);
    if (s.k === 'collector') { // a drink of rain water
      if ((s.lv ?? 0) < D.COLLECTOR.sip) return this.toast(p, 'Empty. It fills up when it rains'); if (this.now < (p.sipAt ?? 0)) return; p.sipAt = this.now + .5;
      this.fill(s, -D.COLLECTOR.sip); p.water = Math.min(100, p.water + D.COLLECTOR.water); this.tellNeeds(p); return this.around(s.x, s.z, { t: 'fx', k: 'drink', p: [s.x, s.y + 1, s.z] }, 30);
    }
    if (s.inv) {
      if (!mine) { // no reaching through walls
        const dx = s.x - p.x, dy = s.y + STRUCTS[s.k].h * .6 - p.y - D.eye(p), dz = s.z - p.z, l = Math.hypot(dx, dy, dz) || 1, h = this.w.ray(p.x, p.y + D.eye(p), p.z, dx / l, dy / l, dz / l, l);
        if (h && h.ref !== s && h.type === 'struct' && !STRUCTS[h.ref.k].place) return;
      }
      if (s.auth && !s.auth.includes(p.pid)) { s.auth.push(p.pid); this.all({ t: 'st', s: this.pubStruct(s) }); this.toast(p, 'You can build around this toolbox now', false); }
      p.open = { k: 's', id: s.s }; this.tell(p, this.contMsg(p.open, s));
    }
  },
  lock(p, m) { // put a lock on a door or a chest
    hand(p, m.i); const s = this.w.structs.get(m.s); if (this.def(p).kind !== 'lock' || !s || !STRUCTS[s.k].lock || !this.inReach(p, s)) return;
    if (!this.friendOf(p)(s.o)) return this.toast(p, 'This is not yours');
    const kind = this.def(p).code ? 2 : 1, old = s.lock; if (kind === 2 && !isCode(m.code)) return this.toast(p, 'The code has four digits');
    if (old && (kind === 1 || (old === 2 && s.o !== p.pid))) return this.toast(p, 'It already has a lock', false);
    if (old !== 2) { const q = this.held(p); if (--q.n <= 0) p.inv[p.sel] = null; if (old) this.gain(p, 'lock', 1); } // a new code for the same lock costs nothing
    s.lock = kind; if (kind === 2) { s.code = m.code; s.pass = [p.pid]; }
    this.sendInv(p); this.all({ t: 'st', s: this.pubStruct(s) }); this.toast(p, kind === 2 ? 'Locked. Whoever knows the code can open it' : 'Locked. You and your tribe can open it', false);
    this.around(s.x, s.z, { t: 'fx', k: 'lock', p: [s.x, s.y + 1, s.z] }, 50);
  },
  code(p, m) { // typed into a code lock
    const s = this.w.structs.get(m.s); if (s?.lock !== 2 || !this.inReach(p, s)) return;
    if (this.now < (p.codeAt ?? 0)) return this.toast(p, `Wrong too often. Wait ${Math.ceil(p.codeAt - this.now)} seconds`);
    if (String(m.code) !== s.code) { p.codeBad = (p.codeBad ?? 0) + 1; p.codeAt = this.now + (p.codeBad % 4 ? .5 : 60); this.around(s.x, s.z, { t: 'fx', k: 'wrong', p: [s.x, s.y + 1, s.z] }, 30); return this.toast(p, 'Wrong code'); }
    p.codeBad = 0; if (!s.pass.includes(p.pid)) s.pass.push(p.pid); this.around(s.x, s.z, { t: 'fx', k: 'lock', p: [s.x, s.y + 1, s.z] }, 30); OPS.use.call(this, p, { k: 's', id: s.s });
  },
  bomb(p, m) { // stick dynamite to what the player looks at
    hand(p, m.i); if (this.def(p).kind !== 'bomb' || this.now < p.cd) return;
    const y = num(m.y), a = Math.max(-1.56, Math.min(1.56, num(m.p))), c = Math.cos(a), dx = -Math.sin(y) * c, dy = Math.sin(a), dz = -Math.cos(y) * c;
    const h = this.w.ray(p.x, p.y + D.eye(p), p.z, dx, dy, dz, D.REACH_USE); if (!h) return this.toast(p, 'Stick it to a wall or a door');
    p.cd = this.now + .8; const q = this.held(p); if (--q.n <= 0) p.inv[p.sel] = null; this.sendInv(p);
    const b = { id: this.id(), by: p, x: h.x - dx * .1, y: h.y - dy * .1, z: h.z - dz * .1, s: h.type === 'struct' ? h.ref.s : 0, at: this.now + D.BLAST.fuse };
    this.bombs.set(b.id, b); this.all({ t: 'dyn', d: [b.id, b.x, b.y, b.z, D.BLAST.fuse] }); this.toast(p, `${D.BLAST.fuse} seconds. Run!`);
  },
  shut(p) { p.open = null; },
  chat(p, m) {
    const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!text || this.now - (p.chatAt ?? -9) < .8) return;
    p.chatAt = this.now; const o = { t: 'chat', n: p.name, id: p.id, text, tr: m.tribe && p.tribe ? 1 : 0 };
    if (o.tr) for (const q of this.players) { if (q.tribe === p.tribe) this.tell(q, o); } else this.all(o);
  },
  tribe(p, m) {
    const t = this.tribes.get(p.tribe);
    if (m.op === 'new') {
      if (t) return; const name = cleanName(m.name);
      const n = { id: this.nextTribe++, name, boss: p.pid, who: [p.pid] };
      this.tribes.set(n.id, n); p.tribe = n.id; this.metaChanged(p); this.sendTribe(p); this.roster();
    } else if (m.op === 'invite') {
      const q = this.actors.get(m.id); if (!t || !q || q === p) return;
      if (q.bot) return this.toast(p, `${q.name} declined`);
      if (q.tribe) return this.toast(p, `${q.name} is already in a tribe`);
      this.invites.set(q.pid, t.id); this.tell(q, { t: 'invite', from: p.name, tribe: t.name }); this.toast(p, `Invited ${q.name}`, false);
    } else if (m.op === 'accept') {
      const n = this.tribes.get(this.invites.get(p.pid)); this.invites.delete(p.pid); if (!n || t) return;
      n.who.push(p.pid); p.tribe = n.id; this.metaChanged(p); this.tribeChanged(n);
    } else if (m.op === 'leave') this.leaveTribe(p);
    else if (m.op === 'kick' && t?.boss === p.pid && m.pid !== p.pid && t.who.includes(m.pid)) {
      const q = this.players.find(a => a.pid === m.pid);
      if (q) { this.leaveTribe(q); this.toast(q, `You were removed from ${t.name}`); } else { t.who = t.who.filter(i => i !== m.pid); this.tribeChanged(t); }
    }
  },
};
Sim.prototype.afterMove = function (p, worn) { this.sendInv(p); this.touched(p); if (worn) this.metaChanged(p); };
Sim.prototype.swingDoor = function (s, open) { s.open = open; s.shutAt = 0; this.w.rebox(s); this.all({ t: 'door', s: s.s, o: open ? 1 : 0, p: [s.x, s.y + 1, s.z] }); };
Sim.prototype.inReach = (p, s) => Math.hypot(s.x - p.x, s.z - p.z) < REACH + 2.2 && Math.abs(s.y + 1 - p.y) < 6;
Sim.prototype.trueY = function (c) { // never trust the height a client sends
  const [gx, gz, L] = c.g, w = this.w;
  if (c.k === 'foundation') {
    if (L !== 0) return null;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = w.floorAt(gx + a, gz + b, 0); if (f) return f.y; }
    return Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]].map(([a, b]) => w.h((gx + a) * D.CELL, (gz + b) * D.CELL))) + .12;
  }
  if (c.k === 'floor') return L ? w.floorBase(gx, gz, L) : null;
  if (c.k === 'stairs') return w.floorAt(gx, gz, L)?.y ?? null;
  for (const [a, b] of w.edgeCells(c.g)) { const f = w.floorAt(a, b, L); if (f) return f.y; }
  const under = w.edgeBelow(c.g); return under ? under.y + D.STOREY : null; // a wall on top of a wall, no ceiling needed
};
