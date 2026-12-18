// Shapes the two islands from a seed: coast, hills, mountains, rivers with lakes, a dock, caves, ruins, shipwrecks, broken cars,
// and where every tree, rock and barrel stands. Host and clients get exactly the same result.
import { WORLD, GRID, NODES } from './defs.js';
import { CAVES, DENS, floorAir, rock } from './cave.js';

const HALF = WORLD / 2, CS = WORLD / GRID, N = GRID + 1;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function makeNoise(seed) {
  const h = (x, z) => { let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const n2 = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z); let u = x - ix, v = z - iz; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, z, o = 4) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * n2(x, z); t += a; x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= .5; } return s / t; };
}

// ---------------------------------------------------------------- outline, water and mountains
// Thick strokes [x, z, radius, x, z, radius] melt together into land; BAYS bite into it. North is -z.
const MAIN = [
  [-235, -265, 105, -120, -185, 128], [-225, -170, 100, -300, 25, 72], [-110, -120, 110, -25, 35, 100], // the mountains, the west and the middle
  [-205, 55, 74, -262, 235, 62], [-262, 235, 62, -215, 365, 50], [-215, 365, 50, -95, 428, 30], // a long hook around the south bay
  [15, 40, 84, 150, 112, 66], [150, 112, 66, 262, 148, 40], [140, 130, 52, 112, 288, 34], // the east, with a headland and a spur
  [-40, -205, 92, 125, -285, 66], [125, -285, 66, 290, -335, 50], [290, -335, 50, 398, -262, 24], // the north-east arm
];
const ISLE = [[448, 98, 44, 470, 190, 66], [470, 190, 66, 432, 282, 40]]; // the small island across the strait
const BAYS = [[-470, -95, 74, -275, -62, 26], [-30, -440, 76, -8, -280, 30], [330, 10, 84, 140, -70, 36], [10, 430, 76, 14, 205, 30], [-130, 320, 48, -70, 250, 34]];
const LAKES = [[-62, 30, 44, 4.8], [62, -258, 24, 3.2], [-238, 262, 25, 3.2], [466, 222, 15, 2.2], [-585, 95, 20, 2.4]]; // x, z, radius, depth. The last one: the oasis
// The desert west of the old island, joined to it by a neck of land, with flat-topped mountains in it
const OLD = 1200; // how wide the world was before the desert: everything that stood on the old island still stands where it stood
const DESERT = [[-545, -300, 135, -580, 50, 150], [-580, 50, 150, -515, 350, 125], [-490, -40, 60, -400, -25, 36]];
const WAYS = [[-690, 30, 300, 146], [-575, -410, -560, 440], [-30, -40, 250, -330], [-60, -40, -190, 362]]; // roads, from one end to the other; later ones join the older ones where they can
const MESAS = [[-640, -120, 48, 22], [-500, 230, 34, 16], [-618, 330, 26, 12], [-470, -335, 30, 14]]; // x, z, radius, height
const RIVERS = [
  [[-165, -165], [-120, -70], [-62, 30]],
  [[-62, 30], [10, 70], [34, 130], [20, 215], [24, 330]],
  [[-62, 30], [-150, 42], [-230, 80], [-310, 62], [-430, 88]],
  [[62, -258], [96, -190], [112, -120], [210, -40]],
];
const PEAKS = [[-190, -240, 190, 46], [196, -306, 92, 25], [-272, 150, 74, 17], [152, 128, 84, 13], [486, 160, 60, 17]]; // x, z, radius, height
export const DOCK = { z: 146, top: 1.55, w: 1.6, from: 250, to: 440 }; // runs from west to east; its ends are where the beaches begin
// ---------------------------------------------------------------- places. Local metres; models.js draws the same lists
// walls: x0, z0, x1, z1, height. cols: x, z, height. fallen: x, z, length (along x)
export const RUINS = [
  { floor: [-6, -5, 6, 5, .4], walls: [[-3.2, -5, 3.2, -4.2, 2.7], [-6, -5, -5.2, -2.4, 1.5]], cols: [[-5, 4, 5.4], [5, 4, 5.4], [5, 0, 2.3], [-5, 0, 5.4], [5, -4, 3.6]], fallen: [[0, 7.6, 4.4], [-8.6, 2, 2.6]], loot: [[0, -3], [3.6, 2.2]], R: 11 },
  { floor: [-4.6, -4.6, 4.6, 4.6, .25], walls: [[-4.6, -4.6, 4.6, -3.8, 4], [-4.6, -3.8, -3.8, 4.6, 2.5], [3.8, -3.8, 4.6, .6, 4.8], [-3.8, 3.8, -1.2, 4.6, 1.4], [1.4, 3.8, 4.6, 4.6, 3.2]], cols: [[7, 6, 1.3], [-7, -6, 4.8]], fallen: [[0, 8, 3.4]], loot: [[-2.6, -2.6], [2.6, 2.4]], R: 10 },
  { floor: [-2.6, -2.6, 2.6, 2.6, .5], walls: [[-1.1, -.6, 1.1, .6, 1.35]], cols: [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * .785) * 7, Math.sin(i * .785) * 7, [5, 5, 1.6, 4.1, 5, 2.4, 5, 1.1][i]]), fallen: [[3.4, 4.2, 3]], loot: [[0, 1.6], [-5, 2]], R: 10 },
];
// An old gas station: local metres, the road runs along x in front of it (at z = -14.6), the forecourt faces it.
// box: x0, z0, x1, z1, y0, y1 for what nobody walks through; post: x, z, radius, height; loot: kind, x, z, height
export const STATION = {
  lot: [-14, -11, 14, 12],
  box: [[-8, 10.25, 9.5, 10.5, 0, 3.4], [-8, 4, -7.75, 10.5, 0, 3.4], [9.25, 4, 9.5, 10.5, 0, 3.4], [3, 4, 3.25, 6, 0, 3.4], [3, 7.2, 3.25, 10.5, 0, 3.4], // the walls
    [-8, 4, -6.6, 4.25, 0, 3.4], [-6.6, 4, -2.2, 4.25, 0, 1], [-1, 4, .4, 4.25, 0, 3.4], [.4, 4, 2.8, 4.25, 0, 1], [2.8, 4, 3.25, 4.25, 0, 3.4], [-8, 4, 3.25, 4.25, 2.3, 3.4], [3.25, 4, 9.25, 4.25, 2.1, 3.4], // the front: windows, a door, the garage door half down
    [-8, 4, -4, 10.5, 3.4, 3.6], [-4, 4, 0, 6, 3.4, 3.6], [0, 4, 9.5, 10.5, 3.4, 3.6], [-3.6, 6.8, -.4, 9.8, 0, .55], // the roof with its hole, and what fell through it
    [-7.6, 6.6, -5.4, 7.3, 0, 1.05], [-6.4, 9.6, -1, 10.2, 0, 1.9], [4, 9.4, 8.8, 10.2, 0, 1.3], // the counter, shelves, a workbench
    [-7.5, -6.5, 7.5, 2.5, 4.4, 4.8], [-4.4, -2.6, -1.6, -1.4, 0, .22], [1.6, -2.6, 4.4, -1.4, 0, .22], [-3.4, -2.3, -2.6, -1.7, 0, 1.7], [2.6, -2.3, 3.4, -1.7, 0, 1.7]], // the canopy, the pumps
  post: [[-5.5, -5, .2, 4.4], [5.5, -5, .2, 4.4], [-5.5, 1, .2, 4.4], [5.5, 1, .2, 4.4], [11.5, -8.6, .2, 7.6]],
  machine: [9.92, 7.4, 1, 0], // the recycler outside, its back to the garage's side wall: x, z, and which way it faces
  loot: [['crate', -6.6, 8.6, 0], ['crate', 6.2, 7.2, 0], ['barrel', 8.4, -5.6, 0], ['barrel', 9.2, -4.6, 0], ['barrel', -11.2, 6.5, 0]],
};
// the roof slab that fell into the shop lies from (z 6.2, 3.3 m up) to (z 9.7, 0.5 m up), 3.6 m wide: solid as a row of low steps, so it can be walked up but not through
for (let i = 0, N = 10; i < N; i++) { const z0 = 6.2 + 3.5 * i / N, z1 = 6.2 + 3.5 * (i + 1) / N, y = 3.3 - 2.8 * (i + .5) / N + .12; STATION.box.push([-3.8, z0, -.2, z1, Math.max(0, y - .5), y]); }
export const CAR_BED = .66;        // height of the boot or the truck bed a crate stands on

export const spin = (s, lx, lz) => { const c = Math.cos(s.rot), n = Math.sin(s.rot); return [s.x + lx * c + lz * n, s.z - lx * n + lz * c]; };

const made = new Map();
export function island(seed) { if (!made.has(seed)) made.set(seed, shape(seed)); return made.get(seed); }

function shape(seed) {
  const fbm = makeNoise(seed), H = new Float32Array(N * N), C = new Float32Array(N * N), r = rng(seed + 7);

  // metres from the nearest beach: above 0 on land, below 0 at sea
  const stroke = (x, z, [x0, z0, r0, x1, z1, r1]) => { const dx = x1 - x0, dz = z1 - z0, u = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1); return r0 + (r1 - r0) * u - Math.hypot(x - x0 - dx * u, z - z0 - dz * u); };
  const melt = (a, b, k) => { const u = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + u * u * k / 4; };
  const warp = (x, z) => [x + (fbm(x / 105 + 5, z / 105 + 9, 3) - .5) * 120 + (fbm(x / 27 + 3, z / 27 - 4, 2) - .5) * 20, z + (fbm(x / 105 - 21, z / 105 + 33, 3) - .5) * 120 + (fbm(x / 27 + 44, z / 27 + 8, 2) - .5) * 20];
  const coast = (x, z) => {
    const [a, b] = warp(x, z);
    let m = -1e3, s = -1e3; for (const l of MAIN) m = melt(m, stroke(a, b, l), 46); for (const l of BAYS) m = -melt(-m, stroke(a, b, l), 26);
    const e = (x + a) / 2, f = (z + b) / 2; for (const l of ISLE) s = melt(s, stroke(e, f, l), 30); return Math.max(m + 22, s + 8);
  };
  const G = 3, SH = (G - (GRID - 500) / 2 % G) % G, M = Math.ceil((GRID + SH) / G) + 2, rough3 = f => { const A = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) A[j * M + i] = f((i * G - SH) * CS - HALF, (j * G - SH) * CS - HALF); return (i, j) => { i += SH; j += SH; const a = Math.floor(i / G), b = Math.floor(j / G), u = i / G - a, v = j / G - b, o = b * M + a; return (A[o] * (1 - u) + A[o + 1] * u) * (1 - v) + (A[o + M] * (1 - u) + A[o + M + 1] * u) * v; }; }; // worked out for every third point, smooth in between; the same points as on the smaller world
  const coastAt = rough3(coast);
  // metres to the nearest bank of a river or lake (below 0: in the water), and how deep it gets there
  const bank = (x, z) => {
    const a = x + (fbm(x / 46 + 31, z / 46 - 7, 2) - .5) * 36, b = z + (fbm(x / 46 - 12, z / 46 + 55, 2) - .5) * 36; let t = 1e9, deep = 0;
    for (const [lx, lz, R, d] of LAKES) { const q = Math.hypot(a - lx, b - lz) - R; if (q < t) { t = q; deep = d; } }
    RIVERS.forEach((l, n) => { let along = n * 60; for (let i = 0; i < l.length - 1; i++) {
      const [x0, z0] = l[i], dx = l[i + 1][0] - x0, dz = l[i + 1][1] - z0, L = Math.hypot(dx, dz), u = clamp(((a - x0) * dx + (b - z0) * dz) / L / L, 0, 1), at = along + u * L, q = Math.hypot(a - x0 - dx * u, b - z0 - dz * u) - 6.2 - 1.8 * Math.sin(at / 31);
      if (q < t) { t = q; deep = 2.3 - 1.65 * smooth(.72, .9, Math.sin(at / 44)); } along += L; // here and there a ford to walk through
    } });
    return [t, deep];
  };
  const cliffs = (x, z) => smooth(.5, .6, fbm(x / 120 + 11, z / 120 - 30, 2)) * smooth(45, 90, Math.hypot(Math.max(0, DOCK.from - x, x - DOCK.to), z - DOCK.z)); // where the coast is rock instead of sand
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CS - HALF, z = j * CS - HALF, c = C[j * N + i] = coastAt(i, j), rk = c > -60 ? cliffs(x, z) : 0;
    let y = c < 0 ? -11 * (1 - Math.exp(-c * c / 6050 + c / 150)) - rk * 2.4 * smooth(0, -12, c) : 3 * (1 - Math.exp(-c / 34));
    if (c > 0) {
      if (rk) y += rk * (6 + 8 * fbm(x / 44 + 4, z / 44, 2)) * smooth(1, 13, c + (fbm(x / 11, z / 11 + 5, 2) - .5) * 11) * (1 - .75 * smooth(30, 110, c));
      const inland = smooth(18, 95, c); y += inland * Math.max(0, fbm(x / 95, z / 95) * 17 - 4.5) * .8 * smooth(.3, .55, fbm(x / 160 + 9, z / 160 - 5, 2)) + (fbm(x / 12, z / 12, 2) - .5) * .6 * smooth(0, 20, c);
      for (const [px, pz, R, top] of PEAKS) { // broad shoulders, then rock that is rough but not spiky
        const s = smooth(R, 0, Math.hypot(x - px, z - pz) + (fbm(x / 55 + 8, z / 55 + 3, 3) - .5) * Math.min(70, R * .5)) * smooth(4, 40, c); if (!s) continue; const k = Math.min(1, top / 34);
        const ridge = 1 - Math.abs(fbm(x / 62 + 40, z / 62 - 20, 3) * 2 - 1); y += s * top * (.6 + .55 * fbm(x / 80 + 2, z / 80 + 60, 3)) + s * ridge * ridge * 13 * k + s * (fbm(x / 17 + 9, z / 17, 3) - .5) * 8 * k;
        const crag = k * smooth(.2, .5, s) * smooth(.42, .6, fbm(x / 48 - 31, z / 48 + 14, 2)), st = 5.5, u = y / st + fbm(x / 30, z / 30 + 77, 2) * 1.4, f = u - Math.floor(u); y += crag * st * (smooth(.5, .92, f) - f) * .85; // ledges and rock faces, with gentle ways up between them
      }
      const [t, deep] = bank(x, z);
      if (t < 0) { const q = Math.min(1, -t / (deep * 2.6)); y = Math.min(y, .15 - deep * (1 - (1 - q) ** 2)); }
      else if (t < 36) { const want = .15 + t * .07; if (y > want) y += (want - y) * smooth(36, 0, t); }
    } else y += (-11 - y) * smooth(HALF * .88, HALF * .985, Math.max(Math.abs(x), Math.abs(z))); // the deep begins before the edge of the world
    H[j * N + i] = y;
  }  const h = (x, z) => {
    const fx = clamp((x + HALF) / CS, 0, GRID - .001), fz = clamp((z + HALF) / CS, 0, GRID - .001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * N + i, a = H[o], b = H[o + 1], c = H[o + N], d = H[o + N + 1];
    return u > v ? a + u * (b - a) + v * (d - b) : a + v * (c - a) + u * (d - c);
  };
  const slope = (x, z) => Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2;
  const rough = (x, z, R) => { const y = h(x, z); let m = 0; for (let a = 0; a < 6.2; a += .785) m = Math.max(m, Math.abs(h(x + Math.cos(a) * R, z + Math.sin(a) * R) - y)); return m; };

  const near = (x, z) => C[clamp(Math.round((z + HALF) / CS), 0, GRID) * N + clamp(Math.round((x + HALF) / CS), 0, GRID)]; // metres from the beach
  const level = (gap, y, E) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = gap(i * CS - HALF, j * CS - HALF); if (q < E) H[j * N + i] += (y - H[j * N + i]) * smooth(E, 0, q); } };

  // ------------------------------------------------------------ the dock between the islands
  const sites = [], { z: dz, top } = DOCK, mid = [335, 345, 355, 365, 375].sort((a, b) => h(a, dz) - h(b, dz))[0], end = d => { let x = mid; while (h(x, dz) < 1.3 && Math.abs(x - mid) < 110) x += d; return x + d; }, x0 = end(-1), x1 = end(1);
  for (const x of [x0 - 3, x1 + 3]) level((a, b) => Math.hypot(a - x, b - dz) - 5, top - .12, 12);
  sites.push({ t: 'dock', x: (x0 + x1) / 2, y: top, z: dz, R: 3, L: (x1 - x0) / 2, rot: 0, v: 0, s: 1 });

  // ------------------------------------------------------------ the places
  const away = (x, z, R) => sites.every(s => Math.hypot(Math.max(0, Math.abs(s.x - x) - (s.L ?? 0)), s.z - z) > R + s.R);
  const find = (t, n, R, gap, test, rot = () => r() * 6.283) => {
    for (let k = 0, i = 0; k < n && i < 6000; i++) { const x = (r() - .5) * OLD * .9, z = (r() - .5) * OLD * .9, y = h(x, z); if (!test(x, y, z) || !away(x, z, R) || sites.some(s => s.t === t && Math.hypot(s.x - x, s.z - z) < gap)) continue; sites.push({ t, x, y, z, R, rot: rot(x, z), v: k, s: 1 }); k++; }
  };
  const dry = (x, z, R) => bank(x, z)[0] > R;
  find('cave', 4, 14, 130, (x, y, z) => y > 4 && y < 24 && rough(x, z, 12) < 4 && dry(x, z, 30));
  const turn = () => Math.floor(r() * 4) * Math.PI / 2, flat = (x, y, z) => y > 2.4 && y < 20 && rough(x, z, 10) < 1.9 && dry(x, z, 24);
  find('ruin', 1, 13, 1, (x, y, z) => x > 400 && flat(x, y, z), turn); find('ruin', 4, 13, 120, (x, y, z) => x < 400 && flat(x, y, z), turn); // one of them on the small island
  sites.filter(s => s.t === 'ruin').forEach((s, i) => { s.v = i; });
  for (const s of sites) if (s.t !== 'dock') { // level the ground under them
    const R = s.R + 1, E = R + 11; for (let j = Math.max(0, Math.floor((s.z - E + HALF) / CS)); j <= Math.min(GRID, (s.z + E + HALF) / CS); j++) for (let i = Math.max(0, Math.floor((s.x - E + HALF) / CS)); i <= Math.min(GRID, (s.x + E + HALF) / CS); i++) { const k = smooth(E, R, Math.hypot(i * CS - HALF - s.x, j * CS - HALF - s.z)); if (k) H[j * N + i] += (s.y - H[j * N + i]) * k; }
  }
  const out = (x, z) => Math.atan2(near(x - 9, z) - near(x + 9, z), near(x, z - 9) - near(x, z + 9)); // the way to the open sea
  find('wreck', 6, 8, 90, (x, y, z) => y > .25 && y < 1.5 && near(x, z) < 18 && dry(x, z, 20) && rough(x, z, 5) < 1.1, (x, z) => out(x, z) + (r() - .5) * 1.2);
  find('car', 12, 4.5, 70, (x, y, z) => y > 2.2 && y < 18 && rough(x, z, 2.4) < .42 && dry(x, z, 12));
  const rocky = (x, z) => fbm(x / 70 - 15, z / 70 + 61, 2); // where rocks lie, and where none do
  find('boulder', 62, 4, 14, (x, y, z) => y > 1 && y < 38 && rocky(x, z) > .52 && rough(x, z, 2.5) < 1.7 && dry(x, z, 3));
  const inland = sites.length; find('boulder', 16, 4, 11, (x, y, z) => y > -3 && y < -.7 && near(x, z) < -3 && cliffs(x, z) > .5); // rocks in the surf below the cliffs
  sites.forEach((s, i) => { if (s.t !== 'boulder') return; s.s = i < inland ? 1.2 + r() * r() * 2.4 : 2.4 + r() * 1.7; s.R = s.s * 1.3; s.v = Math.floor(r() * 3);
    let low = h(s.x, s.z) - s.s * .22; for (let a = 0; a < 6.2; a += .52) for (const [q, up] of [[.6, .5], [.9, .32], [1.2, .1]]) low = Math.min(low, h(s.x + Math.cos(a) * q * s.s, s.z + Math.sin(a) * q * s.s) + up * s.s - .1); if (i < inland) return s.y = low; s.y = Math.min(-s.s * .2, h(s.x, s.z) + s.s * .75); for (let a = 0; a < 6.2; a += .52) for (const [q, up] of [[.4, 1], [.75, .8], [1, .46]]) s.y = Math.min(s.y, h(s.x + Math.cos(a) * q * s.s, s.z + Math.sin(a) * q * s.s) + up * s.s); }); // its whole foot is in the ground

  // what nobody can walk through: upright cylinders { x, z, r, y0, y1 } and boxes { b: [x0, y0, z0, x1, y1, z1] }
  const solids = [], extra = [], rod = (s, lx, lz, q, y0, y1) => { const [x, z] = spin(s, lx, lz); solids.push({ x, z, r: q, y0: s.y + y0, y1: s.y + y1, site: s }); };
  const slab = (s, x0, z0, x1, z1, y0, y1) => { const a = spin(s, x0, z0), b = spin(s, x1, z1); solids.push({ b: [Math.min(a[0], b[0]), s.y + y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), s.y + y1, Math.max(a[1], b[1])], site: s }); };
  const thing = (s, t, lx, lz, up = 0, k = 1) => { const [x, z] = spin(s, lx, lz); extra.push({ t, x, z, y: up ? s.y + up : h(x, z), s: k, rot: s.rot + r() * .6 - .3, up }); };
  for (const s of sites) {
    if (s.t === 'dock') { // a deck on piles, wider in the middle
      const w = DOCK.w, q = { x: s.x, z: s.z, y: 0, rot: 0 }; slab(q, -s.L, -w, s.L, w, top - .3, top); slab(q, -4, w, 4, w + 3, top - .3, top);
      for (let x = -s.L + 3; x < s.L - 1; x += 5) for (const z of [-w + .06, w - .06]) if (z < 0 || Math.abs(x) > 4) rod(q, x, z, .13, -12, top + .95); for (const [x, z] of [[-3.9, w + 2.9], [3.9, w + 2.9]]) rod(q, x, z, .15, -12, top + .95);
      thing(q, 'barrel', -2.9, w + 2.1, top); thing(q, 'crate', 2.7, w + 2, top); if (r() < .9) thing(q, 'barrel', -2, w + 2.4, top);
    }
    if (s.t === 'cave') for (let i = 0; i < (s.v % 2 ? 2 : 4); i++) thing(s, 'iron', i, 0); // what stands in a cave comes at the end; these only keep the dice where they were
    if (s.t === 'ruin') { const q = RUINS[s.v % 3]; slab(s, ...q.floor.slice(0, 4), -3, q.floor[4]); for (const [a, b, c, d, y] of q.walls) slab(s, a, b, c, d, -2, y + q.floor[4]); for (const [x, z, y] of q.cols) rod(s, x, z, .55, -2, y); for (const [x, z, l] of q.fallen) slab(s, x - l / 2, z - .45, x + l / 2, z + .45, -1, .85); q.loot.forEach(([x, z], i) => thing(s, i ? 'barrel' : 'crate', x, z, Math.abs(x) < q.floor[2] && Math.abs(z) < q.floor[3] ? q.floor[4] : 0)); }
    if (s.t === 'wreck') { thing(s, 'bow_part', .3, -3.6); thing(s, 'stern_part', -.2, 2.9); extra.at(-1).rot = extra.at(-2).rot = s.rot; thing(s, 'crate', 2.9, .4); thing(s, 'barrel', -2.8, -.6); if (s.v % 2) thing(s, 'barrel', 3.2, 4.6); }
    if (s.t === 'car') { // the crate in the back, and on most cars a drum or two beside it (chosen without the dice, so nothing else on the island moves)
      const load = Math.floor(Math.abs(s.x * 7.31 + s.z * 3.17)) % 4; rod(s, 0, -1.5, .88, -1, .95); rod(s, 0, -.15, .88, -1, 1.5); rod(s, 0, 1.45, .88, -1, CAR_BED); thing(s, 'crate', load ? -.36 : 0, load ? 1.12 : 1.42, CAR_BED); extra.at(-1).rot = s.rot;
      const put = (lx, lz, rot, lie) => { const [x, z] = spin(s, lx, lz); extra.push({ t: 'drum', x, z, y: s.y + CAR_BED, s: 1, rot, up: CAR_BED, lie }); };
      if (load) put(.42, 1.86, s.rot + load, 0); if (load > 1) put(-.36, 1.9, s.rot + Math.PI / 2, 1); if (load === 3) put(.4, 1.2, s.rot + 2, 0);
    }
    if (s.t === 'boulder') rod(s, 0, 0, s.s * .98, -1, s.s * 1.02);
  }
  const hash = new Map(); // by cells of 8 m, with a margin, so one look-up is enough
  const hashIn = o => { const [x0, z0, x1, z1] = o.b ? [o.b[0], o.b[2], o.b[3], o.b[5]] : [o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r], c = v => Math.floor(v / 8); for (let i = c(x0 - 3); i <= c(x1 + 3); i++) for (let j = c(z0 - 3); j <= c(z1 + 3); j++) { const k = (i + 512) * 1024 + j + 512; (hash.get(k) ?? hash.set(k, []).get(k)).push(o); } };
  for (const o of solids) hashIn(o);

  // ------------------------------------------------------------ trees, rocks, barrels
  const nodes = [], cells = new Map(), key = (x, z) => (Math.floor(x / 8) + 512) * 1024 + Math.floor(z / 8) + 512;
  const add = (t, x, y, z, s, rot, up) => { const d = NODES[t], n = { i: nodes.length, t, x, y, z, s, rot, r: d.r * s, h: d.h * s, up }; nodes.push(n); const k = key(x, z); (cells.get(k) ?? cells.set(k, []).get(k)).push(n); };
  const side1 = n => Object.assign(n, { lie: 1, h: .6, r: .46 }); // a drum on its side: lower, and longer than it is wide
  for (const e of extra) { add(e.t, e.x, e.y, e.z, e.s, e.rot, e.up); if (e.lie) side1(nodes.at(-1)); }
  const crowded = (x, z, R) => { const a = Math.ceil((R + 1) / 8), cx = Math.floor(x / 8) + 512, cz = Math.floor(z / 8) + 512; for (let i = cx - a; i <= cx + a; i++) for (let j = cz - a; j <= cz + a; j++) for (const n of cells.get(i * 1024 + j) ?? []) if (Math.hypot(n.x - x, n.z - z) < R + n.r) return true; return false; };
  const put = (t, n, test, gap, pad) => {
    for (let k = 0, tries = 0; k < n && tries < n * 140; tries++) {
      const x = (r() - .5) * OLD * .94, z = (r() - .5) * OLD * .94, y = h(x, z), type = test(x, y, z, slope(x, z), r()); if (!type || crowded(x, z, gap)) continue;
      const s = .84 + r() * .42, c = NODES[type].crown;
      if (!away(x, z, pad + (c ? c[1] * s : 0))) continue;
      if (c) { let hit = false; for (let a = 0; a < 6.2 && !hit; a += .785) for (const q of [.55, 1.05]) if (h(x + Math.cos(a) * c[1] * s * q, z + Math.sin(a) * c[1] * s * q) > y + c[0] * s - 1.1) hit = true; if (hit) continue; } // branches never reach into a hillside
      add(type, x, y, z, s, r() * 6.283); k++;
    }
  };
  // Open meadows, thin woods and deep forest; ore lies in a few places, not everywhere
  const lush = (x, z) => fbm(x / 130 + 70, z / 130 + 11, 2), woods = (x, z) => fbm(x / 38 + 70, z / 38 + 11, 2), vein = (x, z, k) => fbm(x / 62 + k, z / 62 - k, 2);
  const wood = (x, z) => .012 + .05 * smooth(.4, .5, lush(x, z)) + smooth(.47, .6, lush(x, z)) * (.1 + .9 * smooth(.42, .56, woods(x, z))); // how likely a tree stands here
  put('palm', 190, (x, y, z, s, q) => y > .9 && y < 3.4 && s < .5 && near(x, z) < 45 && q < .04 + .9 * smooth(.48, .62, fbm(x / 42 - 9, z / 42 + 27, 2)) && 'palm', 2.9, .6); // groves along the beach
  put('tree', 950, (x, y, z, s, q) => y > 2.6 && s < .62 && y < 33 && q < wood(x, z) && (y > 13 || fbm(x / 80 + 31, z / 80, 2) + (q * 997 % 1 - .5) * .3 < .5 ? 'pine' : 'oak'), 2.9, .6);
  put('stone', 185, (x, y, z, s, q) => y > 1.2 && s < .75 && q < .03 + .97 * smooth(.5, .6, vein(x, z, 20)) && 'stone', 3.5, .8);
  put('iron', 100, (x, y, z, s, q) => y > 5 && s < .8 && q < .02 + .98 * smooth(.54, .62, vein(x, z, 47)) && 'iron', 3.5, .8);
  put('sulfur', 60, (x, y, z, s, q) => y > 8 && s < .8 && q < .02 + .98 * smooth(.53, .62, vein(x, z, 83)) && 'sulfur', 3.5, .8);
  put('leaf', 400, (x, y, z, s, q) => y > 1.6 && y < 22 && s < .6 && q < .06 + .9 * smooth(.42, .58, lush(x, z)) && 'leaf', 1.6, .3);
  put('melon', 42, (x, y, z, s) => y > 1.4 && y < 12 && s < .3 && lush(x, z) < .5 && 'melon', 2.4, .5);
  put('barrel', 85, (x, y, z, s, q) => y > .6 && y < 24 && s < .4 && (near(x, z) < 22 || q < .18) && 'barrel', 2.2, .6); // mostly washed up on the beach
  const berries = (t, n, lo, hi, k) => put(t, n, (x, y, z, s, q) => y > lo && y < hi && s < .5 && q < .05 + .95 * smooth(.5, .6, fbm(x / 34 + k, z / 34 - k, 2)) && t, 1.7, .4); // a few bushes of one kind together
  berries('berry', 60, 1.8, 20, 5); berries('blueberry', 55, 7, 26, 37); berries('blackberry', 55, 2, 16, 71);
  const bearing = nodes.filter(n => n.t === 'palm' && (n.nuts = r() < .25)); // one palm in four has coconuts; under about half of those one has fallen
  for (const p of bearing) if (r() < .5) for (let i = 0; i < 12; i++) { const a = r() * 6.283, x = p.x + Math.cos(a) * (.8 + r() * 1.3), z = p.z + Math.sin(a) * (.8 + r() * 1.3); if (h(x, z) > .4 && !crowded(x, z, .45) && away(x, z, .3)) { add('coconut', x, h(x, z), z, .9 + r() * .2, r() * 6.283); break; } }

  // ------------------------------------------------------------ the caves grow last: everything else stays where it always was
  const was = nodes.map(n => h(n.x, n.z)), before = H.slice(), first = sites.filter(s => s.t === 'cave').map(s => [s.x, s.z]), around = (x, z, R, f) => { for (let j = Math.max(0, Math.floor((z - R + HALF) / CS)); j <= Math.min(GRID, (z + R + HALF) / CS); j++) for (let i = Math.max(0, Math.floor((x - R + HALF) / CS)); i <= Math.min(GRID, (x + R + HALF) / CS); i++) f(j * N + i, i * CS - HALF, j * CS - HALF); };
  const caves = DENS.map(([den, x, z, y, rot], i) => { let s = sites.filter(q => q.t === 'cave')[i]; if (!s) sites.push(s = { t: 'cave', v: i, s: 1 }); return Object.assign(s, { den, x, z, y, rot, R: CAVES[den].R }); }), base = sites.map(s => h(s.x, s.z));
  const inside = (s, x, z) => { const c = Math.cos(s.rot), n = Math.sin(s.rot), dx = x - s.x, dz = z - s.z; return [dx * c - dz * n, dx * n + dz * c]; };
  for (const s of caves) {
    const c = CAVES[s.den], E = s.R + 26; around(s.x, s.z, E, (o, x, z) => { // flat under the halls and before the mouths, and from there no steeper than anybody can walk. The rest of the rock simply stands in the hills
      const d = Math.hypot(x - s.x, z - s.z); if (d > E) return; const a = floorAir(c, ...inside(s, x, z)), g = Math.max(0, a - 2.4) * .5, y = H[o]; let k = 1; if (a > 2) { k = smooth(E, E - 8, d) * smooth(3, 14, bank(x, z)[0]) * smooth(4, 14, near(x, z)); for (const q of sites) if (q !== s && q.t !== 'boulder' && q.t !== 'cave') k *= smooth(q.R, q.R + 5, Math.hypot(x - q.x, z - q.z)); } H[o] += (clamp(y, s.y - g, s.y + g) - y) * k; });
    for (const [t, lx, lz, k] of c.things) { const [x, z] = spin(s, lx, lz); was.push(h(x, z)); nodes.push({ i: 0, t, x, y: h(x, z), z, s: k, rot: s.rot + lx, r: NODES[t].r * k, h: NODES[t].h * k, cave: true }); }
  }
  // ------------------------------------------------------------ then the desert, west of the old island: wherever it reaches, the old ground gives way to it smoothly
  const DRY = new Float32Array(N * N), sand = rough3((x, z) => { const [a, b] = warp(x, z); let d = -1e3; for (const l of DESERT) d = melt(d, stroke(a, b, l), 46); return d + 22; });
  const dunes = (x, z, c) => { // a low plateau with long dunes across the wind, their steep side away from it, and the flat-topped mountains
    let y = smooth(10, 90, c) * (2.5 + 6 * fbm(x / 160 + 21, z / 160 + 4, 3)); const u = x * .9 + z * .44, v = z * .9 - x * .44, w = u + (fbm(x / 90 + 13, z / 90 - 7, 3) - .5) * 80 + Math.sin(v / 41) * 10, f = w / 54 - Math.floor(w / 54), p = f < .76 ? smooth(0, .76, f) : 1 - smooth(.76, 1, f);
    y += p * 4.6 * smooth(.4, .56, fbm(x / 180 + 50, z / 180 - 30, 2)) * smooth(20, 80, c) * (.55 + .6 * fbm(v / 70 + 5, u / 140, 2)) + (fbm(x / 9 + 3, z / 9 - 8, 2) - .5) * .35;
    for (const [px, pz, R, top] of MESAS) { const d = Math.hypot(x - px, z - pz) + (fbm(x / 23 + px / 50, z / 23, 3) - .5) * R * .45; if (d > R + 34) continue; const cliff = smooth(R, R - 6, d), st = 4.2, q = (y + cliff * top) / st + fbm(x / 30, z / 30 + 7, 2), e = q - Math.floor(q); y += top * cliff + top * .24 * smooth(R + 34, R, d) * (1 - cliff) + cliff * (1 - smooth(R - 10, R - 20, d)) * st * (smooth(.55, .9, e) - e) * .4; } // a skirt of rubble, then steep layered walls
    return y;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, dc = sand(i, j), c0 = C[o]; if (dc < c0 - 14) continue;
    const x = i * CS - HALF, z = j * CS - HALF, k = smooth(-14, 14, dc - c0) * smooth(34, 18, c0), c = c0 + (Math.max(c0, dc) - c0) * k; /* the hills of the old island stay as they were */ let y;
    let wet = 1; if (c > 0) { y = 3 * (1 - Math.exp(-c / 34)) + dunes(x, z, c); const [t, deep] = bank(x, z); wet = smooth(6, 30, t + (fbm(x / 14, z / 14 + 3, 2) - .5) * 14); /* green around the water */ if (t < 0) { const q = Math.min(1, -t / (deep * 2.6)); y = Math.min(y, .15 - deep * (1 - (1 - q) ** 2)); } else if (t < 36) { const want = .15 + t * .07; if (y > want) y += (want - y) * smooth(36, 0, t); } }
    else { const s = -11 * (1 - Math.exp(-c * c / 6050 + c / 150)); y = s + (-11 - s) * smooth(HALF * .88, HALF * .985, Math.max(Math.abs(x), Math.abs(z))); }
    H[o] += (y - H[o]) * k; C[o] = c; DRY[o] = k * smooth(-30, 10, dc) * wet;
  }
  const dryAt = (x, z) => DRY[clamp(Math.round((z + HALF) / CS), 0, GRID) * N + clamp(Math.round((x + HALF) / CS), 0, GRID)];
  // ------------------------------------------------------------ roads: the cheapest way over the land is found on a grid of 6 m, smoothed, and the ground levelled under it
  const RC = 6, RN = Math.round(WORLD / RC), cellOf = v => clamp(Math.floor((v + HALF) / RC), 0, RN - 1), at6 = i => (i + .5) * RC - HALF, RG = new Float32Array(RN * RN), RW = new Float32Array(RN * RN), ROAD = new Uint8Array(RN * RN);
  for (let j = 0; j < RN; j++) for (let i = 0; i < RN; i++) { // what it costs to build across each cell; -1: never (the sea, the caves, the ruins, the wrecks, the cars)
    const x = at6(i), z = at6(j), y = h(x, z), o = j * RN + i; RG[o] = y; let c = 1; if (near(x, z) < 7) c = -1; else { if (y < .5) c += 14; if (y > 30) c += 5; for (const s of sites) { const d = Math.hypot(s.x - x, s.z - z); if (s.t === 'boulder') { if (d < s.R + 2) c += 3; } else if (d < s.R + (s.t === 'cave' ? 14 : 8)) { c = -1; break; } } } RW[o] = c;
  }
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], route = (ax, az, bx, bz) => {
    const sx = cellOf(ax), sz = cellOf(az), gx = cellOf(bx), gz = cellOf(bz), s = sz * RN + sx, g = gz * RN + gx, cost = new Float32Array(RN * RN).fill(Infinity), from = new Int32Array(RN * RN).fill(-1), heap = [];
    const push = (o, f) => { heap.push([f, o]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; for (let i = 0; ;) { const l = i * 2 + 1, q = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (q < heap.length && heap[q][0] < heap[m][0]) m = q; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    const est = o => Math.hypot(o % RN - gx, ((o / RN) | 0) - gz) * RC * .5; cost[s] = 0; push(s, est(s));
    while (heap.length) { const [f, o] = pop(); if (o === g) break; if (f > cost[o] + est(o) + 1e-3) continue; const i = o % RN, j = (o / RN) | 0;
      for (const [di, dj] of D8) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= RN || b >= RN) continue; const q = b * RN + a, w = RW[q]; if (w < 0 && Math.hypot(a - gx, b - gz) > 3 && Math.hypot(a - sx, b - sz) > 3) continue; const L = (di && dj ? 1.4142 : 1) * RC, gr = Math.abs(Math.max(.9, RG[q]) - Math.max(.9, RG[o])) / L; if (gr > .25) continue; /* over water on a raised bed */
        const c = cost[o] + L * Math.max(1, w) * (1 + (gr / .07) ** 2) * (ROAD[q] ? .4 : 1); if (c < cost[q]) { cost[q] = c; from[q] = o; push(q, c + est(q)); } } }
    const P = []; if (from[g] < 0) return P; for (let o = g; o >= 0; o = from[o]) { P.push([at6(o % RN), at6((o / RN) | 0)]); ROAD[o] = 1; } return P.reverse();
  };
  const ease = (P, n, k) => { for (let r = 0; r < k; r++) P = P.map((p, i) => { if (!i || i === P.length - 1) return p; let x = 0, z = 0; for (let e = -n; e <= n; e++) { const q = P[clamp(i + e, 0, P.length - 1)]; x += q[0]; z += q[1]; } return [x / (2 * n + 1), z / (2 * n + 1)]; }); return P; };
  const even = (P, step) => { const out = [P[0]]; let carry = 0; for (let i = 1; i < P.length; i++) { const [x0, z0] = P[i - 1], [x1, z1] = P[i], L = Math.hypot(x1 - x0, z1 - z0); let t = step - carry; for (; t <= L; t += step) out.push([x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L]); carry = L - (t - step); } out.push(P.at(-1)); return out; };
  const roads = [], RS = [], lay = P => { // heights along a road: smooth, never steeper than 1 in 11, never under water; where it meets an older road, as high as that one
    const pin = P.map(([x, z]) => { let best = 8, y = null; for (const q of RS) { const d = Math.abs(q[0] - x) < 8 && Math.abs(q[2] - z) < 8 ? Math.hypot(q[0] - x, q[2] - z) : 9; if (d < best) { best = d; y = q[1]; } } return y; }); let Y = P.map(([x, z], i) => pin[i] ?? Math.max(.9, h(x, z)));
    for (let r = 0; r < 5; r++) Y = Y.map((y, i) => { if (pin[i] !== null) return y; let s = 0; for (let e = -6; e <= 6; e++) s += Y[clamp(i + e, 0, Y.length - 1)]; return s / 13; });
    for (let r = 0; r < 2; r++) { for (let i = 1; i < Y.length; i++) if (pin[i] === null) Y[i] = clamp(Y[i], Y[i - 1] - .18, Y[i - 1] + .18); for (let i = Y.length - 2; i >= 0; i--) if (pin[i] === null) Y[i] = clamp(Y[i], Y[i + 1] - .18, Y[i + 1] + .18); }
    return P.map(([x, z], i) => [x, Math.max(.9, Y[i]), z]);
  };
  for (const [ax, az, bx, bz] of WAYS) { const P = route(ax, az, bx, bz); if (P.length < 4) continue; const L = lay(even(ease(P, 3, 4), 2)); L.forEach((p, i) => { p[3] = roads.length; p[4] = i; }); roads.push(L); RS.push(...L); }
  const BD = new Float32Array(N * N).fill(99), BY = new Float32Array(N * N), BI = new Int32Array(N * N); // metres to the nearest road, its height there, and the nearest point of it
  RS.forEach(([x, , z], e) => { for (let j = Math.max(0, Math.floor((z - 24 + HALF) / CS)); j <= Math.min(GRID, (z + 24 + HALF) / CS); j++) for (let i = Math.max(0, Math.floor((x - 24 + HALF) / CS)); i <= Math.min(GRID, (x + 24 + HALF) / CS); i++) { const o = j * N + i, d = Math.hypot(i * CS - HALF - x, j * CS - HALF - z); if (d < BD[o]) { BD[o] = d; BI[o] = e; } } });
  for (let o = 0; o < N * N; o++) if (BD[o] < 24) { // then exactly: across the two pieces of road beside that point
    const x = (o % N) * CS - HALF, z = Math.floor(o / N) * CS - HALF, p = RS[BI[o]], l = roads[p[3]]; BD[o] = 99;
    for (const k of [p[4] - 1, p[4]]) { const a = l[k], b = l[k + 1]; if (!a || !b) continue; const dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t); if (d < BD[o]) { BD[o] = d; BY[o] = a[1] + (b[1] - a[1]) * t; } }
  }
  for (let o = 0; o < N * N; o++) if (BD[o] < 24) { const E = 4 + Math.abs(BY[o] - H[o]) * 2.2, k = BD[o] < 5.2 ? 1 : smooth(5.2 + E, 5.2, BD[o]); H[o] += (BY[o] - H[o]) * k; } // flat under the road and its shoulders, then banks no steeper than anybody can walk
  const road = (x, z) => BD[clamp(Math.round((z + HALF) / CS), 0, GRID) * N + clamp(Math.round((x + HALF) / CS), 0, GRID)];
  for (const s of sites) if (s.t === 'boulder' && Math.hypot(s.x, s.z) < 2e3 && road(s.x, s.z) < s.R + 4) s.gone = true;
  // ------------------------------------------------------------ old gas stations beside the roads, where a road runs straight and nearly square to the world
  const lots = [], local = (s, x, z) => { const c = Math.cos(s.rot), n = Math.sin(s.rot), dx = x - s.x, dz = z - s.z; return [dx * c - dz * n, dx * n + dz * c]; }, inLot = (x, z, pad = 0) => lots.some(s => { const [a, b] = local(s, x, z), L = STATION.lot; return a > L[0] - pad && a < L[2] + pad && b > L[1] - pad && b < L[3] + pad; });
  const spots = []; roads.forEach(l => { for (let i = 12; i < l.length - 12; i += 3) { const a = l[i - 8], b = l[i + 8], t = Math.atan2(b[0] - a[0], b[2] - a[2]), t2 = Math.atan2(l[i + 1][0] - l[i - 1][0], l[i + 1][2] - l[i - 1][2]), off = (u, v) => Math.abs(Math.atan2(Math.sin(u - v), Math.cos(u - v)));
    if (off(t, t2) > .2 || off(Math.atan2(l[i - 4][0] - l[i - 12][0], l[i - 4][2] - l[i - 12][2]), t) > .24 || off(Math.atan2(l[i + 12][0] - l[i + 4][0], l[i + 12][2] - l[i + 4][2]), t) > .24) continue; // straight for 40 m
    const q = Math.round(t / (Math.PI / 2)) * Math.PI / 2; if (off(t, q) > .27) continue;
    for (const side of [1, -1]) { const rot = q + side * Math.PI / 2, s = { t: 'station', x: l[i][0] + Math.sin(rot) * 14.6, y: l[i][1], z: l[i][2] + Math.cos(rot) * 14.6, R: 18, rot, s: 1 }; let lo = 1e9, hi = -1e9, ok = true;
      for (let u = -14; u <= 14 && ok; u += 3.5) for (let v = -9; v <= 12 && ok; v += 3) { const [x, z] = spin(s, u, v), y = h(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); if (y < .7 || (v > -3 && road(x, z) < 6) || caves.some(c => Math.hypot(c.x - x, c.z - z) < c.R + 8)) ok = false; }
      if (ok && hi - lo < 8 && Math.abs(hi - s.y) < 6 && away(s.x, s.z, 18)) spots.push(s); } } });
  for (const want of [s => dryAt(s.x, s.z) > .7, s => dryAt(s.x, s.z) < .3, s => dryAt(s.x, s.z) < .3, () => true]) { const s = spots.filter(want).find(s => lots.every(o => Math.hypot(o.x - s.x, o.z - s.z) > 280)); if (s) { s.v = lots.length; lots.push(s); sites.push(s); base.push(s.y); } }
  for (let o = 0; o < N * N; o++) { const x = (o % N) * CS - HALF, z = Math.floor(o / N) * CS - HALF; for (const s of lots) { const [a, b] = local(s, x, z), L = STATION.lot, out = Math.hypot(Math.max(0, L[0] - a, a - L[2]), Math.max(0, L[1] - b, b - L[3])); if (out < 10 && BD[o] > 5.2) H[o] += (s.y - H[o]) * smooth(10, 0, out); } } // level ground under them
  for (const s of lots) {
    const box = (x0, z0, x1, z1, y0, y1) => { const a = spin(s, x0, z0), b = spin(s, x1, z1), o = { b: [Math.min(a[0], b[0]), s.y + y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), s.y + y1, Math.max(a[1], b[1])], site: s, up: true }; solids.push(o); hashIn(o); };
    STATION.box.forEach(q => box(...q)); for (const [x, z, r, y] of STATION.post) { const [X, Z] = spin(s, x, z), o = { x: X, z: Z, r, y0: s.y - 1, y1: s.y + y, site: s, up: true }; solids.push(o); hashIn(o); }
  }
  for (const s of lots) for (const [t, lx, lz] of STATION.loot) { const [x, z] = spin(s, lx, lz); add(t, x, s.y + .02, z, 1, s.rot + lx, .02); was.push(h(x, z)); }
  const old = nodes.length, r2 = rng(seed + 311), sow = (t, n, test, gap, pad, R = [-840, -560, 520, 1120], least = .75) => { // a dice of its own, so nothing on the old island changes
    for (let k = 0, tries = 0; k < n && tries < n * 80; tries++) { const x = R[0] + r2() * R[2], z = R[1] + r2() * R[3], y = h(x, z), q = r2(); if (dryAt(x, z) < least || road(x, z) < 7 || inLot(x, z, 4) || !test(x, y, z, slope(x, z), q) || crowded(x, z, gap) || !away(x, z, pad)) continue; add(t, x, y, z, .84 + r2() * .42, r2() * 6.283); was.push(y); k++; }
  };
  sow('cactus', 190, (x, y, z, s, q) => y > 1.6 && s < .42 && q < .35 + .65 * smooth(.35, .6, fbm(x / 60 + 7, z / 60, 2)), 3.2, .6);
  sow('scrub', 170, (x, y, z, s) => y > 1.1 && s < .6, 2.2, .4);
  sow('stone', 30, (x, y, z, s) => y > 2 && s < .7, 4, .8); sow('iron', 42, (x, y, z, s) => y > 3 && s < .75, 4, .8); sow('sulfur', 48, (x, y, z, s) => y > 3 && s < .75, 4, .8);
  sow('palm', 16, (x, y, z, s) => y > .4 && y < 2.2 && s < .4, 3, .6, [-625, 55, 80, 80], 0); sow('barrel', 16, (x, y, z, s) => y > 1.5 && s < .4, 3, .6);
  // ------------------------------------------------------------ road signs and old metal drums along the roads
  const heaps = [], r3 = rng(seed + 523), side = (l, i, off) => { const a = l[Math.max(0, i - 2)], b = l[Math.min(l.length - 1, i + 2)], t = Math.atan2(b[0] - a[0], b[2] - a[2]); return [l[i][0] - Math.cos(t) * off, l[i][2] + Math.sin(t) * off, t]; }; // off > 0: to the right of who goes along the road
  roads.forEach(l => {
    for (let i = 15 + Math.floor(r3() * 25); i < l.length - 8; i += 30 + Math.floor(r3() * 28)) { // a sign every 60-115 m, on the right of the drivers it faces
      const dir = r3() < .5 ? 1 : -1, [x, z, t] = side(l, i, 6.2 * dir), y = h(x, z); if (y < .8 || inLot(x, z, 3) || slope(x, z) > .5 || road(x, z) < 5.9 || crowded(x, z, 1)) continue;
      add('roadsign', x, y, z, 1, dir > 0 ? t + Math.PI : t); was.push(y); }
    for (let i = 12 + Math.floor(r3() * 20); i < l.length - 8; i += 18 + Math.floor(r3() * 26)) { // drums somebody left behind: one, a few lying about, or a pile with some stacked on top
      const dir = r3() < .5 ? 1 : -1, [x0, z0, t] = side(l, i, (7.2 + r3() * 3.5) * dir), q = r3(), y0 = h(x0, z0); if (y0 < .8 || inLot(x0, z0, 3) || road(x0, z0) < 6.6 || crowded(x0, z0, q < .6 ? .8 : 2)) continue;
      const s = Math.sin(t), c = Math.cos(t), at = (a, b) => [x0 + a * s + b * c, z0 + a * c - b * s], here = []; // a along the road, b across it
      const one = (a, b, lie, on) => { const [x, z] = at(a, b), y = on ? on.y + .83 : h(x, z), R = lie ? .46 : .31;
        if (!on && (y < .8 || slope(x, z) > (lie ? .25 : .45) || road(x, z) < 6.2 || here.some(([X, Z, r]) => Math.hypot(X - x, Z - z) < r + R))) return null;
        add('drum', x, y, z, 1, lie ? t + (r3() < .5 ? 0 : Math.PI) + (r3() - .5) * .9 : r3() * 6.283, on ? .83 : undefined); const n = nodes.at(-1); if (lie) side1(n); if (on) n.on = on; else here.push([x, z, R]); was.push(y); return n; };
      if (q < .3) one(0, 0, r3() < .35);
      else if (q < .6) { one(0, 0, false); for (let k = 1 + Math.floor(r3() * 2.5); k > 0; k--) one((r3() - .5) * 3.2, (r3() - .5) * 2.4, r3() < .4); }
      else { const base = [[0, 0], [.62, 0], [-.62, 0], [.31, .55], [-.31, .55], [.93, .55]].slice(0, 3 + Math.floor(r3() * 3.5)).map(([a, b]) => one(a, b * dir, false)).filter(n => n && slope(n.x, n.z) < .2);
        for (let k = Math.min(base.length, 1 + Math.floor(r3() * 2)); k > 0; k--) one(0, 0, false, base.splice(Math.floor(r3() * base.length), 1)[0]);
        if (r3() < .55) one((r3() - .5) * 1.2, -.85 * dir, true); }
      if (here.length) heaps.push([x0, z0, here.length]);
    }
  });
  // ------------------------------------------------------------ rubbish nobody can take: around the drums, along the roads, beside the old cars
  const r5 = rng(seed + 733), litter = [], KINDS = [['box', 3], ['box2', 2], ['card', 2], ['bottle', 3], ['bottle2', 2], ['glass', 2], ['can', 4], ['tyre', 1.2], ['bag', 2], ['bag2', 1], ['paper', 2], ['jerry', 1]], TOT = KINDS.reduce((a, k) => a + k[1], 0);
  const junk = (x, z) => { const q = r5() * TOT, r = r5() * 6.283; if (road(x, z) < 5.9 || inLot(x, z, 1) || h(x, z) < .6 || crowded(x, z, .22)) return; let i = 0; for (let e = q; (e -= KINDS[i][1]) > 0 && i < KINDS.length - 1;) i++; litter.push({ k: KINDS[i][0], x, z, r }); };
  for (const [x, z, n] of heaps) for (let k = 2 + n + Math.floor(r5() * 4); k > 0; k--) { const a = r5() * 6.283, d = .8 + r5() * 2.6; junk(x + Math.cos(a) * d, z + Math.sin(a) * d); }
  roads.forEach(l => { for (let i = 4; i < l.length - 4; i += 3 + Math.floor(r5() * 6)) { const go = r5() < .45, [x, z] = side(l, i, (6.1 + r5() * 4) * (r5() < .5 ? 1 : -1)); if (go) junk(x, z); } });
  for (const s of sites) if (s.t === 'car') for (let k = 3 + Math.floor(r5() * 4); k > 0; k--) { const a = (r5() < .5 ? -1 : 1) * (1.15 + r5() * 1.6), b = (r5() - .5) * 5.4, [x, z] = spin(s, a, b); junk(x, z); }
  for (let k = 0, tries = 0; k < 30 && tries < 3000; tries++) { // sandstone boulders
    const x = -840 + r2() * 520, z = -560 + r2() * 1120, y = h(x, z), S = 1.3 + r2() * r2() * 2.6; if (dryAt(x, z) < .8 || road(x, z) < S * 1.4 + 6 || y < 2 || rough(x, z, 2.5) > 1.6 || crowded(x, z, S * 1.4) || !away(x, z, S * 1.4)) continue;
    let low = y - S * .22; for (let a = 0; a < 6.2; a += .52) for (const [q, up] of [[.6, .5], [.9, .32], [1.2, .1]]) low = Math.min(low, h(x + Math.cos(a) * q * S, z + Math.sin(a) * q * S) + up * S - .1);
    const s = { t: 'boulder', x, y: low, z, R: S * 1.3, rot: r2() * 6.283, v: 3 + k % 3, s: S }; sites.push(s); base.push(h(x, z)); const o = { x, z, r: S * .98, y0: low - 1, y1: low + S * 1.02, site: s }; hashIn(o); k++;
  }
  const caveOf = (x, z, R = 0) => caves.find(s => Math.hypot(x - s.x, z - s.z) < s.R + R), kept = nodes.filter((n, i) => {
    if (!n.cave && first.some(([x, z]) => Math.hypot(n.x - x, n.z - z) < 13)) return false; const s = caveOf(n.x, n.z, 2.5), y = h(n.x, n.z);
    if (road(n.x, n.z) < 5.6 + n.r + (NODES[n.t].tree ? 1 : 0) || (!n.up && inLot(n.x, n.z, NODES[n.t].tree ? 6 : 2))) return false; // nothing grows on a road or in a station
    if (i < old && !n.cave && (dryAt(n.x, n.z) > .3 && !['stone', 'crate', 'barrel', 'drum'].includes(n.t) || (y < .3 && was[i] > .5 && !n.up))) return false; // the old island where the desert came in
    if (s && !n.cave) { const c = CAVES[s.den], [lx, lz] = inside(s, n.x, n.z), tree = NODES[n.t].tree; if (floorAir(c, lx, lz) < 1.4 || rock(c, lx, y - s.y + (tree ? 2 : .6), lz) < (NODES[n.t].crown?.[1] ?? .6) * n.s + .6) return false; } // nothing grows through the stone or blocks a way in
    if (!n.up) n.y += y - was[i]; const c = NODES[n.t].tree && NODES[n.t].crown; if (c && !n.cave) for (let a = 0; a < 6.2; a += .4) if (n.y + c[0] * n.s - h(n.x + Math.cos(a) * c[1] * n.s, n.z + Math.sin(a) * c[1] * n.s) < .7) return false; return true; // a road bank must not rise into the branches
  }); { const k = new Set(kept); for (let i = kept.length - 1; i >= 0; i--) { const n = kept[i]; if (n.on && !k.has(n.on)) kept.splice(i, 1); else if (n.on) n.y = n.on.y - .05 + .88; } } // a drum on top goes when the one under it went
  kept.forEach((n, i) => { n.i = i; }); for (const n of kept) if (n.on) n.on = n.on.i; // from now on: the number of the drum it stands on
  sites.forEach((s, i) => { if (s.t !== 'boulder') return; const q = caveOf(s.x, s.z, 4), d = h(s.x, s.z) - base[i]; if (q) { const [lx, lz] = inside(q, s.x, s.z), c = CAVES[q.den]; s.gone = floorAir(c, lx, lz) < 4 || rock(c, lx, Math.max(1, s.y - q.y + s.s * .6), lz) < s.s * 1.4; } if (d || s.gone) { s.y += d; for (const [k, l] of hash) { for (const o of l) if (o.site === s && !o.up) { o.y0 += d; o.y1 += d; o.up = true; } if (s.gone) hash.set(k, l.filter(o => o.site !== s)); } } });
  for (let i = sites.length - 1; i >= 0; i--) if (sites[i].gone) sites.splice(i, 1);
  const r6 = rng(seed + 919), weeds = []; // seaweed in patches where the water is between knee and a few metres deep
  for (let i = 0; i < 2600; i++) { const x = (r6() - .5) * (WORLD - 60), z = (r6() - .5) * (WORLD - 60), y = h(x, z); if (y > -1.3 || y < -8) continue; const n = 3 + Math.floor(r6() * 8), tall = y < -2.6 && r6() < .55;
    for (let j = 0; j < n; j++) { const a = r6() * 6.283, d = r6() * 2.8, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, py = h(px, pz); if (py > -1.1) continue; const k = tall && py < -2.3 ? 'kelp' : 'weed'; weeds.push({ k, x: px, y: py, z: pz, r: r6() * 6.283, s: .75 + r6() * .45, t: k === 'kelp' ? Math.min(1.5, (-py - .7) / 2) * (.75 + r6() * .3) : 1 }); } }
  for (let i = litter.length - 1; i >= 0; i--) { const o = litter[i]; if (caveOf(o.x, o.z, 1) || sites.some(s => s.t === 'boulder' && Math.hypot(s.x - o.x, s.z - o.z) < s.s * 1.2)) litter.splice(i, 1); else o.y = h(o.x, o.z); }
  const grown = (x, z) => { const i = clamp(Math.round((z + HALF) / CS), 0, GRID) * N + clamp(Math.round((x + HALF) / CS), 0, GRID); return Math.abs(H[i] - before[i]) > .3 || !!caveOf(x, z, 2.5); }; // where the ground is not what it was before the caves grew
  return { H, fbm, sites, solids: hash, nodes: kept, litter, weeds, caves, grown, before, inland: near, coast: C, lush: wood, fresh: (x, z) => near(x, z) > 26 && bank(x, z)[0] < 3, DRY, dry: dryAt, roads, ROADD: BD, road };
}
