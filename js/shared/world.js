// The island: terrain, resource nodes, structures, collisions and building rules.
// Host and every client build the same island from the same seed.
import { WORLD, GRID, CELL, STOREY, NODES, STRUCTS, BODY_R, BODY_H, GRAVITY, REACH_BUILD, EYE, TOOLBOX, TIER_ITEM, CLIMB, FENCE, isFence } from './defs.js';
import { island, rng } from './island.js';
import { CAVES, rock } from './cave.js';
export { rng };

export const SEED = 4107;
const HALF = WORLD / 2, CS = WORLD / GRID, NONE = [];
const HULL = [[0, -2], [0, 1.95], [-.5, -1], [.5, -1], [-.6, 0], [.6, 0], [-.55, 1], [.55, 1], [-.36, 1.9], [.36, 1.9]]; // where a boat touches things: [to the right, back]
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, FACE = { x: 0, y: 0, z: 0, l: 1 };

export class World {
  constructor(seed = SEED) {
    this.seed = seed; const b = island(seed); this.H = b.H; this.fbm = b.fbm; this.sites = b.sites; this.litter = b.litter; this.weeds = b.weeds; this.solids = b.solids; this.caves = b.caves; this.grown = b.grown; this.fresh = b.fresh; this.inland = b.inland; this.coast = b.coast; this.lush = b.lush; this.dry = b.dry; this.DRY = b.DRY; this.road = b.road; this.roads = b.roads; this.ROADD = b.ROADD; // shared, never changed
    this.structs = new Map(); this.keys = new Map(); this.sh = new Map(); this.nh = new Map(); this.boxes = new Set(); // toolboxes
    this.boats = new Map(); // id -> { id, o: owner, x, z, yaw, v: speed, w: turning, hp, seats }
    this.nodes = b.nodes.map(n => ({ ...n, alive: true }));
    for (const n of this.nodes) { const k = this.nk(n.x, n.z); (this.nh.get(k) ?? this.nh.set(k, []).get(k)).push(n); }
  }
  solidsAt(x, z) { return this.solids.get((Math.floor(x / 8) + 512) * 1024 + Math.floor(z / 8) + 512) ?? NONE; } // rocks, ruins, cars, cave walls
  blocked(x, z, R) { const s = this.caveAt(x, z, R); if (s) { const y = this.h(x, z); for (const k of [.3, 1.2, 2.2]) if (this.stone(s, x, y + k, z) < R) return true; } return this.solidsAt(x, z).some(o => o.b ? x > o.b[0] - R && x < o.b[3] + R && z > o.b[2] - R && z < o.b[5] + R : Math.hypot(o.x - x, o.z - z) < o.r + R); }
  // ------------------------------------------------------------ caves, see cave.js
  caveAt(x, z, R = 0) { for (const s of this.caves) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.R + R) ** 2) return s; return null; }
  stone(s, x, y, z) { const c = Math.cos(s.rot), n = Math.sin(s.rot), dx = x - s.x, dz = z - s.z; return rock(CAVES[s.den], dx * c - dz * n, y - s.y, dx * n + dz * c); } // metres to the rock of this cave
  face(s, x, y, z, o = { x: 0, y: 0, z: 0 }) { const e = .07; o.x = this.stone(s, x + e, y, z) - this.stone(s, x - e, y, z); o.y = this.stone(s, x, y + e, z) - this.stone(s, x, y - e, z); o.z = this.stone(s, x, y, z + e) - this.stone(s, x, y, z - e); const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; o.l = l / 2 / e; return o; } // which way the surface looks; l: how fast the distance grows
  crown(x, z) { const s = this.caveAt(x, z); if (!s) return null; let y = s.y + CAVES[s.den].top, lo = this.h(x, z) + .3; while (y > lo) { const d = this.stone(s, x, y, z); if (d < .05) return y; y -= Math.max(.06, d * .6); } return null; } // how high its stone reaches here
  inCave(x, y, z) { const s = this.caveAt(x, z); if (!s) return null; const top = s.y + CAVES[s.den].top; for (let p = y + 2.2; p < top;) { const d = this.stone(s, x, p, z); if (d < .03) return s; p += Math.max(.25, d * .6); } return null; } // stone overhead

  // ------------------------------------------------------------ terrain
  h(x, z) {
    const N = GRID + 1, fx = clamp((x + HALF) / CS, 0, GRID - .001), fz = clamp((z + HALF) / CS, 0, GRID - .001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, H = this.H, o = j * N + i;
    const a = H[o], b = H[o + 1], c = H[o + N], d = H[o + N + 1];
    return u > v ? a + u * (b - a) + v * (d - b) : a + v * (c - a) + u * (d - c);
  }
  slope(x, z) { return Math.hypot(this.h(x + 1, z) - this.h(x - 1, z), this.h(x, z + 1) - this.h(x, z - 1)) / 2; }

  steep(x, z) { // ground too steep to stand on: the way up [x, z] and how steep, or null
    const e = .35, gx = (this.h(x + e, z) - this.h(x - e, z)) / e / 2, gz = (this.h(x, z + e) - this.h(x, z - e)) / e / 2, m = Math.hypot(gx, gz); return m > CLIMB && this.slope(x, z) > CLIMB * .85 ? [gx / m, gz / m, m] : null;
  }

  // ------------------------------------------------------------ nodes
  nk(x, z) { return (Math.floor(x / 8) + 512) * 1024 + Math.floor(z / 8) + 512; }
  nodesNear(x, z, R) {
    const out = [], a = Math.ceil(R / 8), cx = Math.floor(x / 8) + 512, cz = Math.floor(z / 8) + 512;
    for (let i = cx - a; i <= cx + a; i++) for (let j = cz - a; j <= cz + a; j++) {
      const l = this.nh.get(i * 1024 + j);
      if (l) for (const n of l) if (n.alive && Math.hypot(n.x - x, n.z - z) < R + n.r) out.push(n);
    }
    return out;
  }

  // ------------------------------------------------------------ structures
  // s: { s: id, k: kind, o: owner, g: [cellX, cellZ, level, dir] for grid pieces, x,y,z,r: yaw, m: tier 0/1, hp, open }
  static key(k, g) {
    if (k === 'foundation' || k === 'floor') return `f${g[0]},${g[1]},${g[2]}`;
    if (k === 'stairs') return `s${g[0]},${g[1]},${g[2]}`;
    if (k === 'door') return `d${g[3]},${g[0]},${g[1]},${g[2]}`;
    return `e${g[3]},${g[0]},${g[1]},${g[2]}`;
  }
  ck(cx, cz) { return (cx + 512) * 1024 + cz + 512; }
  add(s) {
    if (s.g) { // centre of a grid piece
      const [gx, gz, , d] = s.g, e = STRUCTS[s.k].edge || s.k === 'door';
      s.x = gx * CELL + (e && d === 1 ? 0 : CELL / 2); s.z = gz * CELL + (e && d === 0 ? 0 : CELL / 2);
      this.keys.set(World.key(s.k, s.g), s);
    }
    this.structs.set(s.s, s); if (s.k === 'toolbox') this.boxes.add(s);
    const k = this.ck(Math.floor(s.x / CELL), Math.floor(s.z / CELL));
    (this.sh.get(k) ?? this.sh.set(k, new Set()).get(k)).add(s);
    this.rebox(s);
    return s;
  }
  remove(id) {
    const s = this.structs.get(id); if (!s) return;
    this.structs.delete(id); this.boxes.delete(s);
    if (s.g) this.keys.delete(World.key(s.k, s.g));
    const k = this.ck(Math.floor(s.x / CELL), Math.floor(s.z / CELL)), set = this.sh.get(k);
    set?.delete(s); if (set && !set.size) this.sh.delete(k);
    return s;
  }
  near(x, z, a = 1) {
    const out = [], cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    if (!this.structs.size) return out;
    for (let i = cx - a; i <= cx + a; i++) for (let j = cz - a; j <= cz + a; j++) { const s = this.sh.get(this.ck(i, j)); if (s) out.push(...s); }
    return out;
  }
  // collision boxes [x0,y0,z0,x1,y1,z1]
  rebox(s) {
    const { x, y, z } = s, b = [], C = CELL / 2, T = .1;
    const wall = (a0, a1, y0, y1, t = T) => b.push(s.g[3] === 0 ? [x + a0, y + y0, z - t, x + a1, y + y1, z + t] : [x - t, y + y0, z + a0, x + t, y + y1, z + a1]);
    switch (s.k) {
      case 'foundation': b.push([x - C, y - 3.2, z - C, x + C, y, z + C]); break;
      case 'floor': b.push([x - C, y - .2, z - C, x + C, y, z + C]); break;
      case 'wall': wall(-C, C, 0, STOREY); break;
      case 'doorway': wall(-C, -.65, 0, STOREY); wall(.65, C, 0, STOREY); wall(-.65, .65, 2.3, STOREY); break;
      case 'window': wall(-C, C, 0, 1.05); wall(-C, C, 2, STOREY); wall(-C, -.6, 1.05, 2); wall(.6, C, 1.05, 2); break;
      case 'door': if (!s.open) wall(-.65, .65, 0, 2.3, .07); break;
      case 'stairs': { // solid under the upper half so nobody walks through it
        const d = s.g[3], hi = .05;
        if (d === 0) b.push([x - C, y, z - C, x + C, y + 1.4, z - hi]);
        if (d === 1) b.push([x + hi, y, z - C, x + C, y + 1.4, z + C]);
        if (d === 2) b.push([x - C, y, z + hi, x + C, y + 1.4, z + C]);
        if (d === 3) b.push([x - C, y, z - C, x - hi, y + 1.4, z + C]);
        break;
      }
      case 'ladder': { const q = Math.abs(Math.cos(s.r)) > .7, a = q ? .3 : .05, c = q ? .05 : .3; b.push([x - a, y, z - c, x + a, y + STOREY, z + c]); break; }
      case 'torch': { const a = x + Math.sin(s.r) * .14, c = z + Math.cos(s.r) * .14; b.push([a - .13, y, c - .13, a + .13, y + .62, c + .13]); break; }
      case 'fence': case 'gate': { const c = Math.cos(s.r), n = Math.sin(s.r), t = this.tilt(s), part = (u, l) => { const px = x + c * u, pz = z - n * u, w = Math.abs(c) * l + Math.abs(n) * .06, d = Math.abs(n) * l + Math.abs(c) * .06, Y = y + t * u; return [px - w, Y - .5, pz - d, px + w, Y + STRUCTS.fence.h, pz + d]; }; s.whole = [-1, -.5, 0, .5, 1].map(u => part(u, .26)); b.push(...s.k === 'gate' && s.open ? [part(-1.2, .07), part(1.2, .07)] : s.whole); break; }
      default: { const d = STRUCTS[s.k], r = d.r * .85; b.push([x - r, y, z - r, x + r, y + d.h, z + r]); }
    }
    s.box = b;
  }
  // ---- fences: local x runs along them, in the direction (cos r, -sin r). They rise and fall with the ground under their two ends
  tilt(s) { const c = Math.cos(s.r) * FENCE, n = Math.sin(s.r) * FENCE, a = this.h(s.x - c, s.z + n), b = this.h(s.x + c, s.z - n); return s.y - (a + b) / 2 > .1 ? 0 : clamp((b - a) / FENCE / 2, -1, 1); }
  along(s, x, z) { const c = Math.cos(s.r), n = Math.sin(s.r), dx = x - s.x, dz = z - s.z, u = clamp(dx * c - dz * n, -FENCE, FENCE); return Math.hypot(dx - c * u, dz + n * u); } // metres from x,z to the line of a fence
  layFence(kind, hx, hy, hz, yaw, on) {
    let r = Math.round(yaw / (Math.PI / 12)) * Math.PI / 12, x = hx, z = hz, bd = 1.7, end = null;
    for (const s of this.near(hx, hz, 2)) if (isFence(s.k) && Math.abs(s.y - hy) < 2.2) for (const k of [-1, 1]) { // goes on from the end of a fence nearby, towards the place you look at
      const ex = s.x + Math.cos(s.r) * FENCE * k, ez = s.z - Math.sin(s.r) * FENCE * k, d = Math.hypot(ex - hx, ez - hz); if (d > bd || this.near(ex, ez, 1).some(q => q !== s && isFence(q.k) && this.along(q, ex, ez) < .2)) continue; bd = d; end = { ex, ez, d, a: s.r + (k < 0 ? Math.PI : 0), s };
    }
    if (end) { r = on === end.s || end.d < .3 ? end.a : Math.round(Math.atan2(-(hz - end.ez), hx - end.ex) / (Math.PI / 12)) * Math.PI / 12; x = end.ex + Math.cos(r) * FENCE; z = end.ez - Math.sin(r) * FENCE; if (on === end.s) hy = end.s.y; }
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), c = Math.cos(r) * FENCE, n = Math.sin(r) * FENCE; let y = (this.h(x - c, z + n) + this.h(x + c, z - n)) / 2; for (let L = 0; L < 8; L++) { const f = this.floorAt(gx, gz, L); if (f && Math.abs(f.y - hy) < .7) y = f.y; }
    return { k: kind, x, y, z, r };
  }
  stairY(s, x, z) { // height of the ramp at x,z or -Infinity
    const u = (x - s.x) / CELL + .5, v = (z - s.z) / CELL + .5;
    if (u < 0 || u > 1 || v < 0 || v > 1) return -Infinity;
    return s.y + STOREY * [1 - v, u, v, 1 - u][s.g[3]];
  }

  // What can be stood on at x,z for feet at height y
  ground(x, z, y, step = .55, r = BODY_R * .7) {
    let g = this.h(x, z);
    for (const s of this.near(x, z)) {
      if (s.k === 'stairs') { const t = this.stairY(s, x, z); if (t <= y + step + .15 && t > g) g = t; }
      if (s.k !== 'torch') for (const b of s.box) if (b[4] <= y + step && b[4] > g && x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r) g = b[4];
    }
    for (const n of this.nodesNear(x, z, r)) if ((NODES[n.t].g & 1) && n.y + n.h <= y + step && n.y + n.h > g) g = n.y + n.h;
    for (const o of this.solidsAt(x, z)) {
      const b = o.b, top = b ? b[4] : o.y1; if (top > y + step || top <= g) continue;
      if (b ? x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r : Math.hypot(x - o.x, z - o.z) < o.r + r) g = top;
    }
    const s = this.caveAt(x, z); if (s) { // down until there is stone
      let p = y + step, d = this.stone(s, x, p, z); if (d > .02) while (p > g) { p -= Math.max(.015, d * .5); d = this.stone(s, x, p, z); if (d < .015) { if (p > g) g = p; break; } }
    }
    return g;
  }

  // The ladder a body at x,y,z can hold on to
  ladderAt(x, y, z) {
    if (this.structs.size) for (const s of this.near(x, z)) if (s.k === 'ladder') {
      const n = Math.sin(s.r), c = Math.cos(s.r), dx = x - s.x, dz = z - s.z, out = dx * n + dz * c, side = dx * c - dz * n;
      if (out > -.25 && out < .8 && Math.abs(side) < .55 && y > s.y - .9 && y < s.y + STOREY + .12) return s;
    }
    return null;
  }

  // Moves a body {x,y,z,vx,vy,vz,ground}. Returns true when something blocked it. climbing: on a ladder, without weight
  move(b, dt, swimming = false, R = BODY_R, H = BODY_H, climbing = false) {
    const STEP = .55, fromX = b.x, fromZ = b.z; let hit = false;
    const dist = Math.hypot(b.vx, b.vz) * dt, n = Math.max(1, Math.ceil(dist / .25));
    for (let k = 0; k < n; k++) {
      let nx = b.x + b.vx * dt / n, nz = b.z + b.vz * dt / n;
      if (!swimming && !climbing && b.y - this.h(b.x, b.z) < .3) { // too steep to climb
        const h0 = this.h(b.x, b.z), steep = (x, z) => { const d = Math.hypot(x - b.x, z - b.z); return d > 1e-5 && (this.h(x, z) - h0) / d > 1.35; };
        if (steep(nx, nz)) { hit = true; if (!steep(nx, b.z)) nz = b.z; else if (!steep(b.x, nz)) nx = b.x; else { nx = b.x; nz = b.z; } }
      }
      for (const o of this.nodesNear(nx, nz, R)) {
        if (!o.r || b.y > o.y + o.h - .3 || b.y + H < o.y) continue;
        const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz) || .001, m = R + o.r;
        if (d < m) { nx = o.x + dx / d * m; nz = o.z + dz / d * m; hit = true; }
      }
      const hard = this.solidsAt(nx, nz); for (const o of hard) {
        if (o.b || b.y > o.y1 - STEP || b.y + H < o.y0) continue;
        const dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz) || .001, m = R + o.r;
        if (d < m) { nx = o.x + dx / d * m; nz = o.z + dz / d * m; hit = true; }
      }
      const boxes = hard.filter(o => o.b).map(o => o.b); for (const s of this.near(nx, nz)) if (s.k !== 'torch') boxes.push(...s.box);
      for (const c of boxes) {
        if (c[4] <= b.y + STEP || c[1] >= b.y + H) continue;
        const px = clamp(nx, c[0], c[3]), pz = clamp(nz, c[2], c[5]), dx = nx - px, dz = nz - pz, d = Math.hypot(dx, dz);
        if (d >= R) continue;
        hit = true;
        if (d > 1e-4) { nx = px + dx / d * R; nz = pz + dz / d * R; }
        else { // inside: leave through the nearest face
          const e = [nx - c[0], c[3] - nx, nz - c[2], c[5] - nz], m = e.indexOf(Math.min(...e));
          if (m === 0) nx = c[0] - R; else if (m === 1) nx = c[3] + R; else if (m === 2) nz = c[2] - R; else nz = c[5] + R;
        }
      }
      const cave = this.caveAt(nx, nz, R); if (cave) for (let i = 0; i < 7; i++) { // out of the stone, straight away from its surface
        let deep = 0, at = 0; for (const k of [STEP + .25, H * .62, H - .2]) { const d = R - this.stone(cave, nx, b.y + k, nz); if (d > deep) { deep = d; at = k; } } if (deep < .004) break; hit = true;
        const f = this.face(cave, nx, b.y + at, nz, FACE), q = Math.hypot(f.x, f.z); if (q < .12) { if (!i && (nx !== b.x || nz !== b.z)) { nx = b.x; nz = b.z; continue; } const a = cave.x - nx, c = cave.z - nz, l = Math.hypot(a, c) || 1; nx += a / l * .2; nz += c / l * .2; continue; } const m = Math.min(1.5, deep / Math.max(.6, f.l) / Math.max(.45, q)); nx += f.x / q * m; nz += f.z / q * m;
      }
      if (cave && this.stone(cave, nx, b.y + H * .62, nz) < -.6) hunt: for (let d = .5; d < cave.R * 2; d += .5) for (let a = 0; a < 6.28; a += Math.min(.5, 1.2 / d)) { // too deep in it to be pushed out, woken up in a rock that has grown: the nearest free ground
        const x = nx + Math.sin(a) * d, z = nz + Math.cos(a) * d, y = this.h(x, z); if (y > -.2 && [.3, 1, H].every(k => this.stone(cave, x, y + k, z) > R + .15) && !this.blocked(x, z, R)) { nx = x; nz = z; b.y = y; b.vy = 0; break hunt; }
      }
      b.x = clamp(nx, -HALF + 4, HALF - 4); b.z = clamp(nz, -HALF + 4, HALF - 4);
    }
    if (swimming) {
      b.y = Math.max(b.y + b.vy * dt, this.ground(b.x, b.z, b.y)); b.ground = b.slide = false;
      return hit;
    }
    if (!climbing) b.vy -= GRAVITY * dt;
    let y = b.y + b.vy * dt;
    if (b.vy > 0) for (const s of this.near(b.x, b.z)) for (const c of s.box)
      if (c[1] >= b.y + H - .05 && c[1] < y + H && b.x > c[0] - R * .6 && b.x < c[3] + R * .6 && b.z > c[2] - R * .6 && b.z < c[5] + R * .6) { y = c[1] - H; b.vy = 0; }
    const cave = this.caveAt(b.x, b.z); if (cave && b.vy > 0 && this.stone(cave, b.x, y + H + .06, b.z) < 0) { y = b.y; b.vy = 0; } // the head meets the roof
    const g = this.ground(b.x, b.z, b.y);
    if (y <= g || (!climbing && (b.ground || b.slide) && b.vy <= 0 && y - g < .35)) { // land, or stick to the slope going down
      b.fell = b.ground || b.slide ? 0 : Math.min(b.vy, 0); y = g; b.vy = 0; b.ground = true; b.slide = false;
      let q = b.k || climbing || g - this.h(b.x, b.z) > .02 ? null : this.steep(b.x, b.z); if (!b.k && !climbing && cave && g - this.h(b.x, b.z) > .05 && this.stone(cave, b.x, g, b.z) < .1) { const f = this.face(cave, b.x, g, b.z, FACE), l = Math.hypot(f.x, f.z); if (f.y < .74) q = [-f.x / (l || 1), -f.z / (l || 1), Math.min(3, l / Math.max(.2, f.y))]; } // on the outside of a cave it is the same // people cannot stand on a steep slope: they slide, unless something holds them
      if (q) { b.brace = Math.hypot(b.x - fromX, b.z - fromZ) < dt * .4 ? (b.brace ?? 0) + dt : 0; if (b.brace < .6) { const a = 9 * Math.min(1.6, q[2]) * dt; b.slide = true; b.ground = false; b.vx -= q[0] * a; b.vz -= q[1] * a; } }
    } else b.ground = b.slide = false;
    b.y = y;
    return hit;
  }

  // ------------------------------------------------------------ boats
  // What the hull touches at this place: 'shallow', 'deep' (the strong currents far out), 'hit', or null when it floats freely
  afloat(x, z, yaw, self = null, slack = 0) {
    const s = Math.sin(yaw), c = Math.cos(yaw); let why = null;
    for (const [a, d] of HULL) {
      const px = x + a * c + d * s, pz = z - a * s + d * c, h = this.h(px, pz), r = .14 - slack;
      if (h > -.3 + slack) return 'shallow'; if (h < -9.2 - slack || Math.max(Math.abs(px), Math.abs(pz)) > HALF - 6) why = 'deep';
      if (this.nodesNear(px, pz, r).some(n => n.r && n.y + n.h > -.3 && n.y < 1.1)) return 'hit';
      for (const o of this.solidsAt(px, pz)) if (o.b ? px > o.b[0] - r && px < o.b[3] + r && pz > o.b[2] - r && pz < o.b[5] + r && o.b[1] < 1.2 && o.b[4] > -.25 : Math.hypot(px - o.x, pz - o.z) < o.r + r && o.y0 < 1.2 && o.y1 > -.25) return 'hit';
      for (const q of this.near(px, pz)) for (const b of q.box) if (px > b[0] - r && px < b[3] + r && pz > b[2] - r && pz < b[5] + r && b[1] < 1.2 && b[4] > -.25) return 'hit';
      for (const b of this.boats.values()) if (b !== self && this.aside(b, px, pz) < r - .1) return 'hit';
    }
    return why;
  }
  aside(b, x, z) { const dx = x - b.x, dz = z - b.z, s = Math.sin(b.yaw), c = Math.cos(b.yaw), l = dx * s + dz * c; return Math.hypot(l - clamp(l, -1.45, 1.45), dx * c - dz * s) - .62; } // metres from the side of a boat, less than 0 inside
  sail(b, dt) { // moves a boat by its speed and turn. Returns what stopped it
    const x = b.x - Math.sin(b.yaw) * b.v * dt, z = b.z - Math.cos(b.yaw) * b.v * dt, yaw = b.yaw + b.w * dt, why = this.afloat(x, z, yaw, b); if (!why) { b.x = x; b.z = z; b.yaw = yaw; return null; }
    if (this.afloat(b.x, b.z, b.yaw, b, .04)) { if (this.h(x, z) < this.h(b.x, b.z) && why !== 'hit') { b.x = x; b.z = z; b.yaw = yaw; } else b.v *= .5; return why; } // aground already: only towards deeper water
    if (!this.afloat(b.x, b.z, yaw, b)) { b.yaw = yaw; b.v *= -.2; } else if (!this.afloat(x, z, b.yaw, b)) { b.x = x; b.z = z; b.w *= -.2; } else { b.v *= -.2; b.w *= -.2; } return why;
  }
  boatRay(ox, oy, oz, dx, dy, dz, max) { // the boat a look meets
    let d = max, boat = null; for (const b of this.boats.values()) if (Math.hypot(b.x - ox, b.z - oz) < max + 3) for (const k of [-1.35, 0, 1.35]) { const t = rayBody(ox, oy, oz, dx, dy, dz, b.x + Math.sin(b.yaw) * k, -.15, b.z + Math.cos(b.yaw) * k, .68, .72); if (t < d) { d = t; boat = b; } } return boat && { d, b: boat };
  }
  ashore(b) { // where somebody who leaves the boat can stand, or null: only deep water around
    let best = null, bs = 1e9; for (const R of [1.2, 1.8, 2.5, 3.2]) for (let i = 0; i < 20; i++) {
      const a = i * .314, x = b.x + Math.sin(a) * R, z = b.z + Math.cos(a) * R, g = this.ground(x, z, 1.1); if (g < -.95 || g > 1.7 || this.aside(b, x, z) < .3) continue; const q = { x, y: g, z, vx: 0, vy: 0, vz: 0, ground: true };
      if (this.move(q, 1e-4) || !this.clear(b.x, 1.2, b.z, x, g + 1.2, z)) continue; const v = (g > -.12 ? 0 : 1) + R * .25 + Math.max(0, -g); if (v < bs) { bs = v; best = [x, g, z]; }
    } return best;
  }

  // First thing a ray meets: { d, x, y, z, type: 'land' | 'solid' | 'node' | 'struct', ref, ny }
  ray(ox, oy, oz, dx, dy, dz, max, opt = {}) {
    let best = max, type = null, ref = null, ny = 0;
    if (!opt.noLand) {
      let p = 0; const st = opt.coarse ? 2 : .7;
      for (let t = Math.min(st, max); ; t = Math.min(t + st, max)) {
        if (oy + dy * t < this.h(ox + dx * t, oz + dz * t)) {
          let a = p, b = t;
          for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (oy + dy * m < this.h(ox + dx * m, oz + dz * m)) b = m; else a = m; }
          best = b; type = 'land'; ny = 1; break;
        }
        p = t; if (t >= max) break;
      }
    }
    for (const s of this.caves) { // the nearer the stone, the smaller the steps
      const k = clamp((s.x - ox) * dx + (s.z - oz) * dz, 0, best * (dx * dx + dz * dz)) / (dx * dx + dz * dz || 1); if (Math.hypot(ox + dx * k - s.x, oz + dz * k - s.z) > s.R + 1) continue;
      let t = 0; const out = Math.hypot(ox - s.x, oz - s.z) - s.R - 1, flat = Math.hypot(dx, dz); if (out > 0) t = out / (flat || 1);
      for (let i = 0; i < 400 && t < best; i++) { const d = this.stone(s, ox + dx * t, oy + dy * t, oz + dz * t); if (d < .012) { best = Math.max(0, t); type = 'solid'; ref = s.ref ??= { site: s, cave: true }; ny = this.face(s, ox + dx * t, oy + dy * t, oz + dz * t, FACE).y > .8 ? 1 : 0; break; } t += Math.max(.03, d * (opt.coarse ? .7 : .5)); }
    }
    const seenN = new Set(), seenS = new Set(), a = dx * dx + dz * dz;
    const rod = (cx, cz, r, y0, y1) => { // upright cylinder
      const fx = ox - cx, fz = oz - cz, c = fx * fx + fz * fz - r * r; let t0 = 0, t1 = Infinity, up = 0;
      if (a < 1e-8) { if (c > 0) return; } else { const b = fx * dx + fz * dz, D = b * b - a * c; if (D < 0) return; const q = Math.sqrt(D); t0 = (-b - q) / a; t1 = (-b + q) / a; if (t1 < 0) return; }
      if (Math.abs(dy) < 1e-9) { if (oy < y0 || oy > y1) return; } else { const p = ((dy > 0 ? y0 : y1) - oy) / dy, q = ((dy > 0 ? y1 : y0) - oy) / dy; if (p > t0) { t0 = p; up = -Math.sign(dy); } if (q < t1) t1 = q; }
      return t0 <= t1 && t1 >= 0 ? [Math.max(0, t0), up] : undefined;
    };
    const slab = c => {
      let t0 = 0, t1 = best, ax = -1;
      for (let i = 0; i < 3; i++) {
        const o = i === 0 ? ox : i === 1 ? oy : oz, v = i === 0 ? dx : i === 1 ? dy : dz;
        if (Math.abs(v) < 1e-9) { if (o < c[i] || o > c[i + 3]) return; continue; }
        let a = (c[i] - o) / v, b = (c[i + 3] - o) / v; if (a > b) [a, b] = [b, a];
        if (a > t0) { t0 = a; ax = i; } if (b < t1) t1 = b;
        if (t0 > t1) return;
      }
      return [t0, ax === 1 ? -Math.sign(dy) : 0];
    };
    for (let t = 0; ; t += 4) {
      const q = Math.min(t, best), x = ox + dx * q, z = oz + dz * q;
      for (const n of this.nodesNear(x, z, 4)) {
        const soft = NODES[n.t].pick; if (seenN.has(n) || (soft && !opt.leaf)) continue; seenN.add(n);
        const q = rod(n.x, n.z, soft ? .5 : n.r, n.y - (n.up ? 0 : .3), n.y + n.h);
        if (q && q[0] < best) { best = q[0]; type = 'node'; ref = n; ny = 0; }
      }
      for (const o of this.solidsAt(x, z)) {
        if (seenS.has(o)) continue; seenS.add(o); const q = o.b ? slab(o.b) : rod(o.x, o.z, o.r, o.y0, o.y1);
        if (q && q[0] < best) { best = q[0]; type = 'solid'; ref = o; ny = q[1]; }
      }
      if (this.structs.size) for (const s of this.near(x, z, 2)) {
        if (seenS.has(s)) continue; seenS.add(s);
        let boxes = s.box;
        if (s.open && opt.use) boxes = s.k === 'gate' ? s.whole : [openDoorBox(s)];
        for (const c of boxes) { const q = slab(c); if (q && q[0] < best) { best = q[0]; type = 'struct'; ref = s; ny = q[1]; } }
        if (s.k === 'stairs') for (let q2 = 0; q2 < best; q2 += .2) {
          const y = oy + dy * q2, sy = this.stairY(s, ox + dx * q2, oz + dz * q2);
          if (sy > -1e9 && y < sy && y > sy - .5) { best = q2; type = 'struct'; ref = s; ny = 1; break; }
        }
      }
      if (t >= best) break;
    }
    return type && { d: best, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best, type, ref, ny };
  }
  clear(ax, ay, az, bx, by, bz) { // can a see b?
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || .001, h = this.ray(ax, ay, az, dx / d, dy / d, dz / d, d, { coarse: true });
    return !h || h.d > d - .4;
  }

  // ------------------------------------------------------------ building
  floorAt(gx, gz, L) { return this.keys.get(`f${gx},${gz},${L}`); }
  edgeCells(g) { return g[3] === 0 ? [[g[0], g[1]], [g[0], g[1] - 1]] : [[g[0], g[1]], [g[0] - 1, g[1]]]; }
  cellEdges(gx, gz, L) { return [`e0,${gx},${gz},${L}`, `e0,${gx},${gz + 1},${L}`, `e1,${gx},${gz},${L}`, `e1,${gx + 1},${gz},${L}`]; }

  // Where would this piece go if the player clicked now? (px,py,pz = feet)
  aim(kind, px, py, pz, yaw, pitch) {
    const cp = Math.cos(pitch), dx = -Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = -Math.cos(yaw) * cp, ey = py + EYE;
    const hit = this.ray(px, ey, pz, dx, dy, dz, REACH_BUILD - 1);
    const t = hit ? hit.d : 4, hx = px + dx * t, hy = ey + dy * t, hz = pz + dz * t, cell = v => Math.floor(v / CELL);
    if (kind === 'ladder') { // flat on the wall or the side of the foundation you look at
      const s = hit?.type === 'struct' && hit.ny === 0 && hit.ref; if (!s || !['wall', 'window', 'foundation'].includes(s.k)) return null;
      const f = s.k === 'foundation', u = hx - s.x, v = hz - s.z, alongX = f ? Math.abs(v) > Math.abs(u) : s.g[3] === 0, side = (alongX ? f ? v : pz - s.z : f ? u : px - s.x) < 0 ? -1 : 1, off = side * (.17 + (f ? CELL / 2 : 0));
      return { k: kind, x: s.x + (alongX ? 0 : off), y: s.y - (f ? STOREY : 0), z: s.z + (alongX ? off : 0), r: alongX ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2 };
    }
    if (kind === 'torch') { // at the place on the wall you look at
      const s = hit?.type === 'struct' && hit.ny === 0 && hit.ref; if (!s || !['wall', 'window', 'doorway'].includes(s.k)) return null;
      const alongX = s.g[3] === 0, side = (alongX ? pz - s.z : px - s.x) < 0 ? -1 : 1, in3 = v => clamp(v, -CELL / 2 + .12, CELL / 2 - .12);
      return { k: kind, x: s.x + (alongX ? in3(hx - s.x) : side * .1), y: clamp(hy - .25, s.y + .5, s.y + 2.15), z: s.z + (alongX ? side * .1 : in3(hz - s.z)), r: alongX ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2 };
    }
    if (kind === 'net') { // on the surface of the water
      const q = dy < -.05 ? -ey / dy : 99; if (q > REACH_BUILD - 1 || q < 0 || q > t + 1.5) return null;
      return { k: kind, x: px + dx * q, y: 0, z: pz + dz * q, r: yaw };
    }
    if (kind === 'boat') { // on the water in front of you, its bow away from you
      const q = dy < -.02 ? -ey / dy * cp : 99; if (q > 16 || q < 0 || hit && hit.type !== 'land' && hit.d * cp < Math.min(q, 2)) return null; const k = clamp(q, 2.8, 5.6);
      return { k: kind, x: px + dx / cp * k, y: 0, z: pz + dz / cp * k, r: yaw };
    }
    if (isFence(kind)) { const on = hit?.type === 'struct' && isFence(hit.ref.k) ? hit.ref : null; return hit && (on || hit.ny > 0) ? this.layFence(kind, hx, hy, hz, yaw, on) : null; }
    if (STRUCTS[kind].place) {
      if (!hit || hit.ny <= 0) return null;
      return { k: kind, x: hx, y: hy, z: hz, r: yaw };
    }
    if (kind === 'foundation') {
      const gx = cell(hx), gz = cell(hz); let y = -Infinity;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = this.floorAt(gx + a, gz + b, 0); if (f) { y = f.y; break; } }
      if (y === -Infinity) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) y = Math.max(y, this.h((gx + a) * CELL, (gz + b) * CELL)); y += .12; }
      return { k: kind, g: [gx, gz, 0, 0], y };
    }
    const fl = (x, z) => { // the floor the player's eye level belongs to, in the cell under x,z
      const gx = cell(x), gz = cell(z); let best = null;
      for (let L = 0; L < 8; L++) { const f = this.floorAt(gx, gz, L); if (f && (f.y <= py + .7 || !best)) best = f; }
      return best;
    };
    if (kind === 'door') {
      let best = null, bd = .9;
      for (const s of this.near(px, pz, 2)) if (s.k === 'doorway' && !this.keys.has(World.key('door', s.g))) {
        const vx = s.x - px, vy = s.y + 1.2 - ey, vz = s.z - pz, a = vx * dx + vy * dy + vz * dz, d = Math.hypot(vx - dx * a, vy - dy * a, vz - dz * a);
        if (a > 0 && a < 5 && d < bd + .3) { bd = d; best = s; }
      }
      return best && { k: kind, g: [...best.g], y: best.y };
    }
    if (kind === 'stairs') {
      const f = fl(hx, hz) || fl(px, pz); if (!f) return null;
      const d = ((Math.round(-yaw / (Math.PI / 2)) % 4) + 4) % 4; // 0: up towards -z, 1: +x, 2: +z, 3: -x
      return { k: kind, g: [f.g[0], f.g[1], f.g[2], d], y: f.y };
    }
    if (kind === 'floor') {
      // ceiling one storey above the floor you look from; follows walls and neighbours sideways
      for (let q = .3; q <= 5; q += .3) {
        const gx = cell(px + dx * q * 1.2), gz = cell(pz + dz * q * 1.2);
        for (let L = 1; L < 7; L++) {
          if (this.floorAt(gx, gz, L)) continue;
          const y = this.floorBase(gx, gz, L);
          if (y === null || y < py + 1 && y > py - 1 && q < 1.2) continue;
          if (Math.abs(y - (ey + dy * q * 1.2)) < 1.4 || (y > py + 1.5 && y < py + 4 && dy > .3)) return { k: kind, g: [gx, gz, L, 0], y };
        }
      }
      return null;
    }
    // walls: the first floor edge the look crosses, or the edge nearest to the point looked at
    const here = fl(hx, hz);
    const nearest = (f, x, z) => {
      const [gx, gz, L] = f.g, u = x - gx * CELL, v = z - gz * CELL, e = [v, CELL - v, u, CELL - u], m = e.indexOf(Math.min(...e));
      let g = [[gx, gz, L, 0], [gx, gz + 1, L, 0], [gx, gz, L, 1], [gx + 1, gz, L, 1]][m], y = f.y;
      for (let w = this.keys.get(`e${g[3]},${g[0]},${g[1]},${g[2]}`); w && g[2] < 6 && hy > w.y + STOREY * .5; w = this.keys.get(`e${g[3]},${g[0]},${g[1]},${g[2]}`)) { g = [g[0], g[1], g[2] + 1, g[3]]; y = w.y + STOREY; } // aimed at the top of a wall: the next one goes on it
      return { k: kind, g, y };
    };
    if (here && hit && hit.ny > 0) return nearest(here, hx, hz);
    let last = fl(px, pz), lx = px, lz = pz;
    for (let q = .1; q <= 5; q += .1) {
      const x = px + dx * q, z = pz + dz * q, f = fl(x, z);
      if (f && !last) return nearest(f, x, z);
      if (!f && last) return nearest(last, lx, lz);
      last = f; lx = x; lz = z;
    }
    return here ? nearest(here, hx, hz) : null;
  }
  // height a ceiling would have at this cell and level, or null when nothing holds it
  floorBase(gx, gz, L) {
    for (const k of this.cellEdges(gx, gz, L - 1)) { const w = this.keys.get(k); if (w) return w.y + STOREY; }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const f = this.floorAt(gx + a, gz + b, L); if (f && this.held(f)) return f.y; }
    return null;
  }
  held(f) { return f.k === 'foundation' || this.cellEdges(f.g[0], f.g[1], f.g[2] - 1).some(k => this.keys.has(k)); }
  supported(s) {
    if (s.k === 'foundation' || s.k === 'net') return true;
    if (s.k === 'ladder') { // something to hang on right behind it
      const x = s.x - Math.sin(s.r) * .25, z = s.z - Math.cos(s.r) * .25, y = s.y + 1.4;
      return this.near(x, z).some(q => q.g && q.k !== 'door' && q.box.some(b => x > b[0] - .02 && x < b[3] + .02 && z > b[2] - .02 && z < b[5] + .02 && ((y > b[1] && y < b[4]) || (y - .9 > b[1] && y - .9 < b[4]))));
    }
    if (s.k === 'torch') { const x = s.x - Math.sin(s.r) * .1, z = s.z - Math.cos(s.r) * .1, y = s.y + .12; return this.near(x, z).some(q => q.g && ['wall', 'window', 'doorway'].includes(q.k) && q.box.some(b => x > b[0] - .02 && x < b[3] + .02 && z > b[2] - .02 && z < b[5] + .02 && y > b[1] && y < b[4])); }
    if (!s.g) { // loose things stand on the ground or on a floor
      if (s.y - this.h(s.x, s.z) < .35) return true;
      const gx = Math.floor(s.x / CELL), gz = Math.floor(s.z / CELL);
      for (let L = 0; L < 8; L++) { const f = this.floorAt(gx, gz, L); if (f && Math.abs(f.y - s.y) < .3) return true; }
      return false;
    }
    const [gx, gz, L] = s.g;
    if (s.k === 'floor') return this.floorBase(gx, gz, L) !== null;
    if (s.k === 'stairs') return !!this.floorAt(gx, gz, L);
    if (s.k === 'door') return this.keys.get(World.key('doorway', s.g))?.k === 'doorway';
    return this.edgeCells(s.g).some(([a, b]) => this.floorAt(a, b, L)) || !!this.edgeBelow(s.g); // a floor beside it, or a wall right under it
  }
  edgeBelow(g) { return g[2] > 0 ? this.keys.get(`e${g[3]},${g[0]},${g[1]},${g[2] - 1}`) : null; } // the wall, window or doorway a wall stands on
  sheltered(s) { // a loose thing with a floor under it and a ceiling above
    const gx = Math.floor(s.x / CELL), gz = Math.floor(s.z / CELL);
    for (let L = 0; L < 7; L++) { const f = this.floorAt(gx, gz, L); if (f && Math.abs(f.y - s.y) < .3) return !!this.floorAt(gx, gz, L + 1); } if (s.k === 'collector' && this.inCave(s.x, s.y, s.z)) return true;
    return false;
  }
  indoors(s, x, z) { // is x,z on the inner side of this outer door?
    const here = this.edgeCells(s.g).map(([a, b]) => [!!this.floorAt(a, b, s.g[2]), a === Math.floor(x / CELL) && b === Math.floor(z / CELL)]);
    return here[0][0] !== here[1][0] && here.some(([floor, me]) => floor && me);
  }
  // ------------------------------------------------------------ toolboxes
  boxAt(x, z) { // the nearest toolbox that covers x,z
    let d = TOOLBOX.r, best = null; for (const b of this.boxes) { const q = Math.hypot(b.x - x, b.z - z); if (q <= d) { d = q; best = b; } } return best;
  }
  may(x, z, pid) { // true: has opened every toolbox here, false: not, null: no toolbox
    let r = null; for (const b of this.boxes) if (Math.hypot(b.x - x, b.z - z) <= TOOLBOX.r) { if (!b.auth?.includes(pid)) return false; r = true; } return r;
  }
  upkeep(box) { // what this toolbox takes for one day on the island
    const o = {}; for (const s of this.near(box.x, box.z, Math.ceil(TOOLBOX.r / CELL) + 1)) if (s.g && this.boxAt(s.x, s.z) === box) { const m = s.m ?? 0, k = TIER_ITEM[m]; o[k] = (o[k] ?? 0) + STRUCTS[s.k].cost[m] * TOOLBOX.share; }
    return o;
  }
  // Returns an error text, or null when the piece may stand there. friend(ownerId) -> boolean.
  // pid: who builds; null for bots, who do not care about toolboxes
  check(c, kin, pid = null) {
    if (!c) return 'Nothing to attach to';
    if (c.k === 'boat') return { shallow: 'The water is too shallow here', deep: 'The currents are too strong here', hit: 'Something is in the way' }[this.afloat(c.x, c.z, c.r)] ?? null;
    for (const b of this.boats.values()) if (c.y < 1.4 && Math.hypot(b.x - (c.g ? (c.g[0] + .5) * CELL : c.x), b.z - (c.g ? (c.g[1] + .5) * CELL : c.z)) < (c.g ? 3.6 : 2.8)) return 'A boat is in the way';
    const may = pid === null ? null : this.may(c.g ? (c.g[0] + .5) * CELL : c.x, c.g ? (c.g[1] + .5) * CELL : c.z, pid), friend = id => may || kin(id);
    if (may === false) return 'Only those who opened the toolbox can build here';
    if (c.k !== 'torch' && c.k !== 'ladder' && (!c.g || !c.g[2])) { const x = c.g ? (c.g[0] + .5) * CELL : c.x, z = c.g ? (c.g[1] + .5) * CELL : c.z; if (this.road(x, z) < (c.g ? 5.6 : 4.4) && c.y < this.h(x, z) + 1.5) return 'Not on the road'; }
    if (c.k === 'ladder') { // fits any wall, also a strange one, unless a toolbox watches over it
      if (!this.supported(c)) return 'Hang it on a wall';
      return this.near(c.x, c.z).some(s => s.k === 'ladder' && Math.hypot(s.x - c.x, s.z - c.z) < .4 && Math.abs(s.y - c.y) < 1) ? 'Something is already here' : null;
    }
    if (c.k === 'torch') { if (!this.supported(c)) return 'Hang it on a wall'; return this.near(c.x, c.z).some(s => s.k === 'torch' && Math.hypot(s.x - c.x, s.z - c.z) < .3 && Math.abs(s.y - c.y) < .6) ? 'Something is already here' : null; }
    if (c.k === 'net') {
      const y = this.h(c.x, c.z), shore = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].some(i => [3, 6].some(q => this.h(c.x + Math.cos(i * .524) * q, c.z + Math.sin(i * .524) * q) > .1));
      if (y > -.15 || y < -1.9 || !shore) return 'Fix it at the edge of the water';
      for (const s of this.near(c.x, c.z, 2)) if (s.k === 'net' && Math.hypot(s.x - c.x, s.z - c.z) < 5) return 'Too close to another net';
      return this.nodesNear(c.x, c.z, 1).some(n => n.r) || this.blocked(c.x, c.z, .8) || this.near(c.x, c.z).some(s => s.g && Math.hypot(s.x - c.x, s.z - c.z) < 2.2) ? 'Something is in the way' : null;
    }
    if (c.k === 'toolbox') {
      if (may) return 'There is already a toolbox here';
      for (const s of this.near(c.x, c.z, 5)) if (s.g && !kin(s.o) && Math.hypot(s.x - c.x, s.z - c.z) < 14) return 'Too close to another base';
    }
    if (c.g) {
      const [gx, gz, L] = c.g, x = (gx + .5) * CELL, z = (gz + .5) * CELL;
      if (this.keys.has(World.key(c.k, c.g))) return 'Something is already here';
      for (const s of this.near(x, z, 3)) if (s.g && !friend(s.o)) return 'Too close to another base';
      if (c.k === 'foundation') {
        let lo = 1e9, hi = -1e9;
        for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]]) { const h = this.h((gx + a) * CELL, (gz + b) * CELL); lo = Math.min(lo, h); hi = Math.max(hi, h); }
        if (hi > c.y + .45) return 'The ground is too high here';
        if (c.y - lo > 3) return 'The ground is too low here';
        if (lo < -1.2) return 'The water is too deep here';
        if (this.nodesNear(x, z, 2.7).some(n => n.r && (NODES[n.t].tree || Math.hypot(n.x - x, n.z - z) < 1.6 + n.r))) return 'Clear the trees and rocks first'; // a tree needs room for its branches
        if (this.blocked(x, z, 1.7)) return 'A rock is in the way';
        for (const s of this.near(x, z, 1)) if (!s.g && Math.abs(s.x - x) < 2 && Math.abs(s.z - z) < 2) return 'Something is in the way';
      } else if (!this.supported({ ...c })) return 'Needs a foundation or a wall under it';
      if (c.k === 'floor' && this.keys.has(`s${gx},${gz},${L - 1}`)) return 'Leave the stairs open';
      return null;
    }
    const d = STRUCTS[c.k];
    if (c.y < .1) return 'Too close to the water';
    if (isFence(c.k)) {
      const pts = [-1, -.5, 0, .5, 1].map(u => [c.x + Math.cos(c.r) * FENCE * u * .9, c.z - Math.sin(c.r) * FENCE * u * .9]); if (Math.abs(this.tilt(c)) > .75) return 'It is too steep here';
      for (const s of this.near(c.x, c.z, 2)) {
        if (Math.abs(s.y - c.y) > 2.5 && !s.g) continue;
        if (isFence(s.k)) { if (Math.hypot(s.x - c.x, s.z - c.z) < .5 || pts.filter(([x, z]) => this.along(s, x, z) < .22).length > 2) return 'Something is already here'; }
        else if (!s.g) { if (this.along(c, s.x, s.z) < STRUCTS[s.k].r * .8 + .05) return 'Something is in the way'; }
        else if (!friend(s.o) && Math.hypot(s.x - c.x, s.z - c.z) < 4) return 'Too close to another base';
        else if (s.k !== 'foundation' && s.k !== 'floor') for (const b of s.box) if (b[4] > c.y + .2 && b[1] < c.y + 1 && pts.some(([x, z]) => x > b[0] && x < b[3] && z > b[2] && z < b[5])) return 'A wall is in the way';
      }
      if (this.nodesNear(c.x, c.z, 1.6).some(n => n.r && this.along(c, n.x, n.z) < n.r * .9 + .05) || pts.some(([x, z]) => this.blocked(x, z, .02))) return 'Something is in the way';
      return this.supported(c) ? null : 'Place it on the ground or a floor';
    }
    for (const s of this.near(c.x, c.z, 2)) {
      if (isFence(s.k)) { if (Math.abs(s.y - c.y) < 1.5 && this.along(s, c.x, c.z) < d.r * .85 + .08) return 'A fence is in the way'; continue; }
      if (!s.g && Math.abs(s.y - c.y) < 1.5 && Math.hypot(s.x - c.x, s.z - c.z) < d.r + STRUCTS[s.k].r) return 'Something is in the way';
      if (s.g && s.k !== 'foundation' && s.k !== 'floor') for (const b of s.box) if (b[4] > c.y + .1 && b[1] < c.y + d.h && c.x > b[0] - d.r * .8 && c.x < b[3] + d.r * .8 && c.z > b[2] - d.r * .8 && c.z < b[5] + d.r * .8) return 'Too close to a wall';
      if (s.g && !friend(s.o) && Math.hypot(s.x - c.x, s.z - c.z) < 4) return 'Too close to another base';
    }
    if (this.nodesNear(c.x, c.z, d.r).some(n => n.r) || this.blocked(c.x, c.z, d.r * .8)) return 'Something is in the way';
    if (!this.supported(c)) return 'Place it on the ground or a floor';
    return null;
  }
  // Everything that would fall after a piece disappears at x,z
  collapse(x, z) {
    const out = []; let again = true;
    while (again) {
      again = false;
      for (const s of this.near(x, z, 8)) if (!this.supported(s)) { this.remove(s.s); out.push(s); again = true; }
    }
    return out;
  }
}

export function openDoorBox(s) { // an open door stands at a right angle to the wall
  const { x, y, z } = s;
  return s.g[3] === 0 ? [x - .72, y, z, x - .58, y + 2.3, z + 1.3] : [x, y, z - .72, x + 1.3, y + 2.3, z - .58];
}

// distance along a ray to an upright capsule-ish body, or Infinity
export function rayBody(ox, oy, oz, dx, dy, dz, x, y, z, r, h) {
  const a = dx * dx + dz * dz, fx = ox - x, fz = oz - z;
  if (a < 1e-6) return fx * fx + fz * fz < r * r ? 0 : Infinity;
  const b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, D = b * b - a * c;
  if (D < 0) return Infinity;
  const q = Math.sqrt(D), t0 = Math.max(0, (-b - q) / a), t1 = (-b + q) / a;
  if (t1 < 0) return Infinity;
  const y0 = oy + dy * t0, y1 = oy + dy * t1, lo = y - .05, hi = y + h;
  if (y0 >= lo && y0 <= hi) return t0;
  if (Math.abs(dy) < 1e-6) return Infinity;
  const t = ((y0 < lo ? lo : hi) - oy) / dy;
  return t >= t0 && t <= t1 ? t : Infinity;
}
