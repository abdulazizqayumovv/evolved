// Houses of the bots. A bot gathers wood, picks a flat place, raises a small house piece by piece,
// locks the door, later makes the walls stronger, and repairs whatever somebody blew up.
import * as D from '../shared/defs.js';
import { World } from '../shared/world.js';
const { STRUCTS, CELL, SLOTS, ITEMS, TIER_ITEM } = D;

export const MAX_HOMES = 12;
const R = (sim, a, b) => a + Math.floor(sim.rand() * (b - a + 1));

// home: { g: [cellX, cellZ], w, d: size in cells, y: floor height, door, win: number of the outer edge, m: how strong it will get }
export function cleanHome(h) {
  if (!h || !Array.isArray(h.g) || ![...h.g, h.w, h.d, h.door, h.win, h.m].every(Number.isInteger) || !Number.isFinite(h.y)) return null;
  if (h.g.length !== 2 || h.g.some(v => Math.abs(v) > D.WORLD / 2 / CELL + 2) /* anywhere on the island, desert included */ || h.w < 1 || h.w > 2 || h.d < 1 || h.d > 2) return null;
  const n = 2 * (h.w + h.d); return { g: [...h.g], w: h.w, d: h.d, y: h.y, door: ((h.door % n) + n) % n, win: h.win, m: Math.max(0, Math.min(2, h.m)), full: !!h.full };
}
// the outer edges: grid place, centre, and which way is out
function edges(h) {
  const [x, z] = h.g, l = [];
  for (let i = 0; i < h.w; i++) l.push([[x + i, z, 0, 0], (x + i + .5) * CELL, z * CELL, 0, -1], [[x + i, z + h.d, 0, 0], (x + i + .5) * CELL, (z + h.d) * CELL, 0, 1]);
  for (let j = 0; j < h.d; j++) l.push([[x, z + j, 0, 1], x * CELL, (z + j + .5) * CELL, -1, 0], [[x + h.w, z + j, 0, 1], (x + h.w) * CELL, (z + j + .5) * CELL, 1, 0]);
  return l;
}
export const spot = (h, out) => { const e = edges(h)[h.door]; return { x: e[1] + e[3] * out, z: e[2] + e[4] * out }; }; // metres out of (or into) the door
function plan(h) {
  const es = edges(h), l = [], cells = []; for (let i = 0; i < h.w; i++) for (let j = 0; j < h.d; j++) cells.push([h.g[0] + i, h.g[1] + j]);
  for (const [a, b] of cells) l.push({ k: 'foundation', g: [a, b, 0, 0] });
  const c = spot(h, .8 - (es[h.door][3] ? h.w : h.d) * CELL); l.push({ k: 'chest', x: c.x, z: c.z, r: Math.atan2(es[h.door][3], es[h.door][4]) });
  es.forEach((e, i) => l.push({ k: i === h.door ? 'doorway' : i === h.win ? 'window' : 'wall', g: e[0] }));
  for (const [a, b] of cells) l.push({ k: 'floor', g: [a, b, 1, 0] });
  l.push({ k: 'door', g: es[h.door][0] });
  return l;
}
const find = (sim, p) => p.g ? sim.w.keys.get(World.key(p.k, p.g)) : sim.w.near(p.x, p.z).find(s => s.k === p.k && Math.hypot(s.x - p.x, s.z - p.z) < .3);
export const doorOf = (sim, h) => sim.w.keys.get(World.key('door', edges(h)[h.door][0]));
export const chestOf = (sim, h) => find(sim, plan(h).find(p => p.k === 'chest'));

// What the house needs next, and what that costs
export function nextStep(sim, h) {
  const l = plan(h);
  for (const p of l) {
    const d = STRUCTS[p.k], s = find(sim, p); if (!s) return { p, item: 'wood', n: d.place ? 120 : d.cost[0] };
    if (s.hp < d.hp[s.m]) return { p, s, fix: true, item: TIER_ITEM[s.m], n: d.place ? 20 : Math.ceil(d.cost[s.m] / 2) };
  }
  for (const p of l) if (p.g) { const s = find(sim, p); if (s.m < h.m) return { p, s, item: TIER_ITEM[s.m + 1], n: STRUCTS[p.k].cost[s.m + 1] }; }
  return null;
}
export function raise(sim, pid, h, st) { // returns false when the place turned out to be impossible
  const { p, s } = st, pos = s ?? { x: p.g ? (p.g[0] + .5) * CELL : p.x, y: h.y, z: p.g ? (p.g[1] + .5) * CELL : p.z };
  if (s) { if (!st.fix) s.m++; s.hp = STRUCTS[s.k].hp[s.m]; sim.all({ t: 'st', s: sim.pubStruct(s) }); }
  else {
    const q = { ...p, g: p.g && [...p.g], y: p.k === 'floor' ? sim.w.floorBase(p.g[0], p.g[1], 1) : h.y };
    if (sim.w.check(q, id => id === pid)) return false;
    sim.addStruct(q, pid, 0, p.k === 'door' ? { lock: 1 } : undefined);
  }
  if (sim.conns.size) sim.around(pos.x, pos.z, { t: 'fx', k: 'build', p: [pos.x, pos.y + 1, pos.z] }, 50);
  return true;
}

// A flat, free place near x,z
function site(sim, x, z, near = 12, far = 45) {
  const { w } = sim;
  for (let i = 0; i < 30; i++) {
    const a = sim.rand() * 6.28, r = near + sim.rand() * (far - near), W = R(sim, 1, 2), L = R(sim, 1, 2), g = [Math.floor((x + Math.cos(a) * r) / CELL), Math.floor((z + Math.sin(a) * r) / CELL)];
    let lo = 1e9, hi = -1e9; for (let p = 0; p <= W * 2; p++) for (let q = 0; q <= L * 2; q++) { const y = w.h((g[0] + p / 2) * CELL, (g[1] + q / 2) * CELL); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (lo < 1.6 || hi > 22 || hi - lo > 1.3) continue;
    const cx = (g[0] + W / 2) * CELL, cz = (g[1] + L / 2) * CELL; if (Math.max(Math.abs(cx), Math.abs(cz)) > D.WORLD * .45) continue;
    if (w.road(cx, cz) < Math.hypot(W, L) * CELL / 2 + 6 || w.near(cx, cz, 6).length || w.boxAt(cx, cz) || w.nodesNear(cx, cz, Math.hypot(W, L) * CELL / 2 + 1.8).some(n => n.r) || w.blocked(cx, cz, Math.hypot(W, L) * CELL / 2 + 1)) continue;
    const h = { g, w: W, d: L, y: hi + .12, door: 0, win: -1, m: 0, full: false }, n = 2 * (W + L);
    const open = [...Array(n).keys()].filter(i => { h.door = i; const f = spot(h, .4), s = spot(h, 1.8); return h.y - w.h(f.x, f.z) < .45 && Math.abs(w.h(s.x, s.z) - w.h(f.x, f.z)) < 1 && !w.nodesNear(s.x, s.z, .9).some(q => q.r); });
    if (!open.length) continue;
    h.door = open[R(sim, 0, open.length - 1)]; h.win = n > 4 || sim.rand() < .4 ? (h.door + R(sim, 1, n - 1)) % n : -1;
    h.m = sim.rand() < .5 ? 0 : sim.rand() < .72 ? 1 : 2;
    return h;
  }
  return null;
}
export const homes = sim => [...sim.known.values()].filter(r => r.bot && r.home).length;
export function settle(sim, b, x = b.x, z = b.z, near, far) { // the bot takes a place and gets a record, so its house survives a change of host
  const h = homes(sim) < MAX_HOMES && site(sim, x, z, near, far); if (!h) return null;
  let r = sim.known.get(b.pid);
  if (!r) { const pid = sim.nextPid++; r = { pid, key: 'bot-' + pid, bot: true, name: b.name }; sim.known.set(pid, r); }
  r.home = h; r.look = b.look; r.on = sim.wall(); b.pid = r.pid; return r;
}
export function abandon(sim, r) { r.home = null; for (const s of [...sim.w.structs.values()]) if (s.o === r.pid && sim.w.structs.has(s.s)) sim.dropStruct(s); }

// The first time there is something worth taking. After that only what the bot carries home.
export function stockUp(sim, b, r) {
  const c = chestOf(sim, r.home); if (!c?.inv) return;
  const put = (id, a, z) => D.give(c.inv, D.makeSlot(id, R(sim, Math.round(a), Math.round(z)))), t = b.tier ?? 1;
  if (r.home.full) { if (c.inv.filter(Boolean).length < 9) { put('wood', 10, 40); put('stone', 10, 30); if (sim.rand() < .4) put(['rope', 'leather', 'iron_bar', 'cooked_boar', 'feather'][R(sim, 0, 4)], 1, 4); } return; }
  r.home.full = true; const k = 1 + r.home.m * .7;
  put('wood', 80, 180); put('stone', 60, 160); put('rope', 3, 8); put('leather', 4, 10); put('iron_bar', 4 * k, 9 * k); put('sulfur', 5 * k, 12 * k); put('charcoal', 10, 25); put('cooked_boar', 2, 5);
  if (sim.rand() < .25 * k) put('steel_bar', 1, 1 + Math.round(k)); if (sim.rand() < .25) put('gunpowder', 4, 12); if (sim.rand() < .2) put('lock', 1, 1);
  const T = D.BOT_TIERS[Math.min(4, t + (sim.rand() < .5 ? 1 : 0))]; const w = T.w[R(sim, 0, T.w.length - 1)]; if (w !== 'musket' && (w !== 'pistol' || sim.rand() < .15)) D.give(c.inv, D.makeSlot(w));
  for (const id of T.eq) if (sim.rand() < .2) D.give(c.inv, D.makeSlot(id));
  if (sim.rand() < .05) put('dynamite', 1, 1);
}
// A new island already has a few houses
export function firstHomes(sim, n = 6) {
  for (const b of [...sim.actors.values()].filter(a => a.bot)) { // the first bots that find a good place, the island is big and not every corner suits a house
    if (homes(sim) >= n) break; const r = settle(sim, b, b.x, b.z, 8, 60); if (!r) continue;
    for (let i = 0, st; i < 90 && (st = nextStep(sim, r.home)); i++) if (!raise(sim, r.pid, r.home, st)) { abandon(sim, r); break; }
    if (r.home) stockUp(sim, b, r);
  }
}
