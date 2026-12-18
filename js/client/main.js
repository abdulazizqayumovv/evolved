// Input, the local player, and messages from the host.
import * as D from '../shared/defs.js';
import { World, rayBody } from '../shared/world.js';
import { Net, store } from '../net.js';
import { View, HIT } from './scene.js';
import { UI } from './ui.js';
import { makeIcons, Person, itemMesh } from './models.js';
import { play, wake, volume, wilds, nature } from './sound.js';

const { ITEMS, STRUCTS, NODES, ANIMALS, EYE, SLOTS } = D, $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), DEBUG = Q.has('debug');
let LAG = .2; // others are drawn this many seconds in the past, so their moves look smooth
const USUAL = { sens: 100, vol: 60, fx: 100, wild: 100, gfx: 'auto', sharp: 100, light: 100, fps: false }, set = { ...USUAL, ...store.get('fs-set') }; if (set.high === false) set.gfx = 'low'; delete set.high; // high: how it was kept before there were levels
let token = store.get('fs-token' + (Q.get('p') ?? '')); if (!token) { token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); store.set('fs-token' + (Q.get('p') ?? ''), JSON.stringify(token)); }

const me = { id: 0, pid: 0, x: 0, y: 5, z: 0, vx: 0, vy: 0, vz: 0, ground: true, yaw: 0, pitch: 0, hp: 100, food: 100, water: 100, energy: 100, tired: false, sit: 0, boat: 0, seat: 0, horse: 0, hy: 0, hv: 0, hw: 0, inv: Array(D.INV).fill(null), eq: {}, sel: 0, kills: 0, deaths: 0 };
const world = new World(), metas = new Map(), keys = {}, rides = new Map(); // rides: person -> the horse under them
const G = { me, world, roster: [], tribe: null, cont: null, piece: 'foundation', grave: null, on: false,
  near: k => world.near(me.x, me.z, 2).some(s => s.k === k && Math.hypot(s.x - me.x, s.z - me.z) < 4.5),
  friend: pid => pid === me.pid || !!G.tribe?.pids.includes(pid),
  mates: () => [...view.ents.values()].filter(e => e.mate && !e.dead), lock: () => lock() };
const view = new View($('c'), world, set.gfx, set.sharp), ui = new UI(G, m => net.send(m));
let net, off = null, clock = null, wallAt = 0, wallLocal = 0, lastMove = 0, lastRec = 0, locked = false, zoom = 0, back = 3.4, sway = [0, 0], shake = 0, jolt = 0, bob = 0, dip = 0, sag = 0, stepAt = 0, target = null, ghost = null;
let eyeH = EYE; const oar = { n: 0, on: false, side: 1 }; // how high the eyes are now; the own paddle: strokes so far
const act = { swing: 1, next: 0, draw: 0, drawing: false, reload: 0, reloadT: 0, recoil: 0, eat: 0, down: false, alt: false };
const loud = () => volume(set.vol / 100, set.fx / 100, set.wild / 100); loud(); view.light2 = set.light / 100;

// ---------------------------------------------------------------- menu
$('name').value = store.get('fs-name') ?? ''; const invite = Q.get('world'); if (invite) $('code').value = invite.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 12);
const status = t => { $('status').textContent = t; };
const enter = (room, pub, solo) => { const n = $('name').value.trim(); store.set('fs-name', JSON.stringify(n)); net.name = n || 'Survivor'; wake(); ui.open(null); $('play').disabled = $('solo').disabled = true; net.play(room, pub, solo).catch(e => { console.error(e); lost('Something went wrong: ' + e.message); }); };
$('start').onsubmit = e => { e.preventDefault(); enter('w1', true); };
$('tune').onclick = () => ui.open('settings'); $('solo').onclick = () => enter('solo', false, true); // an island of your own, without bots
$('private').onsubmit = e => { e.preventDefault(); const c = $('code').value.replace(/[^a-z0-9]/gi, '').toLowerCase(); if (c.length < 3) return status('A world code needs at least 3 letters or numbers.'); enter('x' + c, false); };
function lost(text) { G.on = false; $('play').disabled = $('solo').disabled = false; if (view.self) view.self.g.visible = false; document.body.classList.add('menu'); $('hud').hidden = true; for (const id of ['dead', 'moving']) $(id).hidden = true; ui.open(null); document.exitPointerLock?.(); status(text); stage(); }

// what the character looks like: [skin, hair, hair colour, beard]
const lookKey = 'fs-look' + (Q.get('p') ?? ''); let face = D.cleanLook(store.get(lookKey) ?? D.randomLook());
const choose = (i, v) => { const n = [D.SKINS, D.HAIRS, D.HAIR_COLORS, D.BEARDS][i].length; face[i] = (v + n) % n; faces(); };
function faces() {
  store.set(lookKey, face);
  net && (net.look = [...face]); actors[0]?.setLook(face); $('hair').textContent = D.HAIRS[face[1]]; $('beard').textContent = D.BEARDS[face[3]];
  for (const [id, i, l, name] of [['haircols', 2, D.HAIR_COLORS, 'Hair colour'], ['skins', 0, D.SKINS, 'Skin colour']]) { const box = $(id); if (!box.children.length) box.append(...l.map((c, k) => { const b = document.createElement('button'); b.type = 'button'; b.style.background = '#' + c.toString(16).padStart(6, '0'); b.ariaLabel = `${name} ${k + 1}`; b.onclick = () => choose(i, k); return b; })); [...box.children].forEach((b, k) => b.ariaPressed = k === face[i]); }
}
for (const b of document.querySelectorAll('#look [data-i]')) b.onclick = () => choose(+b.dataset.i, face[b.dataset.i] + +b.dataset.d);
$('dice').onclick = () => { face = D.randomLook(); faces(); };

// your character and a knight standing on the shore behind the menu
let actors = [];
function stage() {
  let best = null, bs = -1e9; for (let a = 0; a < 6.28; a += .05) for (let r = D.WORLD * .25; r < D.WORLD * .48; r += 6) { const x = Math.cos(a) * r, z = Math.sin(a) * r, h = world.h(x, z); if (h < 1.2 || h > 2.4 || world.slope(x, z) > .2 || world.blocked(x, z, 4)) continue; const ux = -Math.cos(a), uz = -Math.sin(a); let sc = 0; for (let k = 20; k < 120; k += 10) sc += Math.min(30, world.h(x + ux * k, z + uz * k)) * .6; for (let k = 2; k < 14; k += 2) sc -= Math.abs(world.h(x + ux * k, z + uz * k) - h) * 6 + world.nodesNear(x + ux * k, z + uz * k, 3.2).length * 22 + (world.blocked(x + ux * k, z + uz * k, 2) ? 40 : 0); sc -= Math.max(0, world.h(x - ux * 5, z - uz * 5)) * 3; if (sc > bs) { bs = sc; best = [x, z, a]; } }
  const [x, z, a] = best, yaw = Math.PI / 2 - a; me.x = x; me.z = z; view.cam.position.set(x - Math.cos(a) * -1.5, world.h(x, z) + 1.45, z - Math.sin(a) * -1.5); view.cam.rotation.set(.06, yaw, 0); view.cam.fov = 60; view.cam.updateProjectionMatrix(); stage.yaw = yaw;
  if (!actors.length) { const k = new Person(undefined, !view.ready), n = new Person(face, !view.ready), l = view.outfits = [['leather_pants', 'leather_boots'], ['steel_helmet', 'steel_chest', 'steel_legs', 'steel_boots', 'steel_gloves']]; k.wear(l[1]); k.hold('iron_spear'); n.wear(l[0]); actors = [n, k]; view.onReady = () => actors.forEach(p => p.lod(false)); } // first in few points, then in full
  faces(); actors.forEach(p => view.s.add(p.g)); pose();
}
function pose() { // in the middle of what the menu leaves free
  const yaw = stage.yaw, W = innerWidth || 1, free = Math.min(.7, 480 / W), mid = free * view.cam.aspect * Math.tan(view.cam.fov * Math.PI / 360);
  actors.forEach((p, i) => { const f = i ? 4.6 : 2.15, s = mid * f + (i ? 1.25 : 0), X = view.cam.position.x - Math.sin(yaw) * f + Math.cos(yaw) * s, Z = view.cam.position.z - Math.cos(yaw) * f - Math.sin(yaw) * s; p.g.position.set(X, world.h(X, Z), Z); p.g.rotation.y = yaw + Math.PI + (i ? -.5 : -.1); });
}

// ---------------------------------------------------------------- network
const CODES = { lock: 'lock', wrong: 'wrong', wood: 'wood', stone: 'stone', leaf: 'leaf', blood: 'blood', break: 'break', build: 'build', drink: 'drink', metal: 'metal' }, dist = (x, z) => Math.hypot(x - me.x, z - me.z);
const hostNow = () => performance.now() / 1000 - (off ?? 0), hostWall = () => wallAt + performance.now() - wallLocal;
net = new Net({
  status, lost,
  joined(i) { G.info = i; LAG = i.hosting ? .11 : .2; G.marks = (store.get(markKey()) ?? []).filter(m => [m?.x, m?.z].every(Number.isFinite) && m.n > 0 && m.n < 10); $('where').textContent = i.solo ? 'Single player: this island is yours alone, without bots. It stands still while this menu is open.' : (i.room[0] === 'x' ? `World code: ${i.room.slice(1)}. ` : `Public world ${i.room.slice(1)}. `) + (!i.online ? 'Offline: nobody can join you now.' : i.hosting ? 'You are the host. If you leave, another player takes over.' : 'Connected to another player.'); $('share').hidden = !i.online; },
  moving() { $('moving').hidden = false; G.moving = true; },
  message(d) { if (typeof d !== 'string') return snapshot(d); const m = JSON.parse(d); if (Object.hasOwn(ON, m.t)) ON[m.t](m); },
}, token, '', 'fs-rec' + (Q.get('p') ?? ''));
function snapshot(buf) {
  const v = ArrayBuffer.isView(buf) ? new DataView(buf.buffer, buf.byteOffset, buf.byteLength) : new DataView(buf); if (v.byteLength < 11 || v.getUint8(0) !== 1) return;
  const t = v.getFloat64(1), n = v.getUint16(9), o2 = performance.now() / 1000 - t; off = off === null || o2 - off > .6 ? o2 : Math.min(off + .002, o2); // a host that stalled is simply later
  for (let i = 0, o = 11; i < n; i++, o += 14) {
    const id = v.getUint16(o), kind = v.getUint8(o + 2);
    if (kind === D.BOAT.num) { const b = world.boats.get(id); if (b) { b.hist.push({ t, x: v.getInt16(o + 3) / D.POS, z: v.getInt16(o + 7) / D.POS, yaw: v.getUint16(o + 9) / 65536 * 6.28319 }); if (b.hist.length > 12) b.hist.shift(); b.hp = v.getUint8(o + 13) / 255 * D.BOAT.hp; } continue; }
    let e = view.ents.get(id); if (e && e.kind !== kind) { view.unentity(id); e = null; } if (!e) { e = view.entity(id, kind); if (kind === 1) dress(e); }
    const f = v.getUint8(o + 11); e.hist.push({ t, x: v.getInt16(o + 3) / D.POS, y: v.getInt16(o + 5) / D.POS, z: v.getInt16(o + 7) / D.POS, yaw: v.getUint8(o + 9) / 256 * 6.28319, p: v.getInt8(o + 10) / 80, f }); if (e.hist.length > 12) e.hist.shift(); e.held = v.getUint8(o + 12); e.hp = v.getUint8(o + 13) / 255;
  }
}
function dress(e) { const m = metas.get(e.id); if (!m || e.kind !== 1) return; e.o.setLook(m.l); e.o.wear(m.e); e.o.back(m.b ?? []); view.tag(e, m.n + (e.sleep ? ' · away' : ''), !!(m.tr && m.tr === G.tribe?.id)); }
const redress = () => { for (const e of view.ents.values()) dress(e); };
const markKey = () => 'fs-marks' + D.ISLAND + '-' + (G.info?.solo ? 'solo' : G.info?.room) + (Q.get('p') ?? '');
G.marks = []; G.saveMarks = () => store.set(markKey(), G.marks);
const beds = () => { // the beds of this player, offered after death
  const l = [...world.structs.values()].filter(s => s.k === 'bed' && s.o === me.pid).map(s => [s, G.grave ? Math.hypot(s.x - G.grave[0], s.z - G.grave[1]) : 0]).sort((a, b) => a[1] - b[1]);
  $('beds').replaceChildren(...l.map(([s, d]) => { const b = document.createElement('button'); b.className = 'go'; b.disabled = $('respawn').disabled; b.textContent = `Wake up in your bed (${D.square(s.x, s.z)}, ${Math.round(d)} m away)`; b.onclick = () => { net.send({ t: 'respawn', bed: s.s }); lock(); }; return b; })); $('respawn').classList.toggle('go', !l.length);
};
const ON = {
  code(m) { const s = world.structs.get(m.s); if (s) ui.code(`Code for the ${STRUCTS[s.k].name.toLowerCase()}`, 'Open', c => net.send({ t: 'code', s: m.s, code: c })); },
  welcome(m) {
    for (const id of [...world.structs.keys()]) { world.remove(id); view.unstruct(id); } for (const id of [...view.ents.keys()]) view.unentity(id); for (const id of [...view.bags.keys()]) view.unbag(id); for (const id of [...view.bombs.keys()]) view.unbomb(id); for (const id of [...world.boats.keys()]) ON.boatx({ id }); metas.clear();
    const dead = new Set(m.dead); for (const n of world.nodes) if (n.alive === dead.has(n.i)) { n.alive = !dead.has(n.i); view.node(n); } for (const n of world.nodes) n.left = undefined; for (const [i, l] of m.worn ?? []) world.nodes[i].left = l;
    for (const s of m.structs) { world.add({ ...s, open: !!s.open }); view.struct(world.structs.get(s.s)); } m.bags.forEach(b => view.bag(b)); (m.boats ?? []).forEach(b => ON.boat({ b })); me.boat = me.sit = me.horse = 0; rides.clear(); for (const [h, p] of m.rides ?? []) rides.set(p, h); m.metas.forEach(q => metas.set(q.id, q));
    G.dare = m.dare; G.dev = G.noclip = false; G.fast = 1; devProve(false);
    Object.assign(me, { id: m.id, pid: m.pid, x: m.x, y: m.y, z: m.z, yaw: m.yaw, vx: 0, vy: 0, vz: 0, kills: m.kills, deaths: m.deaths, learnt: m.learnt ?? [] }); off = null; wallAt = m.wall; wallLocal = performance.now(); G.cont = null; if (!net.solo) store.set('fs-world-' + net.room, m.save);
    actors.forEach(p => view.s.remove(p.g)); view.cam.fov = 75; view.cam.updateProjectionMatrix(); document.body.classList.remove('menu'); $('hud').hidden = false; $('moving').hidden = $('dead').hidden = true; $('play').disabled = $('solo').disabled = false; status(''); G.on = true; G.moving = false; ui.hp(me.hp); if (!G.hinted) { G.hinted = true; ui.toast('Press Enter to chat'); } if (!ui.panel) lock();
  },
  inv(m) { const was = me.inv?.[me.sel]?.a ?? 0, sum = (a, b) => { const t = {}; for (const s of [...(a ?? []), ...Object.values(b ?? {})]) if (s?.id) t[s.id] = (t[s.id] ?? 0) + (s.n ?? 1); return t; }, before = me.inv && sum(me.inv, me.eq), after = sum(m.inv, m.eq);
    if (before) for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) { const d = (after[id] ?? 0) - (before[id] ?? 0); if (d && ITEMS[id]) ui.delta(id, d); } // whatever came or went, and how much, under the map
    me.inv = m.inv; me.eq = m.eq; const it = held(); if (it?.kind === 'gun' && me.inv[me.sel].a > was) act.reload = 0; ui.inv(); }, // loaded: the reload is over
  learnt(m) { me.learnt = m.l; record(); if (ui.panel === 'inv') ui.inv(); },
  hp(m) { const was = me.hp; me.hp = m.hp; ui.hp(m.hp); if (m.d) { if (m.by) me.sit = 0; shake = Math.min(1, m.d / 30); play('hurt'); ui.hurt(m.by ? -Math.atan2(-(m.by[0] - me.x), -(m.by[1] - me.z)) + me.yaw : null); } if (m.heal) play('pick'); if (was <= 0 && m.hp > 0) $('dead').hidden = true; },
  dev() { const was = G.dev; G.dev = true; clearTimeout(devProve.t); if (!was) ui.toast('Dev cheats on: F2 noclip, F3 speed, F4 full bars'); },
  need(m) { for (const [k, v] of [['food', m.f], ['water', m.w]]) { if (me[k] > 20 && v <= 20 && G.on) ui.toast(k === 'food' ? 'You are getting hungry' : 'You are thirsty. Drink from a river or a lake'); me[k] = v; } if (Number.isFinite(m.e) && (Math.abs(m.e - me.energy) > 8 || !m.e)) { me.energy = m.e; me.tired = m.e < D.ENERGY.ready; } ui.need(me.food, me.water); },
  boat({ b: q }) { // new, moved by the host, or somebody got in or out
    let b = world.boats.get(q.id); if (!b) { b = { id: q.id, hist: [], v: 0, w: 0, ox: 0, oz: 0, oy: 0 }; world.boats.set(q.id, b); } const was = b.d === me.id && me.id; Object.assign(b, { o: q.o, seats: q.s, d: q.d, hp: q.hp });
    if (q.p) { [b.x, b.z, b.yaw] = q.p; b.v = b.w = b.ox = b.oz = b.oy = 0; b.hist.length = 0; } if (was && q.d !== me.id) b.shift = true; // from now on somebody else moves it: no jump
    const i = q.s.indexOf(me.id); if (i >= 0 && me.id) { if (me.boat !== b.id) { me.boat = b.id; me.sit = 0; me.yaw = b.yaw; play('plank', 9); } me.seat = i; } else if (me.boat === b.id) { me.boat = 0; me.ready = performance.now() / 1000 + .4; }
  },
  ride(m) { // somebody got onto a horse or down from it
    for (const [p, h] of rides) if (h === m.h || p === m.p) rides.delete(p); if (m.p) rides.set(m.p, m.h); const e = view.ents.get(m.h), mine = m.p === me.id; if (e) play(m.p ? 'nicker' : 'step', mine ? 8 : dist(e.x, e.z));
    if (mine) Object.assign(me, { horse: m.h, hy: m.y ?? e?.yaw ?? me.yaw, hv: 0, hw: 0, sit: 0, vx: 0, vy: 0, vz: 0, climb: false }); else if (me.horse === m.h) { me.horse = 0; me.hv = 0; me.sky = 0; me.ready = performance.now() / 1000 + .4; }
  },
  boatx(m) { const b = world.boats.get(m.id); if (b && me.boat === m.id) me.boat = 0; world.boats.delete(m.id); view.unhull(m.id); },
  coop(m) { const s = world.structs.get(m.s); if (s) { s.n = m.n; view.coop(s, m.n); if (s.k !== 'collector') play(s.k === 'net' ? 'splash' : 'cluck', dist(s.x, s.z)); } },
  growl(m) { const e = view.ents.get(m.id); if (e) { e.noise = performance.now() / 1000 + 3; play(e.o.kind, dist(e.x, e.z)); } },
  dead(m) { me.hp = 0; me.sit = 0; G.fell = { t: performance.now() / 1000, eq: SLOTS.map(s => me.eq[s]?.id ?? 0), held: held()?.id ?? 0, yaw: me.yaw }; me.kills = m.kills; me.deaths = m.deaths; G.grave = [me.x, me.z]; record(); play('die'); ui.open(null); ui.chatOn = false; document.exitPointerLock?.(); const d = $('dead'); setTimeout(() => { beds(); d.hidden = me.hp > 0 || !G.on; }, 1500); d.querySelector('p').textContent = m.by ? `Killed by ${m.by}${m.how && !m.by.toLowerCase().endsWith(m.how.toLowerCase()) ? ' · ' + m.how : ''}. Your things are in a bag where you fell.` : m.how ? `Cause: ${m.how}. Your things are in a bag where you fell.` : 'The sea took you.'; $('respawn').disabled = true; setTimeout(() => { $('respawn').disabled = false; beds(); }, 2600); },
  spawn(m) { Object.assign(me, { x: m.x, y: m.y, z: m.z, vx: 0, vy: 0, vz: 0, sel: 0, sit: 0, energy: 100, tired: false }); $('dead').hidden = true; lock(); },
  tp(m) { Object.assign(me, { x: m.x, y: m.y, z: m.z, vx: 0, vy: 0, vz: 0 }); },
  meta(m) { metas.set(m.m.id, m.m); const e = view.ents.get(m.m.id); if (e) dress(e); },
  gone(m) { view.unentity(m.id); metas.delete(m.id); },
  roster(m) { G.roster = m.l; ui.board(); },
  score(m) { me.kills = m.kills; me.deaths = m.deaths; },
  node(m) { const n = world.nodes[m.i], d = NODES[n.t]; n.alive = !!m.a; n.left = undefined; view.node(n, m.r ?? 0); if (!m.a) play(d.metal ? 'metal' : d.tree ? 'crack' : d.g === 0 || d.g === 3 ? 'break' : d.g === 1 ? 'shatter' : 'leaf', dist(n.x, n.z)); },
  st(m) { world.remove(m.s.s); const s = world.add({ ...m.s, open: !!m.s.open }); view.struct(s); },
  stx(m) { for (const id of m.l) { const s = world.remove(id); if (s) view.burst(s.x, s.y + .8, s.z, [0xa97a45, 0x989c99, 0x6b7780][s.m ?? 0], 12, 3, .12); view.unstruct(id); } },
  sthp(m) { const s = world.structs.get(m.s); if (s) s.hp = m.hp; },
  door(m) { const s = world.structs.get(m.s); if (s) { s.open = !!m.o; world.rebox(s); view.struct(s); play('door', dist(s.x, s.z)); } },
  dyn(m) { view.bomb(m.d); play('fuse', dist(m.d[1], m.d[3])); }, boom(m) { view.unbomb(m.id); view.boom(m.p); const d = dist(m.p[0], m.p[2]); play('boom', d); shake = Math.max(shake, Math.min(1.6, 14 / (d + 5))); },
  lit(m) { const s = world.structs.get(m.s); if (s) { s.lit = !!m.l; view.lit(s, s.lit); } },
  bag(m) { view.bag(m.b); }, bagx(m) { view.unbag(m.id); },
  cont(m) { if (!ui.panel || ui.panel === 'inv') { G.cont = m; if (ui.panel !== 'inv') { document.exitPointerLock?.(); ui.open('inv'); } else ui.inv(); } },
  shut() { G.cont = null; if (ui.panel === 'inv') ui.inv(); },
  swing(m) { if (m.id === me.id) return; const e = view.ents.get(m.id); if (e) { e.o.swing?.(m.q); play(e.o.kind === 'bear' ? 'bearhit' : e.o.kind === 'boar' ? 'boarhit' : 'swing', dist(e.x, e.z)); } },
  fx(m) { const [x, y, z] = m.p; if (m.n !== undefined) { const n = world.nodes[m.n]; if (m.l !== undefined) n.left = m.l; view.knock(n); if (m.by === me.id) jolt = 1; } view.burst(x, y, z, { wood: 0xc09257, stone: 0x9aa0a2, leaf: 0x77b843, blood: 0xb3231b, break: 0xa97a45, build: 0xd8c49a, drink: 0xbfe9f2, metal: 0xffd27a }[m.k] ?? 0xffffff, m.k === 'break' ? 24 : 8); if (m.k === 'blood' && m.id === me.id) return; play(CODES[m.k], dist(x, z)); const beast = m.k === 'blood' && view.ents.get(m.id)?.o.kind; if (beast === 'horse') play('neigh', dist(x, z)); if (beast === 'boar' || beast === 'bear') play(beast === 'boar' ? 'squeal' : 'bearhit', dist(x, z)); },
  shot(m) { const e = view.ents.get(m.by), mine = m.by === me.id; let a; if (mine) { const f = view.cam; a = [me.x - Math.sin(me.yaw) * .9 + Math.cos(me.yaw) * .18, me.y + EYE - .15 + Math.sin(me.pitch) * .9, me.z - Math.cos(me.yaw) * .9 - Math.sin(me.yaw) * .18]; } else if (e) a = [e.x - Math.sin(e.yaw) * 1.1, e.y + 1.4, e.z - Math.cos(e.yaw) * 1.1]; else a = m.to; const dx = m.to[0] - a[0], dy = m.to[1] - a[1], dz = m.to[2] - a[2], l = Math.hypot(dx, dy, dz) || 1; view.tracer(a, m.to); view.smoke(...a, dx / l, dy / l, dz / l, m.w === 'musket' ? 16 : ITEMS[m.w]?.mag ? 4 : 10); /* cartridges burn almost clean */ if (m.h === 1) view.burst(...m.to, 0xb8b3a4, 6); play(m.w, dist(a[0], a[2])); },
  arrow(m) { view.arrow(m); play('bow', dist(m.p[0], m.p[2])); }, arrowx(m) { view.arrowEnd(m); if (m.s) play('wood', dist(m.p[0], m.p[2])); },
  hit(m) { ui.hit(m.k); play('mark'); },
  got(m) { play('pick', 12); }, /* what it was shows under the map when the bag changes */ toast(m) { ui.toast(m.text, m.bad); },
  kill(m) { ui.feed(m.v, m.by, m.how); }, feed(m) { ui.feed(m.text); }, chat(m) { ui.said(m); },
  reload(m) { act.reload = act.reloadT = m.s; play('click'); },
  tribe(m) { G.tribe = m.tribe; redress(); if (ui.panel === 'tribe') { document.activeElement?.blur(); ui.tribe(); } },
  invite(m) { G.invited = true; $('invite').hidden = false; $('invite').firstChild.textContent = `${m.from} invites you to ${m.tribe}`; clearTimeout(ON.iT); ON.iT = setTimeout(() => { G.invited = false; $('invite').hidden = true; }, 20000); },
};
function record() { // our own copy, so progress survives even when the next host has never seen us
  if (!G.on || !wallAt) return; store.set(net.recKey, { at: hostWall(), w: D.PROTOCOL, hp: Math.round(me.hp), food: Math.round(me.food), water: Math.round(me.water), energy: Math.round(me.energy), x: me.x, y: me.y, z: me.z, inv: me.inv, eq: me.eq, kills: me.kills, deaths: me.deaths, learnt: me.learnt ?? [] });
}
addEventListener('pagehide', record);
addEventListener('beforeunload', e => { if (G.on && me.hp > 0 && (keys.ControlLeft || keys.ControlRight)) e.preventDefault(); }); // Ctrl and W together would close the page: the browser asks first

// ---------------------------------------------------------------- input
const held = () => ITEMS[me.inv[me.sel]?.id], playing = () => G.on && !G.moving && me.hp > 0 && !ui.panel && !ui.chatOn && (locked || G.soft || DEBUG);
function lock() { if (DEBUG || G.soft || !G.on || me.hp <= 0) return; const p = $('c').requestPointerLock?.(); p?.catch?.(noLock); }
function noLock(e) {
  if (G.soft) return;
  // Some embedded browsers cannot capture the mouse. Then the cursor is hidden and steers directly.
  if (e?.name === 'WrongDocumentError' || e?.name === 'NotSupportedError') { if (G.pressed) { G.soft = G.entered = true; document.body.classList.add('soft'); return ui.open(null); } }
  if (!G.on || locked || ui.panel || me.hp <= 0) return; pause.querySelector('h2').textContent = G.entered ? 'Paused' : 'Welcome ashore'; resume.textContent = G.entered ? 'Back to the island' : 'Start playing'; ui.open('pause'); }
document.addEventListener('pointerlockerror', noLock);
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === $('c'); if (locked) { G.entered = true; if (ui.panel) ui.open(null); } else { act.down = act.drawing = act.alt = false; for (const k in keys) keys[k] = false; if (G.on && me.hp > 0 && !ui.chatOn) noLock(); } });
const closePanel = () => { if (G.cont) { G.cont = null; net.send({ t: 'shut' }); } ui.open(null); lock(); };
ui.onPanel = p => net?.pause(p === 'pause' || p === 'settings'); const toggle = p => { if (ui.panel === p) return closePanel(); if (ui.panel && ui.panel !== 'pause') { if (G.cont) { G.cont = null; net.send({ t: 'shut' }); } } ui.open(p); document.exitPointerLock?.(); };
const select = i => { if (i === me.sel) return; me.sel = i; act.draw = act.reload = act.eat = 0; act.drawing = false; act.next = Math.max(act.next, performance.now() / 1000 + .25); ui.hot(); };
addEventListener('keydown', e => {
  if (!G.on || e.target.tagName === 'INPUT') { if (e.key === 'Escape' && ui.chatOn) ui.chat(false); return; } const k = e.code; if (['Tab', 'Space'].includes(k) || (k === 'Enter' && e.target.tagName !== 'BUTTON')) e.preventDefault(); if (e.repeat) return;
  if (me.hp <= 0) return; if (G.invited && (k === 'KeyY' || k === 'KeyN')) { if (k === 'KeyY') net.send({ t: 'tribe', op: 'accept' }); G.invited = false; $('invite').hidden = true; return; }
  if (ui.panel === 'code') return k === 'Escape' ? closePanel() : undefined; if (k === 'Tab' || k === 'KeyI') return toggle('inv'); if (k === 'KeyM') return toggle('map'); if (k === 'KeyT') return toggle('tribe'); if (ui.panel) { if (k === 'Escape' || k === 'KeyE') closePanel(); if (k === 'KeyQ' && ui.panel === 'inv') ui.throwOut(); return; } if (!playing()) return; if (k === 'Escape' && G.soft) { for (const q in keys) keys[q] = false; $('pause').querySelector('h2').textContent = 'Paused'; $('resume').textContent = 'Back to the island'; return ui.open('pause'); }
  if (G.dev && (k === 'F2' || k === 'F3' || k === 'F4')) { e.preventDefault(); return cheat(k); }
  if (e.ctrlKey && !['KeyC', 'KeyV', 'KeyR'].includes(k)) e.preventDefault(); if (k === 'ControlLeft' || k === 'ControlRight') { keys[k] = true; return G.noclip ? undefined : sit(); } if (me.sit && MOVES.includes(k)) rise();
  keys[k] = true; if (k === 'Enter') { for (const q in keys) keys[q] = false; ui.chat(true); document.exitPointerLock?.(); } if (k === 'KeyQ' && me.inv[me.sel]) { net.send({ t: 'drop', a: 'inv', i: me.sel }); act.draw = act.reload = act.eat = 0; act.drawing = false; play('pick', 12); } if (/^Digit[1-6]$/.test(k)) select(+k[5] - 1); if (k === 'KeyE') use(); const it = held(); if (k === 'KeyR' && !it?.build) reload();
  if (it?.plan && k === 'KeyC') { const l = D.PLAN; G.piece = l[(l.indexOf(G.piece) + 1) % l.length]; ui.build(); play('click'); }
  if (it?.build) { if (k === 'KeyX' && target?.boat) net.send({ t: 'demolish', boat: target.boat.id }); if (k === 'KeyX' && target?.s) net.send({ t: 'demolish', s: target.s.s }); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('wheel', e => { if (playing()) select((me.sel + (e.deltaY > 0 ? 1 : D.HOTBAR - 1)) % D.HOTBAR); }, { passive: true });
let edge = 0; addEventListener('mousemove', e => { if (!(locked || G.soft) || !playing()) return; if (G.wheel) { const w = G.wheel; w.x += e.movementX; w.y += e.movementY; const l = Math.hypot(w.x, w.y); if (l > 110) { w.x *= 110 / l; w.y *= 110 / l; } w.k = ui.wheelAim(w.x, w.y); return; } /* the building wheel: the mouse picks, the eyes stay */ if (G.soft) { const q = e.clientX / innerWidth; edge = q < .06 ? -1 : q > .94 ? 1 : 0; } const s = .0022 * set.sens / 100 * (1 - zoom * .6); me.yaw -= e.movementX * s; me.pitch = Math.max(-1.54, Math.min(1.54, me.pitch - e.movementY * s)); sway[0] = Math.max(-.05, Math.min(.05, sway[0] + e.movementX * .0002)); sway[1] = Math.max(-.05, Math.min(.05, sway[1] + e.movementY * .0002)); });
$('c').addEventListener('mousedown', e => { if (!playing()) { if (G.on && !ui.panel && me.hp > 0) lock(); return; } if (e.button === 0 && !G.wheel) { act.down = true; click(); } if (e.button === 2) { if (held()?.plan) { G.wheel = { x: 0, y: 0, k: null }; ui.wheel(true); play('click'); } else act.alt = true; } });
addEventListener('mouseup', e => { if (e.button === 0) { act.down = false; if (act.drawing) loose(); } if (e.button === 2) { act.alt = false; if (G.wheel) shut(true); } });
// The maker's cheats. The private key stays in this browser; only a signature of the host's word goes out
const DEV = 'fs-dev';
async function devProve(asked, d = null) {
  if (!d) try { d = localStorage.getItem(DEV); } catch { } if (!d || !G.dare || !G.on) return;
  try {
    const key = await crypto.subtle.importKey('jwk', { ...D.DEV_PUB, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), s = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(D.DEV_WORD(G.dare))));
    net.send({ t: 'dev', sig: btoa(String.fromCharCode(...s)) });
  } catch { if (asked) ui.toast('That dev key does not work'); return; }
  if (asked) { clearTimeout(devProve.t); devProve.t = setTimeout(() => { if (!G.dev) ui.toast('That dev key does not work'); }, 5000); }
}
G.devKey = t => {
  if (t === 'off') { try { localStorage.removeItem(DEV); } catch { } if (G.noclip) cheat('F2'); if (G.fast > 1) { G.fast = 1; net.send({ t: 'cheat', k: 'speed', n: 1 }); } G.dev = false; return ui.toast('The dev key is removed from this browser'); }
  if (!/^[\w-]{40,48}$/.test(t)) return ui.toast('That dev key does not work');
  try { localStorage.setItem(DEV, t); } catch { } if (G.dev) return ui.toast('Dev cheats are already on'); devProve(true, t);
};
function cheat(k) {
  if (k === 'F2') { G.noclip = !G.noclip; me.vx = me.vy = me.vz = 0; if (me.sit) rise(); net.send({ t: 'cheat', k: 'noclip', on: G.noclip }); ui.toast(G.noclip ? 'Noclip on: fly where you look, Space up, Ctrl down' : 'Noclip off'); }
  if (k === 'F3') { G.fast = G.fast === 1 ? 2 : G.fast === 2 ? 4 : 1; net.send({ t: 'cheat', k: 'speed', n: G.fast }); ui.toast(`Speed ${G.fast}x`); }
  if (k === 'F4') { me.energy = me.air = 100; me.tired = false; net.send({ t: 'cheat', k: 'fill' }); ui.toast('Health, hunger, thirst and energy are full'); }
  play('click');
}
function fly(dt) { // noclip: no ground, no walls, no falling
  const on = playing(), f = on ? (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) : 0, r = on ? (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) : 0, u = on ? (keys.Space ? 1 : 0) - (keys.ControlLeft || keys.ControlRight ? 1 : 0) : 0;
  const sp = (keys.ShiftLeft || keys.ShiftRight ? 18 : 8) * G.fast, s = Math.sin(me.yaw), c = Math.cos(me.yaw), cp = Math.cos(me.pitch);
  let vx = -s * cp * f + c * r, vy = Math.sin(me.pitch) * f + u, vz = -c * cp * f - s * r; const l = Math.hypot(vx, vy, vz); if (l > 1) { vx /= l; vy /= l; vz /= l; }
  const k = Math.min(1, dt * 8), E = D.WORLD / 2 - 3; me.vx += (vx * sp - me.vx) * k; me.vy += (vy * sp - me.vy) * k; me.vz += (vz * sp - me.vz) * k;
  me.x = Math.max(-E, Math.min(E, me.x + me.vx * dt)); me.y = Math.max(-60, Math.min(600, me.y + me.vy * dt)); me.z = Math.max(-E, Math.min(E, me.z + me.vz * dt));
  me.ground = me.swim = me.climb = me.slide = false; me.sky = 0; me.back = f < 0; me.speed = Math.hypot(me.vx, me.vz);
}
G.eatSlot = i => { const now = performance.now() / 1000; if (act.eat > 0 || me.hp <= 0) return; act.eat = 1.1; act.next = now + 1.2; net.send({ t: 'eat', s: i, bag: 1 }); play('eat'); }; // a double click on food in the inventory
function shut(pick) { const k = G.wheel?.k; G.wheel = null; ui.wheel(false); if (pick && k && k !== 'cancel') { G.piece = k; play('click'); ui.build(); } } // let the right button go: what the mouse points at is built next $('c').addEventListener('contextmenu', e => e.preventDefault());
$('panels').addEventListener('pointerdown', e => { if (e.target.id === 'panels' && !ui.drag) closePanel(); });
$('respawn').onclick = () => { net.send({ t: 'respawn' }); lock(); }; $('resume').onclick = () => { G.pressed = true; closePanel(); }; $('quit').onclick = () => { record(); net.leave(); lost(''); };
$('share').onclick = async () => { const u = location.origin + location.pathname + (G.info.room[0] === 'x' ? '?world=' + G.info.room.slice(1) : ''); try { await navigator.clipboard.writeText(u); $('share').textContent = 'Copied'; setTimeout(() => $('share').textContent = 'Copy invite link', 1500); } catch { prompt('Invite link', u); } };

// ---------------------------------------------------------------- settings
const LEVEL = { auto: 'Looks as good as this computer can show smoothly. It watches the speed and adjusts the picture by itself.', low: 'For slow computers: no shadows, no reflections, plain surfaces.', medium: 'Shadows and detailed surfaces, a slightly softer picture.', high: 'Everything: soft shading, sun rays, reflections, a full sharp picture.', ultra: 'For strong graphics cards: grass and leaves farther away, finer shadows, the sharpest picture.' }, knobs = [...document.querySelectorAll('#settings [data-k]')];
function knobsShow() { for (const i of knobs) { i.value = set[i.dataset.k]; i.previousElementSibling.textContent = set[i.dataset.k] + ' %'; } for (const i of document.querySelectorAll('#gfx input')) i.checked = i.value === set.gfx; $('gfxtip').textContent = LEVEL[set.gfx]; const auto = set.gfx === 'auto', s = $('sharp'); s.classList.toggle('off', auto); s.querySelector('input').disabled = auto; if (auto) s.querySelector('output').textContent = 'automatic'; $('fpson').checked = set.fps; $('fps').hidden = !set.fps; }
function tune(fresh) { store.set('fs-set', set); loud(); view.light2 = set.light / 100; if (fresh) { view.quality(set.gfx, set.sharp); view.size(); } knobsShow(); }
for (const i of knobs) i.oninput = () => { const k = i.dataset.k; set[k] = +i.value; tune(k === 'sharp'); }; for (const i of knobs) if (['vol', 'fx'].includes(i.dataset.k)) i.onchange = () => { wake(); play('pick'); }; // you hear at once how loud it is
$('gfx').onchange = e => { set.gfx = e.target.value; tune(true); }; $('fpson').onchange = () => { set.fps = $('fpson').checked; tune(); }; $('usual').onclick = () => { Object.assign(set, USUAL); tune(true); };
const tuned = () => ui.open(G.on ? 'pause' : null); $('done').onclick = tuned; $('tune2').onclick = () => ui.open('settings'); addEventListener('keydown', e => { if (e.key === 'Escape' && ui.panel === 'settings') { e.stopImmediatePropagation(); tuned(); } }, true); knobsShow();
const beats = { n: 0, t: 0 }; function count(dt) { if (!set.fps) return; beats.n++; beats.t += dt; if (beats.t < .5) return; $('fps').textContent = `${Math.round(beats.n / beats.t)} frames per second · ${view.dots()}`; beats.n = beats.t = 0; }

// ---------------------------------------------------------------- sitting down
const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'], rise = () => { if (me.sit) { me.sit = 0; me.up = performance.now() / 1000 + .28; } };
function sit() { // Ctrl: one of two ways to sit, by chance
  if (me.horse) return ui.toast('Get off the horse first'); if (me.sit) return rise(); if (me.boat) return ui.toast('You cannot rest in a boat. Go ashore and sit down there'); if (me.swim || world.h(me.x, me.z) < -.35 && me.y < -.35) return ui.toast('You cannot sit down in the water');
  if (!me.ground || me.climb) return; if (me.y - world.h(me.x, me.z) < .3 && world.slope(me.x, me.z) > .8) return ui.toast('It is too steep to sit here'); me.sit = Math.random() < .5 ? 1 : 2; me.vx = me.vz = 0; act.down = act.drawing = false; act.draw = 0; play('leaf', 9);
}
const floorAt = (x, y, z, yaw) => { const s = Math.sin(yaw), c = Math.cos(yaw); return (a, b) => { const d = world.ground(x + a * c + b * s, z - a * s + b * c, y, .6, 0) - y; return d < -.7 ? 0 : d; }; }; // the ground around somebody who sits, seen from them; the edge of a floor is not a slope
const lean = (x, y, z, yaw) => { if (y - world.h(x, z) > .25) return 0; const s = Math.sin(yaw), c = Math.cos(yaw); return Math.max(-.5, Math.min(.5, Math.atan2(world.h(x - s * .6, z - c * .6) - world.h(x + s * .3, z + c * .3), .9))); }; // the ground under somebody who sits: how much it rises ahead

// ---------------------------------------------------------------- doing things
const aim = () => ({ y: me.yaw, p: me.pitch, s: me.sel, rt: (clock ?? hostNow()) - LAG });
function click() {
  const it = held(), now = performance.now() / 1000; if (now < act.next || act.eat > 0) return; if (me.boat && it?.row) return;
  if (me.sit && it?.kind !== 'food') { act.next = now + .35; return rise(); } // you can eat while you sit; for anything else you get up
  if (it?.plan || it?.kind === 'place') { act.next = now + .22; /* the plan builds after the button is held a second, see step() */ if (me.boat) return ui.toast('Get out of the boat first'); if (me.horse) return ui.toast('Get off the horse first'); const k = it.plan ? G.piece : it.id;
    if (it.plan) G.hold = now; if (ghost?.ok) { if (!it.plan) net.send({ t: 'build', c: ghost.c }); } else if (ghost) ui.toast(ghost.err); else ui.toast(k === 'ladder' || k === 'torch' ? 'Look at a wall' : k === 'net' ? 'Look at the edge of the water' : k === 'boat' ? 'Look at the water' : it.plan && !STRUCTS[k].place && k !== 'foundation' ? 'Look at a foundation to attach this' : 'Look at the ground'); return; }
  if (it?.kind === 'food') { act.eat = 1.1; act.next = now + 1.2; net.send({ t: 'eat', s: me.sel }); return play('eat'); }
  if (it?.kind === 'bow') { if (!D.count(me.inv, 'arrow')) { act.next = now + .5; return ui.toast('No arrows. Craft them from wood, stone and feathers'); } act.drawing = true; act.draw = 0; return; }
  if (it?.kind === 'gun') { act.next = now + Math.max(.3, it.cd); if (!me.inv[me.sel].a) return reload(); if (act.reload > 0) return; net.send({ t: 'atk', ...aim() }); const left = --me.inv[me.sel].a; act.recoil = 1; me.pitch = Math.min(1.54, me.pitch + (it.kick ?? (it.long ? .05 : .035))); ui.inv(); const s = me.sel; if (!left) setTimeout(() => { if (me.sel === s && held() === it) reload(); }, 450); return; }
  if (it?.kind === 'lock') { act.next = now + .4; const s = target?.s, d = s && STRUCTS[s.k]; if (!d?.lock) return ui.toast('Look at your door or chest to lock it'); if (it.code) { if (!G.friend(s.o)) return ui.toast('This is not yours'); const i = me.sel; return ui.code('Choose a code of four digits', 'Lock it', c => net.send({ t: 'lock', s: s.s, i, code: c })); } return net.send({ t: 'lock', s: s.s, i: me.sel }); }
  if (it?.kind === 'bomb') { act.next = now + .9; return net.send({ t: 'bomb', y: me.yaw, p: me.pitch, i: me.sel }); }
  if (it?.kind === 'live') { act.next = now + .5; return ui.toast('Put it into a chicken coop, or drop it and it walks away', false); }
  const w = it?.kind === 'tool' ? it : D.FIST; act.next = now + w.cd; act.swing = 0; act.swingT = Math.min(.68, w.cd * .95); net.send({ t: 'sw' }); view.self?.swing();
  const wait = it?.thrust ? 70 : act.swingT * HIT * 1000, s = me.sel; setTimeout(() => play('swing', 8), wait * .55); // the blow counts when the tool lands, not when the hand goes up
  setTimeout(() => { if (G.on && me.hp > 0 && me.sel === s) net.send({ t: 'atk', ...aim() }); }, wait);
}
function loose() { act.drawing = false; const it = held(); if (it?.kind !== 'bow') return; const now = performance.now() / 1000; act.next = now + it.cd; if (act.draw > .25) net.send({ t: 'atk', ...aim(), c: act.draw }); act.draw = 0; }
function reload() { const s = me.inv[me.sel], it = held(); if (it?.kind !== 'gun' || s.a >= D.magOf(s.id) || act.reload > 0) return; net.send({ t: 'reload' }); }
function use() { const t = target; if (t?.k) net.send({ t: 'use', k: t.k, id: t.id, x: t.x, z: t.z }); }
// name and strength of what the crosshair is on, only from close by: what is built, boats, barrels and crates. People, animals, trees and ores keep theirs to themselves
const CLOSE = 6;
function focus(yaw, pitch) {
  const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp, oy = me.y + D.eye(me), w = world.ray(me.x, oy, me.z, dx, dy, dz, CLOSE, { use: true }); let d = w?.d ?? CLOSE, who = null;
  for (const e of view.ents.values()) { if (e.id === me.horse) continue; const a = ANIMALS[e.o.kind], t = rayBody(me.x, oy, me.z, dx, dy, dz, e.x, e.y - .1, e.z, (a?.r ?? .3) + .15, (a?.h ?? 1.75) + .2); if (t < d) { d = t; who = e; } }
  if (!who && !me.boat) { const q = world.boatRay(me.x, oy, me.z, dx, dy, dz, Math.min(d, CLOSE)); if (q) return ['Boat', Math.round(q.b.hp), D.BOAT.hp]; }
  if (who) return null;
  if (w?.type === 'node') { const n = NODES[w.ref.t]; return n.g === 3 ? [n.name, w.ref.left ?? n.hp, n.hp] : null; }
  if (w?.type === 'struct') { const s = w.ref, q = STRUCTS[s.k], m = s.m ?? 0; if (!s.o) return null; /* a station machine cannot break: no health to show */ return [(q.place ? '' : D.TIERS[m][0].toUpperCase() + D.TIERS[m].slice(1) + ' ') + (q.place ? q.name : q.name.toLowerCase()), s.hp, q.hp[m]]; }
  return null;
}
function look() { // what the crosshair is on, and what E would do
  const { yaw, pitch } = me, cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp, ox = me.x, oy = me.y + D.eye(me), oz = me.z, it = held(); target = null; let best = .62; ui.focus(focus(yaw, pitch));
  if (me.boat) { const b = world.boats.get(me.boat); target = { k: 'o', id: me.boat }; ui.prompt('E', 'Get out' + (it?.row ? b?.d === me.id ? ' · W A S D to row' : ' · W to help row' : b?.d ? '' : ' · hold a paddle to row')); ghost = null; return view.showGhost(null); }
  const pt = (x, y, z, f) => { const a = (x - ox) * dx + (y - oy) * dy + (z - oz) * dz; if (a < 0 || a > D.REACH_USE) return; const d = Math.hypot(x - ox - dx * a, y - oy - dy * a, z - oz - dz * a); if (d < best) { best = d; target = f(); } };
  for (const [id, m] of view.bags) pt(m.position.x, m.position.y + .25, m.position.z, () => ({ k: 'b', id, text: m.userData.loose ? 'Pick up' : 'Open the bag' })); for (const e of view.ents.values()) if (e.kind > 1) { const a = ANIMALS[e.o.kind]; if (!e.dead && a.live) pt(e.x, e.y + .3, e.z, () => ({ k: 'a', id: e.id, text: `Catch the ${a.name.toLowerCase()}` })); }
  if (!target && !me.horse) for (const e of view.ents.values()) if (e.o.ride && !e.dead) { const t = rayBody(ox, oy, oz, dx, dy, dz, e.x, e.y, e.z, .8, 2); if (t < D.REACH_USE - .5 && (world.ray(ox, oy, oz, dx, dy, dz, D.REACH_USE, { use: true })?.d ?? 99) > t - .2) target = [...rides.values()].includes(e.id) ? { info: 'Somebody rides it' } : { k: 'h', id: e.id, text: 'Ride the horse' }; }
  const hull = target || me.horse ? null : world.boatRay(ox, oy, oz, dx, dy, dz, D.REACH_USE + .3); if (hull && (world.ray(ox, oy, oz, dx, dy, dz, D.REACH_USE + .4, { use: true })?.d ?? 99) > hull.d - .3) { const b = hull.b; target = { k: 'o', id: b.id, boat: b, text: b.seats.includes(0) ? 'Get into the boat' : 'The boat is full' }; if (it?.build && G.friend(b.o)) target.info = 'Your boat · X to take it with you'; }
  if (!target) { const h = world.ray(ox, oy, oz, dx, dy, dz, D.REACH_USE + .4, { use: true, leaf: true }); const wet = dy < -.05 && oy > 0 ? -oy / dy : 99, wx = ox + dx * wet, wz = oz + dz * wet; if (wet < D.REACH_USE + .6 && wet < (h?.d ?? 99) && world.h(wx, wz) < 0 && world.fresh(wx, wz)) target = { k: 'w', x: wx, z: wz, text: me.water > 99 ? 'Drink (you are not thirsty)' : 'Drink' };
    else if (h?.type === 'node' && NODES[h.ref.t].pick) target = { k: 'n', id: h.ref.i, text: NODES[h.ref.t].take ?? 'Pick leaves' }; else if (h?.type === 'node' && NODES[h.ref.t].g === 3) target = { info: 'Break it open' }; if (h?.type === 'struct') { const s = h.ref, d = STRUCTS[s.k], mine = G.friend(s.o), m = s.m ?? 0, name = d.name.toLowerCase(), coded = s.lock === 2 && s.o !== me.pid, shut = s.lock === 1 && !mine && !(s.k === 'door' && world.indoors(s, me.x, me.z)); target = { s };
    if (s.k === 'door' || s.k === 'gate') Object.assign(target, { k: 's', id: s.s, text: shut ? `Locked ${name}` : (s.open ? `Close the ${name}` : `Open the ${name}`) + (coded ? ' (code lock)' : mine && !s.lock ? ' (no lock on it)' : '') }); else if (d.slots) Object.assign(target, { k: 's', id: s.s, text: shut ? `Locked ${name}` : `Open the ${name}` + (s.k === 'net' ? ` (${s.n ?? 0} fish)` : coded ? ' (code lock)' : s.auth && !s.auth.includes(me.pid) ? ' and build here' : '') }); else if (s.k === 'collector') { const n = s.n ?? 0; if (n < D.COLLECTOR.sip) target.info = 'Empty. It fills up when it rains'; else Object.assign(target, { k: 's', id: s.s, text: `Drink rain water (${n}% full)` }); } else if (s.k === 'bed') target.info = s.o === me.pid ? 'Your bed. You can wake up here after you die' : 'Somebody\'s bed'; else if (s.k === 'ladder') target.info = 'W climbs up, S climbs down, Space lets go';
    if (it?.build) target.info = `${d.name} ${s.hp}/${d.hp[m]}` + (mine ? (s.hp < d.hp[m] ? ' · hit to repair' : d.cost && m < 2 ? ` · hit: ${D.TIERS[m + 1]} (${d.cost[m + 1]} ${ITEMS[D.TIER_ITEM[m + 1]].name.toLowerCase()}${m ? 's' : ''})` : '') + ' · X to take down' : '');
    if (it?.kind === 'lock' && d.lock && mine) target.info = s.lock === 2 && it.code ? 'Click to change the code' : s.lock && !(it.code && s.lock === 1) ? `This ${name} is locked` : `Click to lock the ${name}`;
    if (it?.kind === 'bomb') target.info = `${d.name}, ${D.TIERS[m]}: ${Math.ceil(s.hp / D.BLAST.wall)} dynamite to break it`; } }
  if (me.horse && !target?.k) target = { ...target, k: 'h', id: me.horse, text: '' }; // E gets off
  target?.info ? ui.prompt('', target.info) : target?.text ? ui.prompt('E', target.text) : me.tired && !me.sit && !me.horse && !me.boat && !me.swim && me.speed < 5 ? ui.prompt('Ctrl', 'Sit down and rest') : ui.prompt('', '');
  const kind = me.horse ? null : it?.plan ? G.piece : it?.kind === 'place' ? it.id : null; ghost = null;
  if (kind) { const c = world.aim(kind, me.x, me.y, me.z, yaw, pitch); if (c) { const short = it.plan && Object.entries(D.planCost(kind)).find(([id, n]) => D.count(me.inv, id) < n), err = world.check(c, G.friend, me.pid) ?? (short ? `You need ${short[1]} ${ITEMS[short[0]].name.toLowerCase()}` : null); ghost = { c, err, ok: !err }; if (err && !target?.info) ui.prompt('', err); } } view.showGhost(ghost?.c, ghost?.ok);
}

// ---------------------------------------------------------------- moving
let shore = null, shoreAt = 0;
function drift(now) { // too tired to swim: the waves carry you to the nearest land. [x, z] of the way there
  if (now > shoreAt) { shoreAt = now + 1.2; shore = null; for (let R = 2; R < 420 && !shore; R += R < 40 ? 2 : 6) for (let i = 0; i < 32 && !shore; i++) { const a = i * .19635, x = me.x + Math.sin(a) * R, z = me.z + Math.cos(a) * R; if (world.h(x, z) > -.8 && !world.blocked(x, z, .5)) shore = [x, z]; } }
  if (!shore) return [0, 0]; const x = shore[0] - me.x, z = shore[1] - me.z, l = Math.hypot(x, z) || 1; return [x / l, z / l];
}
const inSeat = (b, i) => { const k = D.BOAT.seats[i] ?? 0; return [b.x + Math.sin(b.yaw) * k, (b.y ?? 0) + D.BOAT.floor, b.z + Math.cos(b.yaw) * k]; };
function row(dt) { // in a boat. Whoever steers moves it here, at once; everybody else is taken along
  const b = world.boats.get(me.boat); if (!b || b.x === undefined) return; const on = playing() && held()?.row && act.eat <= 0, f = on ? (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) : 0, r = on ? (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) : 0, mine = b.d === me.id, was = oar.n, B = D.BOAT;
  oar.on = !!f || (!!r && mine); if (oar.on) oar.n += dt * B.stroke; else { const q = oar.n % 1; if (q > .02 && q < .98) oar.n += dt * B.stroke; } // the last stroke is finished
  oar.turn = mine ? b.w : 0; if (oar.on && Math.floor(oar.n - .06) !== Math.floor(was - .06)) dipIn(view.self, b, 0);
  Object.assign(me, { vx: 0, vy: 0, vz: 0, speed: 0, ground: true, swim: false, climb: false, sky: 0 }); if (!mine) return;
  let crew = 1; for (const id of b.seats) if (id && id !== me.id && view.ents.get(id)?.rows) crew += B.more; const q = Math.sin(oar.n * 6.28319), push = f * (.175 + .45 * Math.max(0, q)) / .318 * B.v * B.drag * crew * (f < 0 ? .42 : 1) * D.slowOf(me.eq);
  b.v += (push - b.v * B.drag) * dt; b.w += (-r * B.turn * (f < 0 ? -1 : 1) * (f ? .8 : 1) * (.72 + .56 * Math.max(0, q)) - b.w) * Math.min(1, dt * 2.6); const yaw = b.yaw, fast = Math.abs(b.v), why = world.sail(b, dt); me.yaw += b.yaw - yaw; b.ox = b.oz = b.oy = 0;
  if (why && fast > .7 && performance.now() > (row.at ?? 0)) { row.at = performance.now() + 1500; play(why === 'shallow' ? 'sand' : why === 'deep' ? 'swim' : 'plank'); if (why === 'deep') ui.toast('The currents out there are too strong'); }
}
const tread = (x, y, z) => { const bed = world.h(x, z); return y > bed + .2 ? world.caveAt(x, z) ? 'hoofstone' : 'hoofwood' : bed < -.12 ? 'wade' : bed < 2.2 ? 'hoofsand' : bed > 40 || world.slope(x, z) > .75 || world.inCave(x, y, z) ? 'hoofstone' : 'hoof'; }; // what a hoof lands on
function ride(dt) { // on a horse. It turns to where you look, or with A and D, and needs a moment to get going and to stop
  const H = D.HORSE, on = playing(), f = on ? (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) : 0, r = on ? (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) : 0, fast = keys.ShiftLeft || keys.ShiftRight, bed = world.h(me.x, me.z), wet = bed < -1.25 && me.y < -1, now = performance.now() / 1000;
  let want = f > 0 ? fast ? H.gallop : H.trot : f < 0 ? -H.back : 0; if (wet) want = Math.min(want, H.swim) * (f < 0 ? .5 : 1); else if (bed < -.5) want *= .6; const q = (want > me.hv) === (me.hv >= 0) ? H.acc : H.brake; me.hv += Math.max(-q * dt, Math.min(q * dt, want - me.hv));
  const v = Math.abs(me.hv), top = H.turn[0] + (H.turn[1] - H.turn[0]) * Math.min(1, v / H.gallop), away = lerpA(0, me.yaw - me.hy, 1), turn = r ? -r * top * (v > .3 ? 1 : .6) : f ? Math.max(-top, Math.min(top, away * 3.2)) : 0; me.hw += (turn - me.hw) * Math.min(1, dt * 7); me.hy += me.hw * dt; if (r) me.yaw += me.hw * dt; // the look goes with it
  const s = Math.sin(me.hy), c = Math.cos(me.hy), hill = me.slide && world.steep(me.x, me.z); if (hill) { me.hv *= Math.exp(-dt * 2); const k = Math.min(1, dt * 2); me.vx += (-s * me.hv - me.vx) * k; me.vz += (-c * me.hv - me.vz) * k; } else if (me.ground || wet) { me.vx = -s * me.hv; me.vz = -c * me.hv; }
  if (wet) me.vy = Math.max(-3, Math.min(3, (-1.15 - me.y) * 3)); else if (on && keys.Space && me.ground && now >= (me.ready ?? 0)) { me.vy = H.jump; me.ground = false; me.ready = now + .5; }
  const x = me.x, z = me.z, fell = me.vy; world.move(me, dt, wet, H.r, H.h); if (me.ground && v > 1 && Math.hypot(me.x - x, me.z - z) < v * dt * .5) me.hv *= Math.exp(-dt * 9); // ran into something
  if (me.ground) { if (me.sky > .25) { const k = tread(me.x, me.y, me.z); play(k, 2); play(k, 6); me.ready = now + .25; dip = Math.min(.2, Math.max(0, -fell) * .014); } me.sky = 0; } else me.sky = wet ? 0 : (me.sky ?? 0) + dt; Object.assign(me, { speed: v, swim: false, climb: false, back: f < 0 }); D.tire(me, dt, '');
}
function dipIn(p, b, d) { // a blade goes into the water
  play('paddle', d); if (!p?.blade || !p.g.visible) return; const q = p.blade.clone(); p.hips.localToWorld(q); view.burst(q.x, .03, q.z, 0xcfe6ea, 6, 1, .032);
}
function fleet(dt) { // boats between the places the host sent, then everybody who sits in them
  const t = clock - LAG; for (const b of world.boats.values()) {
    const h = b.hist; if (b.d !== me.id && h.length) {
      let i = h.length - 1; while (i > 0 && h[i].t > t) i--; const a = h[i], n = h[i + 1] ?? a, k = n === a ? 0 : Math.max(0, Math.min(1, (t - a.t) / (n.t - a.t))), x = a.x + (n.x - a.x) * k, z = a.z + (n.z - a.z) * k, yaw = lerpA(a.yaw, n.yaw, k);
      if (b.shift || b.x === undefined) { b.shift = false; const far = b.x === undefined || Math.hypot(b.x - x, b.z - z) > 5; b.ox = far ? 0 : b.x - x; b.oz = far ? 0 : b.z - z; b.oy = far ? 0 : lerpA(yaw, b.yaw, 1) - yaw; } const q = Math.exp(-dt * 3); b.ox *= q; b.oz *= q; b.oy *= q;
      const s = 1 - Math.exp(-dt * 14), X = x + b.ox, Z = z + b.oz, Y = yaw + b.oy, old = b.yaw; if (Math.hypot(b.x - X, b.z - Z) > 5 || b.x === undefined) { b.x = X; b.z = Z; b.yaw = Y; } else { const ox = b.x, oz = b.z; b.x += (X - b.x) * s; b.z += (Z - b.z) * s; b.yaw = lerpA(b.yaw, Y, s); if (dt > 0) { b.v += (((ox - b.x) * Math.sin(b.yaw) + (oz - b.z) * Math.cos(b.yaw)) / dt - b.v) * Math.min(1, dt * 6); b.w += ((b.yaw - old) / dt - b.w) * Math.min(1, dt * 5); } if (me.boat === b.id) me.yaw += b.yaw - old; }
    }
    if (b.x === undefined) continue; b.y = view.float(b); if (me.boat === b.id) [me.x, me.y, me.z] = inSeat(b, me.seat);
  }
}
function walk(dt) {
  if (me.boat) return row(dt); if (me.horse) return ride(dt); if (G.noclip) return fly(dt); if (me.sit || performance.now() / 1000 < (me.up ?? 0)) me.vx = me.vz = 0;
  const on = playing() && !me.sit && performance.now() / 1000 >= (me.up ?? 0), f = on ? (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) : 0, r = on ? (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) : 0, l = Math.hypot(f, r) || 1, shift = keys.ShiftLeft || keys.ShiftRight, bed = world.h(me.x, me.z); me.swim = bed < -1.05 && me.y < -.95; const run = shift && !(me.swim ? !me.energy : me.tired), spent = me.swim && !me.energy;
  let sp = (me.swim ? D.SWIM * (run ? 1.25 : 1) : run && f > 0 ? D.SPRINT : D.WALK) * D.slowOf(me.eq) * (G.fast ?? 1); if (act.drawing || act.eat > 0 || zoom > .3) sp *= .55; else if (act.reload > 0) sp *= .75; if (f < 0) sp *= .8;
  const s = Math.sin(me.yaw), c = Math.cos(me.yaw), way = spent ? drift(performance.now() / 1000) : null; let tx = way ? way[0] * .95 : (-s * f + c * r) / l * sp, tz = way ? way[1] * .95 : (-c * f - s * r) / l * sp;
  const hill = me.slide && world.steep(me.x, me.z); if (hill) { const u = Math.max(0, tx * hill[0] + tz * hill[1]); tx = (tx - hill[0] * u) * .6; tz = (tz - hill[1] * u) * .6; if (performance.now() > (walk.slip ?? 0)) { walk.slip = performance.now() + 260; play('gravel', 10); } } // too steep: you slide, and can only steer a little
  const k = Math.min(1, dt * (me.ground ? 13 : me.swim ? 4 : 2.2)); me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k;
  if (me.swim) { const up = on && keys.Space && !spent ? 1 : 0, dive = !spent && f > 0 && me.pitch < -.35 ? me.pitch * 2.4 : 0, want = dive || up * 2.6 || (me.y < -2.2 && f > 0 && me.pitch < .2 ? 0 : (-1.36 - me.y) * 3.2); me.vy += (Math.max(-3, Math.min(up || dive ? 3 : 4.6, want)) - me.vy) * Math.min(1, dt * 5); /* left alone, the water lifts you up briskly */ if (me.y > -1.3 && me.vy > 0) me.vy = 0; } else if (on && keys.Space && me.ground && performance.now() / 1000 >= (me.ready ?? 0)) { me.vy = D.JUMP; me.ground = false; me.sky = .25; }
  // a ladder: W climbs up and S climbs down, wherever you look; jump to let go
  const now = performance.now() / 1000, lad = !me.swim && now > (me.letGo ?? 0) && world.ladderAt(me.x, me.y, me.z);
  if (lad) { const n = Math.sin(lad.r), o = Math.cos(lad.r), top = me.y > lad.y + D.STOREY - .5, away = tx * n + tz * o; // away: how fast you walk out from the wall
    me.climb = !me.ground || (top ? f < 0 : f > 0 && away < .3 * sp); // at the foot W takes hold, unless you walk away from the wall; up on the floor S steps back onto it
  } else me.climb = false;
  if (me.climb) { const n = Math.sin(lad.r), o = Math.cos(lad.r); if (on && keys.Space) { me.letGo = now + .5; me.climb = false; me.vx = n * 3; me.vz = o * 3; me.vy = 2; } else { const up = f, top = me.y > lad.y + D.STOREY - .5, out = (me.x - lad.x) * n + (me.z - lad.z) * o, side = (me.x - lad.x) * o - (me.z - lad.z) * n; me.vy = up * 2.6;
    if (top && up > 0) { me.vx = -n * 2.2; me.vz = -o * 2.2; } else { const k = Math.max(-2, Math.min(2, (.42 - out) * 6)), q = Math.max(-1.5, Math.min(1.5, -side * 5)); me.vx = n * k + o * q; me.vz = o * k - n * q; } // over the top onto the floor; else held on the rungs
    if (up && now > (me.rung ?? 0)) { me.rung = now + .34; play('plank', 8); } } }
  me.back = f < 0; const fell = me.vy; world.move(me, dt, me.swim, undefined, undefined, me.climb); const v = Math.hypot(me.vx, me.vz);
  if (me.y < .5) for (const b of world.boats.values()) if (b.x !== undefined && Math.hypot(b.x - me.x, b.z - me.z) < 3.4) { const a = world.aside(b, me.x, me.z) - .3; if (a < 0) { const e = .05, gx = world.aside(b, me.x + e, me.z) - .3 - a, gz = world.aside(b, me.x, me.z + e) - .3 - a, q = Math.hypot(gx, gz) || 1; me.x -= gx / q * a; me.z -= gz / q * a; } } // not through a boat
  { const sub = D.underwater(world, me); me.air = Math.max(0, Math.min(100, (me.air ?? 100) + dt * 100 * (sub ? -1 / D.OXYGEN.secs : 1 / D.OXYGEN.back))); ui.air(me.air); if (sub && me.air < 25 && !walk.warned) { walk.warned = true; ui.toast('Running out of air! Swim up'); } if (!sub) walk.warned = false; } // the same count as the host's, to draw it smoothly
  const had = me.energy; D.tire(me, dt * (me.swim && v > 3.1 ? D.ENERGY.fast : 1), me.sit ? 'sit' : me.swim ? v > .5 && !spent ? 'swim' : '' : v > 5 ? 'run' : ''); if (had && !me.energy) ui.toast(me.swim ? 'Too tired to swim. The waves carry you to the shore' : 'Out of breath. Press Ctrl to sit down and rest');
  // landing: one foot comes down, then the other. Only then, with the knees straight again, is there a next jump. Small steps down do not count
  if (me.swim || me.climb) me.sky = 0; else if (me.slide) me.sky = 0; else if (!me.ground) me.sky = (me.sky ?? 0) + dt; else { if (me.sky > .25) { me.ready = now + (v > 1.2 ? Math.min(.42, (.4 + .25 * v) / v) : .32) + Math.max(0, Math.min(.35, (-fell - 7.5) * .05)); if (v > 1) { bob = (Math.ceil(bob / 6.28319) + (view.self?.lead < 0 ? .5 : 0)) * 6.28319; stepAt = bob - .01; } dip = Math.min(.16, Math.max(0, -fell) * .013); } me.sky = 0; } me.speed = v; bob += dt * v * (me.swim ? 1.75 : me.ground || me.climb ? 6.28319 / (.8 + .5 * v) : .6); // one step for every PI, as long as a real one at this speed
  if (me.ground && v > 1 && bob > stepAt) { stepAt = (Math.floor(bob / Math.PI) + 1) * Math.PI; play(bed < -.12 && me.y < -.05 ? 'wade' : me.y > bed + .2 ? world.caveAt(me.x, me.z) ? 'gravel' : 'plank' : world.road(me.x, me.z) < 3.8 ? 'gravel' : bed < 2.2 || world.dry(me.x, me.z) > .5 ? 'sand' : bed > 40 || world.slope(me.x, me.z) > .75 || world.inCave(me.x, me.y, me.z) ? 'gravel' : 'step', v > 5.5 ? 4 : 9); } if (me.swim && v > .8 && bob > stepAt) { stepAt = bob + 5.2; play('swim', 5); }
}
const lerpA = (a, b, k) => { let d = (b - a) % 6.28319; if (d > 3.14159) d -= 6.28319; if (d < -3.14159) d += 6.28319; return a + d * k; };
function others(dt) {
  const real = hostNow(); if (clock === null || off === null || Math.abs(real - clock) > .25) clock = real; else clock += dt + Math.max(-.1 * dt, Math.min(.1 * dt, (real - clock) * .06)); // runs evenly, whatever the network does
  fleet(dt); const t = clock - LAG; for (const e of view.ents.values()) {
    const h = e.hist; if (!h.length) continue; if (t - h[h.length - 1].t > 1.5) { view.unentity(e.id); continue; }
    // A curve through the known places. When the next one is late, the walk simply goes on for a moment instead of stopping
    let i = h.length - 1; while (i > 0 && h[i].t > t) i--; if (i === h.length - 1 && i) i--; const a = h[i], b = h[i + 1] ?? a, T = b.t - a.t, jump = Math.hypot(b.x - a.x, b.z - a.z) > 6, k = b === a ? 0 : Math.max(0, Math.min(1 + .12 / T, (t - a.t) / T)), q = h[i - 1], n = h[i + 2];
    const path = c => { if (b === a || jump) return b[c]; const d = b[c] - a[c], m0 = q && Math.abs(a[c] - q[c]) < 3 ? (b[c] - q[c]) / (b.t - q.t) * T : d, m1 = n && Math.abs(n[c] - b[c]) < 3 ? (n[c] - a[c]) / (n.t - a.t) * T : d; if (k > 1) return b[c] + d * (k - 1); const k2 = k * k, k3 = k2 * k; return a[c] * (2 * k3 - 3 * k2 + 1) + m0 * (k3 - 2 * k2 + k) + b[c] * (3 * k2 - 2 * k3) + m1 * (k3 - k2); };
    const x = path('x'), y = path('y'), z = path('z'), v = b === a || jump ? 0 : Math.hypot(b.x - a.x, b.z - a.z) / T;
    e.speed += (v - e.speed) * Math.min(1, dt * 10); if (v > .4) e.way = Math.atan2(a.x - b.x, a.z - b.z); e.vy = (e.vy ?? 0) + ((b === a || jump ? 0 : (b.y - a.y) / T) - (e.vy ?? 0)) * Math.min(1, dt * 18); e.x = x; e.y = y; e.z = z; const turn = lerpA(a.yaw, b.yaw, Math.min(1, k)); e.yaw = e.yaw === undefined || Math.abs(lerpA(e.yaw, turn, 1) - e.yaw) > 2 ? turn : lerpA(e.yaw, turn, 1 - Math.exp(-dt * 22)); e.dead = !!(b.f & 128); const own = e.id === me.horse && !e.dead; if (own) Object.assign(e, { x: me.x, y: G.ey ?? me.y, z: me.z, yaw: me.hy, speed: Math.abs(me.hv), vy: me.vy }); if (e.o.ride) e.o.coat(e.held); const P = e.kind === 1, sleep = P && !!(b.f & 64); if (sleep !== !!e.sleep) { e.sleep = sleep; dress(e); }
    const nag = P && !e.dead && !sleep && rides.has(e.id) ? view.ents.get(rides.get(e.id)) : null, sits = nag ? 5 : P && !e.dead && !sleep && (b.f & 12) === 12 ? (b.f & 3) + 1 : 0, boat = sits > 2 && !nag ? [...world.boats.values()].find(q => q.seats.includes(e.id) && q.x !== undefined) : null, thing = ITEMS[D.ITEM_IDS[e.held - 1]]; e.low = sits > 0 && sits < 5; e.rows = sits === 3 && !!thing?.row; // sits: 1 and 2 on the ground, 3 rowing, 4 just sitting in a boat
    if (P) e.o.hold(e.dead || sleep || (sits && !boat && !nag && !(b.f & 32)) ? 0 : thing?.id ?? 0); if (boat) { const s = boat.seats.indexOf(e.id); [e.x, e.y, e.z] = inSeat(boat, s); } const turned = !!boat || !!nag, face = boat ? boat.yaw : nag ? nag.yaw ?? e.yaw : e.yaw; if (nag) { e.x = nag.x; e.y = nag.y; e.z = nag.z; } if (sits) e.speed = 0; const spin = e.o.ride ? own ? me.hw : (e.hw = (e.hw ?? 0) + (lerpA(0, e.yaw - (e.was ?? e.yaw), 1) / Math.max(dt, .004) - (e.hw ?? 0)) * Math.min(1, dt * 5)) : 0; e.was = e.yaw; e.o.lod?.(dist(x, z) > (e.o.far ? 11 : 13), dist(x, z)); e.o.update(dt, { speed: e.speed, pitch: a.p + (b.p - a.p) * Math.min(1, k), dead: e.dead || sleep, swim: P && world.h(x, z) < -1 && y < -.8, reload: b.f & 16, eat: b.f & 32, air: P ? !sits && !!(b.f & 4) : own ? me.sky > .1 : b.f & 1, climb: P && !sits && !!(b.f & 8), vy: e.vy, dir: (e.way ?? e.yaw) - e.yaw, sit: nag ? 5 : sits > 2 ? thing?.row ? 3 : 4 : sits, look: turned ? lerpA(0, e.yaw - face, 1) : 0, floor: P && e.o.seated && !nag && !boat ? floorAt(e.x, e.y, e.z, e.yaw) : undefined, tilt: e.o.ride ? lean(e.x, e.y, e.z, e.yaw) : 0, row: e.rows, turn: e.o.ride ? spin : boat?.d === e.id ? boat.w : 0 });
    if (e.o.ride && e.o.beat !== e.beat) { e.beat = e.o.beat; const d = own ? 4 : dist(e.x, e.z); if (d < 38) play(tread(e.x, e.y, e.z), d + (e.speed < 2 ? 12 : 0)); } e.o.g.position.set(e.x, e.y + (P ? e.o.lift : 0) + (nag ? D.HORSE.seat + nag.o.rise : 0), e.z); e.o.g.rotation.y = face;
    if (e.rows) { const n = Math.floor((e.o.oar ?? 0) - .06); if (n !== e.dip) { e.dip = n; dipIn(e.o, boat, dist(e.x, e.z)); } }
    if (!P && !e.dead) { const T = performance.now() / 1000; if (e.noise === undefined) e.noise = T + Math.random() * 8; if (T > e.noise) { const q = e.o.kind, idle = { boar: [Math.random() < .75 ? 'snore' : 'snort', 3, 5], bear: ['huff', 5, 8], chicken: ['cluck', 8, 18], gull: ['gull', 10, 25], rooster: ['rooster', 25, 60], horse: [Math.random() < .8 ? 'nicker' : 'neigh', 14, 40] }[q]; e.noise = T + (idle ? idle[1] + Math.random() * idle[2] : 99); if (idle) play(idle[0], dist(x, z)); } } // boars snore, bears huff, hens cluck
  }
}
// your own body: your legs when you sit, and all of you when you die
function body(now, dt) {
  const dead = me.hp <= 0, it = held(), boat = !dead && world.boats.get(me.boat), nag = !dead && me.horse ? view.ents.get(me.horse) : null, eats = act.eat > 0, down = !dead && (me.sit || boat && (!it || it.row) || nag && !it) && !eats, show = dead || down || (!!view.self?.seated && !boat && !nag); if (!show) { if (view.self) { view.self.g.visible = false; view.self.s.sit = 0; } return; } // through your own eyes you see your legs when you sit
  const look = metas.get(me.id)?.l ?? face, p = view.me(look, dead && G.fell ? G.fell.eq : SLOTS.map(s => me.eq[s]?.id ?? 0), dead || (me.sit && !eats) ? 0 : it?.id ?? 0), turned = !!boat || !!nag, yaw = dead && G.fell ? G.fell.yaw : boat ? boat.yaw : nag ? me.hy : me.yaw; p.j.head.visible = dead;
  if (!p.g.visible) { p.g.visible = true; if (!dead || !G.fell || now - G.fell.t > 2) p.fall = dead ? 1 : 0; else { p.fall = 0; p.seen = true; } }
  p.update(dt, { speed: dead || nag ? 0 : me.speed ?? 0, pitch: dead ? 0 : me.pitch, dead, swim: me.swim, reload: act.reload > 0, eat: act.eat > 0, air: !dead && !nag && !me.ground && !me.slide && !me.swim && !me.climb, climb: me.climb && !me.ground, vy: me.vy, dir: Math.atan2(-me.vx, -me.vz) - me.yaw, phase: bob / 6.28319, sit: nag ? 5 : boat ? it?.row ? 3 : 4 : me.sit, look: turned ? lerpA(0, me.yaw - yaw, 1) : 0, floor: me.sit || view.self?.seated ? floorAt(me.x, me.y, me.z, me.yaw) : undefined, row: oar.on, own: true, stroke: oar.n, turn: oar.turn }); p.g.position.set(me.x, (dead ? me.swim ? -.5 : me.y : G.ey ?? me.y) + p.lift + (nag ? D.HORSE.seat + nag.o.rise : 0), me.z); p.g.rotation.y = yaw; if (!dead) { const k = Math.max(0, -me.pitch - .55) * .34; p.g.position.x += Math.sin(me.yaw) * k; p.g.position.z += Math.cos(me.yaw) * k; } /* looking down, the body slips back a little so the eyes never end up inside the chest */ view.cutOn.value = dead ? 0 : 1; /* the dead body is seen whole */
}
const turn = { yaw: 0, pitch: 0, on: false };
function mirror(dt) { // you, beside the inventory: you look to where the mouse is
  if (ui.panel !== 'inv') { turn.on = false; return; } const c = $('you'), b = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(b.width * k), h = Math.round(b.height * k); if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const [x, y] = ui.mouse ?? [b.left + b.width / 2, b.top + b.height * .2], yaw = Math.atan((x - b.left - b.width / 2) / 210), pitch = Math.atan((b.top + b.height * .17 - y) / 330) * 1.05, q = turn.on ? 1 - Math.exp(-dt * 11) : 1; turn.on = true; turn.yaw += (yaw - turn.yaw) * q; turn.pitch += (pitch - turn.pitch) * q;
  view.doll(c, dt, metas.get(me.id)?.l ?? face, SLOTS.map(s => me.eq[s]?.id ?? 0), held()?.id ?? 0, turn.yaw, turn.pitch);
}
function camera(now, dt, k) { // through your eyes, or around your body after death
  const cam = view.cam, dead = me.hp <= 0, r = () => (Math.random() - .5) * shake;
  const nag = !dead && me.horse ? view.ents.get(me.horse) : null, E = D.eye(me); eyeH += (E - eyeH) * (1 - Math.exp(-dt * 8)); dip *= Math.exp(-dt * 9); sag += (dip - sag) * Math.min(1, dt * 24); // the knees take up a landing
  if (!dead) { cam.position.set(me.x, G.ey + eyeH + (nag ? nag.o.rise * .8 : -Math.sin(bob * 2) * .02 * k) - sag, me.z); if (!nag) { const a = Math.cos(bob - .9) * .011 * k; cam.position.x -= Math.cos(me.yaw) * a; cam.position.z += Math.sin(me.yaw) * a; } /* the head goes down into each step and over to the foot it stands on */ const p = view.self, q = p?.g.visible ? p.seated ?? 0 : 0; if (q) { p.g.updateMatrixWorld(true); cam.position.lerp(tmpV.set(0, .15, -.13).applyMatrix4(p.j.head.matrixWorld), q); } /* seated, the eyes are where the head is */ cam.rotation.set(me.pitch - Math.sin(jolt * Math.PI) * .011 + r() * .03, me.yaw + r() * .03, r() * .05); back = 1; return; }
  const X = me.x, Y = Math.max(me.y, -.6) + .7, Z = me.z, want = 4.2, yaw = (G.fell?.yaw ?? 0) + 2.5 + (now - (G.fell?.t ?? now)) * .12, pitch = -.34;
  const cp = Math.cos(pitch), bx = Math.sin(yaw) * cp, by = -Math.sin(pitch), bz = Math.cos(yaw) * cp, hit = world.ray(X, Y, Z, bx, by, bz, want + .3), far = Math.max(.35, Math.min(want, (hit?.d ?? 99) - .3)); back = far < back ? far : back + (far - back) * Math.min(1, dt * 6);
  cam.position.set(X + bx * back, Math.max(Y + by * back, world.h(X + bx * back, Z + bz * back) + .25), Z + bz * back); cam.rotation.set(pitch + r() * .03, yaw + r() * .03, r() * .05);
}
const mv = new DataView(new ArrayBuffer(27)), bv = new DataView(new ArrayBuffer(17)), tmpV = view.cam.position.clone();
function tell(now) { if (now - lastMove < 1 / 15 || me.hp <= 0) return; lastMove = now; mv.setUint8(0, 2);[me.x, me.y, me.z, me.yaw % 6.28319, me.pitch].forEach((v, i) => mv.setFloat32(1 + i * 4, v)); mv.setUint8(21, (me.speed > .5 ? !me.horse && me.speed > (me.swim ? 3.1 : 5) ? 3 : 1 : 0) | (me.ground || me.swim || me.slide ? 0 : me.climb ? 8 : 4) | (me.sit ? 16 * (me.sit * 2 - 1) : 0) | (me.boat && oar.on ? 64 : 0)); mv.setUint8(22, me.sel); mv.setFloat32(23, me.hy); net.send(mv.buffer.slice(0, me.horse ? 27 : 23));
  const b = me.boat && world.boats.get(me.boat); if (b && b.d === me.id && b.x !== undefined) { bv.setUint8(0, 3); [b.x, b.z, b.yaw % 6.28319, b.v].forEach((v, i) => bv.setFloat32(1 + i * 4, v)); net.send(bv.buffer.slice(0)); } }

// ---------------------------------------------------------------- the loop
// The time of the screen's own refresh is used, not the moment this code happens to run: everything moves exactly as far as the time between two pictures
let last = performance.now();
function frame(t = performance.now()) {
  if (!DEBUG || document.visibilityState === 'visible') requestAnimationFrame(frame); const raw = Math.max(0, (t - last) / 1000); last = t; count(raw); if (G.on && view.pace(raw)) ui.toast('This computer draws the island slowly. Esc, Settings, Graphics: Low makes it faster');
  step(t / 1000, Math.min(.1, raw));
}
function step(now, dt) {
  const cam = view.cam;
  if (G.on) {
    if (me.hp > 0 && !G.moving) { for (let left = dt; left > 0; left -= .034) walk(Math.min(left, .034)); tell(now); } if (act.down && playing() && !me.sit) { const k = held()?.kind; if (k !== 'gun' && k !== 'bow' && k !== 'place' && k !== 'food' && k !== 'lock' && k !== 'bomb' && !held()?.plan) click(); else if (k === 'bow' && !act.drawing) click(); }
    { const t = performance.now() / 1000, it = held(); if (G.wheel && (!it?.plan || !playing())) shut(false); // the plan: hold the left button for a second where the outline is green
      if (G.hold) { if (!act.down || !it?.plan || !playing() || G.wheel) G.hold = 0; else if (!ghost?.ok) G.hold = t; else if (t - G.hold >= 1) { net.send({ t: 'build', c: ghost.c }); G.hold = t + .25; } } ui.holdRing(G.hold ? (t - G.hold) / 1 : 0); }
    const it = held(); if (act.drawing) act.draw = Math.min(1, act.draw + dt / it.draw); act.swing = Math.min(1, act.swing + dt / (act.swingT || .4)); act.recoil = Math.max(0, act.recoil - dt * 4); act.eat = Math.max(0, act.eat - dt); act.reload = Math.max(0, act.reload - dt); sway = sway.map(v => v * Math.max(0, 1 - dt * 8)); shake = Math.max(0, shake - dt * 3); jolt = Math.max(0, jolt - dt * 7);
    const z = act.alt && it?.kind === 'gun' && !act.reload ? 1 : act.draw * .25; zoom += (z - zoom) * Math.min(1, dt * 9); const fov = 75 - zoom * (it?.scope ? 57 : it?.zoom ? 42 : 18); /* a telescope brings things closest */ if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); } document.body.classList.toggle('zoom', zoom > .6);
    if (G.soft && edge && playing()) me.yaw -= edge * dt * 2;
    G.ey = G.ey === undefined || Math.abs(G.ey - me.y) > 1.2 ? me.y : G.ey + (me.y - G.ey) * Math.min(1, dt * 18); others(dt); const k = me.ground ? Math.min(1, me.speed / 6) : 0; body(now, dt); camera(now, dt, k); ui.energy(me.energy, me.tired); view.hour = G.hour ?? D.clock(hostWall()); G.pour = G.rain ?? D.rain(hostWall()); ui.compass(me.yaw, view.hour); if (now - lastMini > .03) { lastMini = now; ui.mini(); }
    if (me.hp > 0) look(); else { view.showGhost(null); ui.prompt('', ''); ui.focus(null); } bars(); const eq = SLOTS.map(s => me.eq[s]?.id ?? 0); view.viewHands(it?.id ?? 0, D.SKINS[(metas.get(me.id)?.l ?? face)[0]], eq); view.moveHands({ swing: act.swing, draw: act.draw, empty: !D.count(me.inv, 'arrow'), reload: act.reload > 0 ? 1 - act.reload / act.reloadT : 0, recoil: act.recoil, eat: act.eat, bob: me.horse ? now * 9 : bob, speed: me.horse ? me.speed * .4 : me.speed ?? 0, zoom: it?.kind === 'gun' ? zoom : 0, sway, show: me.hp > 0 && (!view.self?.g.visible || (!me.sit && !me.boat && !me.horse && !(view.self.seated > .05))) }); if (now - lastRec > 3) { lastRec = now; record(); if (ui.panel === 'map') ui.map(); }
  } else if (stage.yaw !== undefined) { view.cam.rotation.y = stage.yaw + Math.sin(now * .18) * .02; pose(); actors.forEach((p, i) => { p.update(dt, { speed: 0, pitch: Math.sin(now * .7 + i) * .06 }); }); }
  for (const [id, b] of view.bombs) { b.left -= dt; const p = b.o.position; if (now > b.next) { b.next = now + (b.left < 2.5 ? .16 : .42); play('fuse', dist(p.x, p.z)); view.burst(p.x, p.y + .34, p.z, 0xffc53d, 3, 1.2, .035); } if (b.left < -3) view.unbomb(id); }
  const heard = G.on && document.hasFocus(), W = view.rain, shoreM = G.on ? world.inland(me.x, me.z) : 99; if (W.update(dt, G.on ? G.pour ?? 0 : 0)) setTimeout(() => G.on && play('thunder'), 600 + Math.random() * 2600);
  wilds(view.hour, heard && W.k < .3); nature(G.on ? Math.max(0, 1 - Math.max(0, shoreM > 0 ? shoreM / 80 : -shoreM / 260)) ** 1.7 * Math.max(0, 1 - Math.max(0, me.y - 6) / 45) : .35, W.k, W.roof, !G.on || heard); view.frame(dt); if (G.on) mirror(dt); view.render(G.on && me.hp > 0);
}
let lastMini = 0;
function bars() { // small bars over barrels and crates nearby
  // no bars float over barrels and crates: the one at the top of the screen tells how much is left
}
stage(); requestAnimationFrame(frame);
setTimeout(() => { makeIcons(144, (out, done) => { ui.icons = { ...out }; if (G.on) ui.inv(); if (done) ui.chart(); }); }, 60);
if (DEBUG) window.fs = { G, me, net, view, ui, world, step, keys, act, click, loose, use, D, select, look, get target() { return target; }, get ghost() { return ghost; }, itemMesh, focus, metas };
