// Worlds saved when the island had another shape. Every base of a real player is carried to a flat place on the new one,
// with everything in it, and its owner next to it. Bots simply build new houses.
import { CELL, WORLD, NODES } from '../shared/defs.js';

// only(x, z): carry just the bases that stand there, everything else stays as it was
export function moveOld(sim, s, only) {
  const w = sim.w, real = new Set((s.players ?? []).filter(r => r && !r.bot).map(r => r.pid)), out = [], placed = [];
  const list = (s.structs ?? []).filter(q => q && Number.isFinite(q.y) && (Array.isArray(q.g) && q.g.length === 4 ? q.g.every(Number.isInteger) : [q.x, q.z].every(Number.isFinite)));
  const at = q => q.g ? [(q.g[0] + .5) * CELL, (q.g[1] + .5) * CELL] : [q.x, q.z];
  const left = new Set(list), bases = [];
  for (const q of list) if (left.delete(q)) { // pieces that stand close together are one base
    const l = [q]; for (let i = 0; i < l.length; i++) { const [x, z] = at(l[i]); for (const o of left) { const [a, b] = at(o); if (Math.hypot(a - x, b - z) < 9) { left.delete(o); l.push(o); } } }
    if (only && !l.some(o => only(...at(o)))) { out.push(...l); placed.push(...l.map(o => ({ x: at(o)[0], z: at(o)[1], R: 2 }))); continue; }
    if (l.some(o => real.has(o.o))) bases.push(l.filter(o => real.has(o.o)));
  }
  const players = (s.players ?? []).filter(r => r && !r.bot).map(r => only ? { ...r } : { ...r, x: undefined, y: undefined, z: undefined }); if (only) players.push(...(s.players ?? []).filter(r => r?.bot).map(r => Array.isArray(r.home?.g) && only((r.home.g[0] + 1) * CELL, (r.home.g[1] + 1) * CELL) ? { ...r, home: undefined } : r));
  for (const l of bases.sort((a, b) => b.length - a.length)) {
    const floors = l.filter(q => q.k === 'foundation' && q.g), P = l.map(at), xs = P.map(p => p[0]), zs = P.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, R = Math.max(...P.map(p => Math.hypot(p[0] - cx, p[1] - cz))) + 2.5;
    let best = null;
    for (let i = 0; i < 9000 && !best; i++) {
      const X = (sim.rand() - .5) * WORLD * .8, Z = (sim.rand() - .5) * WORLD * .8, y = w.h(X, Z), easy = i > 5000; if (y < 2 || y > 18) continue;
      const dx = Math.round((X - cx) / CELL), dz = Math.round((Z - cz) / CELL); if (placed.some(p => Math.hypot(p.x - X, p.z - Z) < p.R + R + 14) || w.blocked(X, Z, Math.min(R, 3)) || w.caveAt(X, Z, R + 3) || w.road(X, Z) < R + 7) continue; // not in a cave, not on a road
      if (w.nodesNear(X, Z, R).filter(n => n.r && !NODES[n.t].pick).length > (easy ? 12 : 1)) continue;
      let dy = -1e9, ok = true, low = 1e9; const spots = floors.length ? floors : [{ g: [Math.floor(cx / CELL), Math.floor(cz / CELL)], y: 0 }];
      for (const f of spots) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) { const h = w.h((f.g[0] + dx + a) * CELL, (f.g[1] + dz + b) * CELL); dy = Math.max(dy, h - f.y); low = Math.min(low, h - f.y); if (h < 1.2 || w.blocked((f.g[0] + dx + a) * CELL, (f.g[1] + dz + b) * CELL, .6)) ok = false; }
      if (ok && dy - low < 2.8) best = { dx, dz, dy: dy + .12, x: X, z: Z, R };
    }
    if (!best) continue; placed.push(best);
    for (const q of l) {
      const o = { ...q, y: q.y + best.dy };
      if (q.g) o.g = [q.g[0] + best.dx, q.g[1] + best.dz, q.g[2], q.g[3]];
      else { o.x += best.dx * CELL; o.z += best.dz * CELL; const c = v => Math.floor(v / CELL); if (!l.some(f => f.g && (f.k === 'foundation' || f.k === 'floor') && f.g[0] === c(q.x) && f.g[1] === c(q.z) && Math.abs(f.y - q.y) < .3)) o.y = w.h(o.x, o.z); } // things outside stand on the new ground
      out.push(o);
    }
    for (const r of players) if (!r.moved && l.some(q => q.o === r.pid)) {
      r.moved = true; for (let a = 0; a < 6.2; a += .4) { const x = best.x + Math.cos(a) * (R + 3), z = best.z + Math.sin(a) * (R + 3), y = w.h(x, z); if (y > 1 && !w.blocked(x, z, 1) && !w.nodesNear(x, z, 1).length) { Object.assign(r, { x, y, z, yaw: Math.atan2(x - best.x, z - best.z) }); break; } }
    }
  }
  return { ...s, players, structs: out, sleep: only ? s.sleep : [] };
}
