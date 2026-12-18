// Trees, rocks, bushes, barrels, and the places: caves, ruins, shipwrecks, broken cars.
import * as THREE from 'three';
import { Build, weld, n3, once, rad, MAT, PLANT, CRAG, TREE, METAL, SKIN, ROCK, WOOD, LEAF, FUR, IRON, GRIT, BARK, HIDE, SCALE } from './build.js';
import { foliage, TREES } from './trees.js';
export { grassGeo, kindOf, girth } from './trees.js';
import { RUINS, DOCK, STATION } from '../shared/island.js';
import { CAVES, lit } from '../shared/cave.js';
import { car, write } from './car.js';
import { rng } from '../shared/world.js';

const col = new THREE.Color();
const moss = (from = .55, c = 0x6f8a3f, k = .6) => (p, n, q) => { const a = Math.max(0, Math.min(1, (n.y - from) * 3)) * Math.max(0, Math.min(1, (n3(p.x * 2.2 + 5, p.y * 2, p.z * 2.2) - .35) * 3)); if (a > 0) q.lerp(col.set(c), a * k); q.multiplyScalar(.82 + .22 * Math.max(0, n.y)); };
const shade = (y0, y1, low = .55) => (p, n, q) => q.multiplyScalar(low + (1 - low) * Math.max(0, Math.min(1, (p.y - y0) / (y1 - y0)))); // darker at the bottom, where less light gets in
const plank = (b, c, p, q, w, t, roll = 0) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], L = Math.hypot(dx, dy, dz); return b.box(c, w, t, L, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, Math.atan2(-dy, dz) / Math.PI * 180, Math.asin(Math.max(-1, Math.min(1, dx / L))) / Math.PI * 180, roll); };

// ---------------------------------------------------------------- fruit, on the plant and in the hand. k: size
const ball = (r, d) => { const g = new THREE.IcosahedronGeometry(r, d), a = g.attributes.position.array; g.setAttribute('normal', new THREE.BufferAttribute(a.map(v => v / r), 3)); return g; }; // few corners, but round to the light
const BERRY = { berry: [0xb0203a, 0xc62b40, 0x98182f], blueberry: [0x3a4f94, 0x46609f, 0x2e3f7c], blackberry: [0x1d1526, 0x2a1b33, 0x41182f] };
export const FRUIT = {
  coconut(b, x, y, z, k = 1, d = 6) {
    const r = .125 * k; b.as(FUR).tint = (p, n, q) => q.multiplyScalar(.7 + .6 * n3(p.x * 70 / k, p.y * 12 / k, p.z * 70 / k)); b.blob(0x7d5834, d, (a, c, e) => { const f = 1 + (n3(a * 3 + x * 9, c * 3, e * 3 + z * 7) - .5) * .12; return [a * r * f, c * r * 1.12 * f, e * r * f]; }, 80, x, y, z); b.tint = null;
    if (d > 3) { b.as(SKIN); for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; b.ico(0x2d1d12, .016 * k, 1, 0, x + Math.cos(a) * .036 * k, y + .134 * k, z + Math.sin(a) * .036 * k, 0, 0, 0, 1, .5, 1); } } b.as(null);
  },
  berry(b, x, y, z, k = 1, d = 1, kind = 'berry') { b.as(SKIN).put(ball({ berry: .036, blueberry: .031, blackberry: .038 }[kind] * k, d), BERRY[kind][Math.floor(b.r() * 3)], x, y, z).as(null); },
};
const c0 = new THREE.Color(), c1 = new THREE.Color();
const shrub = (b, far, L, colors, tips, leaf = .24) => L.forEach((l, i) => { // round heads of leaves
  const [x, y, z, r] = l, base = colors[i % colors.length]; b.tint = (p, n, q) => q.multiplyScalar(.34 + .3 * Math.max(0, Math.min(1, (p.y - y + r) / (2 * r)))); b.as(LEAF).blob(base, far ? 1 : 2, (a, c, d) => { const k = r * .7; return [x + a * k, Math.max(.02, y + c * k * .9), z + d * k]; }, 80); b.tint = null;
  foliage(b, l, far ? 9 : Math.round(14 + r * 60), leaf * (far ? 1.9 : 1.3), base, tips[i % tips.length], [0, .2, 0], 0, L[0][1] + L[0][3], .9, 2);
});

const berries = (b, far, kind, L, colors, tips, leaf) => { // a bush full of them
  shrub(b, far, L, colors, tips, leaf);
  L.forEach(([x, y, z, r], i) => { for (let j = 0; j < (far ? 3 : 8); j++) { const u = .85 - j * (far ? .35 : .18), a = j * 2.4 + i * 1.3, q = Math.sqrt(Math.max(0, 1 - u * u)), X = x + Math.cos(a) * q * r, Y = y + u * r * .9, Z = z + Math.sin(a) * q * r; if (Y < .12) continue; for (let e = 0; e < (far ? 1 : 3); e++) FRUIT.berry(b, X + Math.cos(e * 2.1 + a) * .03, Y + (e === 1 ? -.035 : 0), Z + Math.sin(e * 2.1 + a) * .03, far ? 1.7 : 1, far || e ? 0 : 1, kind); } });
};

// ---------------------------------------------------------------- stone and ore: an outcrop of broken bedrock, veins in it, crystals growing out of the cracks
const vein = (c, f, w, m) => (p, n, q) => { const v = Math.abs(n3(p.x * f + 3, p.y * f * .7 + p.x * .9, p.z * f + p.y * .5) - .5) / w; q.multiplyScalar(.68 + .34 * Math.max(0, Math.min(1, p.y * 1.2)) + .1 * n.y); if (v < 1) q.lerp(col.set(c), m * (1 - v * v)); };
const SLABS = [[0, .42, 0, 6, 20, -8, .92, 1.02, .84], [.62, .2, .34, 24, 80, -22, .6, .74, .5], [-.6, .16, .26, -8, 140, 26, .56, .62, .6], [.14, .1, -.66, -30, 40, 6, .66, .6, .5]];
const outcrop = (b, far, C, seed, d = 8) => { SLABS.forEach(([x, y, z, rx, ry, rz, a, h, c], i) => b.slab(C[i % C.length], far ? (i ? 1 : 3) : i ? d - 3 : d, seed + i * 7, x, y, z, rx, ry + seed * 50, rz, a, h, c)); };
const rubble = (b, C, n, seed, r0 = .95) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, r = r0 + b.r() * .4, s = .05 + b.r() * b.r() * .13; b.slab(C[i % C.length], 1, seed + i + 60, Math.cos(a) * r, s * .35, Math.sin(a) * r, b.r() * 40, b.r() * 360, 0, s * 1.3, s * .8, s, 8); } };
const cluster = (b, far, C, dir, n, size, sides, spread, slim) => { // crystals that fan out of one spot
  const L = Math.hypot(...dir), [P, N] = b.skin([0, .4, 0], dir.map(v => v / L)); let g = [0, 1, 2].map(i => N[i] * .6 + dir[i] / L * .6 + (i === 1 ? .18 : 0));
  for (let i = 0; i < n; i++) { const a = i * 2.4 + n, q = i ? spread * (.45 + .55 * Math.sqrt(i / n)) : 0, e = [g[0] + Math.cos(a) * q, g[1] + Math.sin(a * 1.7) * q * .5, g[2] + Math.sin(a) * q], l = Math.hypot(...e) || 1, h = size * (1 - .55 * i / n) * (.85 + b.r() * .3), s = size * .3 * (i ? 1 : 0); b.gem(C[i % C.length], h * slim * (.85 + b.r() * .3), h, sides, P[0] + (e[0] - g[0]) * s, P[1] + (e[1] - g[1]) * s, P[2] + (e[2] - g[2]) * s, e.map(v => v / l)); }
};
const facets = (p, n, q) => q.multiplyScalar(.72 + .34 * Math.max(0, n.y) + .22 * Math.abs(n.x * .6 + n.z * .8)); // every face of a crystal has its own lightness

// ---------------------------------------------------------------- cacti: ribbed columns with arms that bend up
const ribs = (p, n, q) => { const r = Math.abs(Math.cos(Math.atan2(n.z, n.x) * 6)); q.multiplyScalar(.5 + .55 * r ** .5 + .1 * n.y + .1 * n3(p.x * 5, p.y * 3, p.z * 5)); };
const stem = (b, c, x, y0, z, H, r, det) => b.blob(c, det, (a, e, f) => { const t = Math.atan2(f, a), s = Math.sqrt(Math.max(0, 1 - e * e)), R = r * Math.min(1, s * 2.4) * (1 + .075 * Math.cos(t * 12)) * (1 - .12 * (e + 1) / 2); return [x + Math.cos(t) * R, y0 + (e + 1) / 2 * H, z + Math.sin(t) * R]; }, 80);
const FAN = [[0, 0, .075], [24, 32, .055], [-18, -30, .06], [40, -12, .045]]; // up-tilt, side-turn and length of the spines out of one mark
const areole = (b, x, y, z, a, k = 1) => { // a felt spot on the skin, and the spines that grow out of it, all pointing away from the stem
  const D = a * 57.29578; b.cyl(0xa89c80, .011 * k, .014 * k, .007, 7, x, y, z, 0, -D, -90);
  FAN.forEach(([u, s, l], i) => { if (i === 3 && (Math.round(y * 7) & 1)) return; const U = u / 57.29578, S = a + s / 57.29578, L = l * k, c = Math.cos(U); b.cone(i ? 0xd9cfb4 : 0xe9e1c9, .0035 * k, L, 4, x + Math.cos(S) * c * L * .5, y + Math.sin(U) * L * .5, z + Math.sin(S) * c * L * .5, 0, -S * 57.29578, u - 90); });
};
const marks = (b, x, y0, z, H, r, ribs = 12, gap = .24) => { // down the crest of every rib, like the stem() shape above
  for (let y = gap * .8; y < H * .93; y += gap) { const u = y / H, e = 2 * u - 1, s = Math.sqrt(Math.max(0, 1 - e * e)), R = r * Math.min(1, s * 2.4) * 1.075 * (1 - .12 * u) + .0015;
    for (let i = 0; i < ribs; i++) { const a = i * Math.PI * 2 / ribs + (ribs < 12 ? Math.PI / ribs : 0); areole(b, x + Math.cos(a) * R, y0 + y, z + Math.sin(a) * R, a, r < .2 ? .8 : 1); } }
};
const oilDrum = (b, far, c, k) => { // a 200 litre drum: two rolling hoops, rims, a lid with its bungs, the paint flaking into rust
  const R = .29, H = .88, rust = (p, n, q) => { const v = n3(p.x * 4.5 + k * 7, p.y * 3.5, p.z * 4.5), w = n3(p.x * 20, p.y * 20 + k, p.z * 20); const s = n3(p.x * 9 + k, p.y * 2, p.z * 9); if (v + (p.y < .16 ? .26 : 0) + k * .1 + (s > .62 ? .12 : 0) > .64) q.lerp(col.set(w > .5 ? 0x5a3019 : 0x744020), .9); else q.multiplyScalar(.68 + .3 * w - (Math.abs(n.y) > .9 ? .1 : 0)); }; // rust creeps up from the bottom and runs down in streaks
  const prof = [[0, R - .012], [.014, R + .005], [.03, R], [H * .33 - .022, R], [H * .33, R + .014], [H * .33 + .022, R], [H * .67 - .022, R], [H * .67, R + .014], [H * .67 + .022, R], [H - .03, R], [H - .014, R + .005], [H, R - .012]];
  b.as(IRON).tint = rust; b.tube(c, prof.map(([y, r]) => [0, y, 0, r, r]), { n: far ? 12 : 48, sub: far ? 1 : 5 }); b.cyl(c, R - .012, R - .012, .02, 24, 0, .012, 0);
  if (k === 2) b.cyl(c, R - .006, R - .006, .016, 24, .05, H + .03, .03, 7, 0, -5); else b.cyl(c, R - .012, R - .012, .016, 24, 0, H - .006, 0); // that one's lid sits crooked
  b.tint = null; if (!far) for (const [x, z, r] of [[.17, 0, .03], [-.16, .07, .02]]) b.cyl(0x9aa0a3, r, r, .03, 10, x, H + (k === 2 ? .045 : .008), z);
  if (!far && k === 1) { b.tint = rust; b.tube(0xd8d2c0, [[0, H * .45, 0, R + .002, R + .002], [0, H * .55, 0, R + .002, R + .002]], { n: 40, sub: 1 }); b.tint = null; } // a painted band
  b.as(null);
};
const roadSign = (b, far, k) => { // a galvanised post with a clamped plate, faded and spotted with rust; one was hit by something and leans
  const s = new Build(k + 70), Y = 2.05, GALV = 0x8d9295, oct = (r, c, z) => s.put(new THREE.CylinderGeometry(r, r, .004, 8), c, 0, Y, z, 90, 22.5, 0);
  s.as(IRON).tint = (p, n, q) => { const v = n3(p.x * 13 + k, p.y * 6, p.z * 13); if (v > .72) q.lerp(col.set(0x7b4a2a), .7); else q.multiplyScalar(.86 + .2 * v); };
  s.cyl(GALV, .033, .036, 2.8, far ? 6 : 10, 0, 1.06, -.045); s.cyl(0x6d7276, .038, .038, .02, 10, 0, 2.46, -.045); if (!far) for (const y of [Y - .13, Y + .13]) s.box(0x6d7276, .11, .03, .06, 0, y, -.02);
  if (k === 0) { s.cyl(GALV, .31, .31, .012, 32, 0, Y, 0, 90); s.cyl(0xb0261e, .305, .305, .004, 32, 0, Y, .008, 90); s.cyl(0xe8e4d8, .24, .24, .004, 32, 0, Y, .011, 90); if (!far) write(s, 0x1e1e1e, '70', .046, 0, Y, .0135, true); } // speed limit
  if (k === 1) { s.box(GALV, .5, .5, .012, 0, Y, 0, 0, 0, 45); s.box(0x1d1d1b, .49, .49, .004, 0, Y, .008, 0, 0, 45); s.box(0xd9a82a, .44, .44, .004, 0, Y, .011, 0, 0, 45); // a bend ahead
    s.pipe(0x1d1d1b, [[-.05, Y - .17, .014, .02], [-.05, Y - .03, .014, .02], [-.01, Y + .05, .014, .02], [.05, Y + .07, .014, .02]], { n: 6, sub: 3 }); s.cone(0x1d1d1b, .05, .09, 3, .1, Y + .07, .014, 0, 0, -90); }
  if (k === 2) { oct(.32, GALV, 0); oct(.31, 0xe8e4d8, .0075); oct(.285, 0xa3221c, .0095); if (!far) write(s, 0xe8e4d8, 'STOP', .03, 0, Y, .012, true); } // stop
  if (k === 3) { s.box(GALV, .8, .44, .012, 0, Y, 0); s.box(0xe8e4d8, .78, .42, .004, 0, Y, .008); s.box(0x2c6a45, .74, .38, .004, 0, Y, .0105); if (!far) write(s, 0xe8e4d8, 'GAS', .042, -.1, Y, .013, true); // this way to the gas station
    s.box(0xe8e4d8, .14, .035, .004, .19, Y, .013); s.cone(0xe8e4d8, .05, .08, 3, .29, Y, .013, 0, 0, -90); }
  const a = k === 3 ? rad(11) : 0, c = Math.cos(a), n = Math.sin(a); b.merge(s, (x, y, z) => [x * c - y * n, x * n + y * c, z]);
};
const saguaro = (b, far, H, r, arms, C, bloom) => {
  b.as(SKIN).tint = ribs; stem(b, C[0], 0, -.3, 0, H + .3, r, far ? 2 : 4);
  arms.forEach(([a, y, out, up], i) => { const c = Math.cos(a), s = Math.sin(a), q = r * .62, x0 = c * r * .7, z0 = s * r * .7, X = c * (r + out), Z = s * (r + out);
    b.pipe(C[(i + 1) % C.length], [[x0, y, z0, q], [c * (r + out * .55), y + .04, s * (r + out * .55), q * .98], [X, y + .3, Z, q * .95], [X, y + up * .7, Z, q * .9], [X, y + up, Z, q * .78]], { n: far ? 7 : 16, sub: far ? 2 : 4 }); b.ico(C[(i + 1) % C.length], q * .8, 2, 0, X, y + up, Z, 0, 0, 0, 1, .8, 1); });
  if (bloom && !far) { b.tint = null; for (let i = 0; i < 4; i++) { const a = i * 1.6 + .3; b.ico(i % 2 ? 0xf3ecd2 : 0xe9d27a, .035, 1, 0, Math.cos(a) * r * .45, H - .02, Math.sin(a) * r * .45); } }
  if (!far) { b.tint = null; b.as(SKIN); marks(b, 0, -.3, 0, H + .3, r);
    for (const [a, y, out, up] of arms) { const c = Math.cos(a), s = Math.sin(a), q = r * .62 * .92, X = c * (r + out), Z = s * (r + out); for (let h = y + .42; h < y + up - .12; h += .24) for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4 + (h * 3 % 1) * .3; areole(b, X + Math.cos(t) * q, h, Z + Math.sin(t) * q, t, .8); } } }
  b.tint = null; b.as(null);
};
const scrub = (b, far) => { // dry twigs, a few grey leaves
  b.as(WOOD); for (let i = 0; i < (far ? 6 : 11); i++) { const a = i * 2.4 + .4, l = .45 + (i % 4) * .1, c = Math.cos(a), s = Math.sin(a), up = .55 + (i % 3) * .12; b.pipe(i % 2 ? 0x6e5d48 : 0x7d6a52, [[c * .03, .0, s * .03, .02], [c * l * .4, up * .45, s * l * .4, .013], [c * l * .8, up * .8, s * l * .8, .008], [c * l, up, s * l, .004]], { n: 4, sub: 2 });
    if (!far) for (let e = 0; e < 3; e++) b.pipe(0x766450, [[c * l * (.4 + e * .18), up * (.45 + e * .17), s * l * (.4 + e * .18), .006], [c * l * (.55 + e * .2) + s * .12 * (e % 2 ? 1 : -1), up * (.62 + e * .18), s * l * (.55 + e * .2) - c * .12 * (e % 2 ? 1 : -1), .003]], { n: 3, sub: 1 });
    for (let e = 0; e < (far ? 1 : 3); e++) b.frond(e % 2 ? 0x7f8a5c : 0x949a6a, 0xb3b386, c * l * (.6 + e * .15), up * (.7 + e * .1), s * l * (.6 + e * .15), a * 57 + e * 90, { len: .16, w: .05, lift: 30, droop: 30, n: 2, fold: .2 }); }
  b.as(null);
};

// ---------------------------------------------------------------- what stands on the island. far: the cheap version for the distance
const NODE = {
  ...TREES,
  stone(b, far) { const m = moss(.72, 0x6f8a3f, .45), v = vein(0xd9d8d0, 1.5, .035, .5); b.as(ROCK).tint = (p, n, q) => { v(p, n, q); m(p, n, q); q.multiplyScalar(1.1); }; outcrop(b, far, [0xaeb1ae, 0x9a9e9d, 0xbab9b2, 0xa2a5a2], 3); if (!far) { b.tint = null; rubble(b, [0xa6a9a6, 0x8f9392, 0xb6b5ae], 9, 2); } },
  iron(b, far) {
    b.as(ROCK).tint = vein(0x8c4128, 2.3, .034, .92); outcrop(b, far, [0x6a6264, 0x5b5557, 0x746b6b, 0x625b5d], 18, 13); // dark rock, bands of rust, blocks of raw metal
    b.as(IRON).tint = facets; const C = [0xb9602f, 0xcc7d48, 0x98482a, 0xb06a3e]; for (const [d, n, s] of [[[.45, .7, .7], 9, .4], [[-.75, .5, .5], 8, .36], [[.2, .6, -.85], 9, .38], [[-.3, 1, -.1], 6, .3], [[.95, .35, -.2], 7, .34], [[-.8, .25, -.55], 7, .33], [[-.05, .12, 1], 7, .3]]) cluster(b, far, C, d, far ? 3 : n, s, 4, .85, .42);
    b.tint = null; if (!far) { b.as(ROCK); rubble(b, [0x585254, 0xb04a24, 0x4c4749], 10, 5); }
  },
  sulfur(b, far) {
    b.as(ROCK).tint = vein(0xd9b41c, 2.2, .03, .9); outcrop(b, far, [0x7b6f60, 0x6b6154, 0x877a68, 0x71675a], 31, 13); // brown rock full of long yellow crystals
    b.as(IRON).tint = facets; const C = [0xf7d51d, 0xffe95a, 0xeabf12, 0xfbe03a]; for (const [d, n, s] of [[[.3, .9, .5], 14, .52], [[-.75, .55, .4], 11, .42], [[.45, .5, -.8], 11, .44], [[.95, .35, .2], 9, .36], [[-.6, .3, -.75], 9, .38], [[.05, .2, 1], 10, .36]]) cluster(b, far, C, d, far ? 4 : n, s, 6, .95, .2);
    b.tint = null; if (!far) { b.as(ROCK); rubble(b, [0x6b6053, 0xe3c02a, 0x5d5449], 10, 8); }
  },
  cactus(b, far) { saguaro(b, far, 3.1, .22, [[.4, 1.25, .38, 1.1], [3.5, 1.7, .32, .9]], [0x6f8250, 0x748857, 0x687b4b]); },
  cactus1(b, far) { saguaro(b, far, 4, .25, [[1.1, 1.4, .42, 1.4], [3.2, 2.1, .36, 1.1], [5.2, 1.75, .3, .75]], [0x738757, 0x6a7d4e, 0x7a8c5c], true); },
  cactus2(b, far) { saguaro(b, far, 2.2, .2, [[2.2, .9, .3, .7]], [0x667a4a, 0x6e8252], true); b.as(SKIN).tint = ribs; for (const [x, z, r] of [[.55, .2, .22], [.4, -.42, .16]]) { stem(b, 0x7a8a52, x, -.05, z, r * 1.5, r, far ? 1 : 3); if (!far) { b.tint = null; marks(b, x, -.05, z, r * 1.5, r, 12, .12); b.tint = ribs; } } b.tint = null; b.as(null); },
  scrub,
  coconut(b, far) { FRUIT.coconut(b, 0, .215, 0, 1, far ? 1 : 5); if (!far) { b.frond(0x8a6b3c, 0xa8854c, .1, .12, .1, 40, { len: .6, w: .07, lift: 8, droop: 14, n: 4, fold: .3 }); } },
  berry(b, far) { berries(b, far, 'berry', [[0, .5, 0, .44], [.36, .36, .14, .31], [-.31, .38, -.18, .33], [.04, .34, .4, .29], [-.1, .33, -.4, .28]], [0x3c6b2c, 0x457834, 0x356026], [0x6f9f42, 0x82ae50, 0x5d8c38], .15); },
  blueberry(b, far) { berries(b, far, 'blueberry', [[0, .34, 0, .33], [.34, .26, .1, .27], [-.33, .28, .06, .28], [.1, .25, .34, .25], [-.06, .24, -.34, .26], [.3, .2, -.26, .2]], [0x35623a, 0x3f6c40, 0x2d5633], [0x6b9468, 0x7aa070, 0x9a6a52], .1); },
  blackberry(b, far) { // long canes that bend over
    if (!far) for (let i = 0; i < 6; i++) { const a = i * 2.4 + .5, r = .5 + i % 3 * .1, c = Math.cos(a), s = Math.sin(a); b.as(WOOD).pipe(0x5f5a34, [[c * .2, .5, s * .2, .012], [c * r, .86 + i % 3 * .07, s * r, .01], [c * r * 1.45, .74, s * r * 1.45, .007], [c * r * 1.75, .5, s * r * 1.75, .004]], { n: 4, sub: 4 }); for (let e = 0; e < 5; e++) { const k = 1 + e * .17, y = [.88, .83, .75, .64, .52][e] + i % 3 * .05 * (1 - e / 5); b.frond(0x3a5f2b, 0x80a34a, c * r * k, y, s * r * k, -a * 57.3 + (e % 2 ? 70 : -70), { len: .17, w: .055, lift: 20, droop: 50, n: 2, fold: .25, teeth: .4 }); } }
    berries(b, far, 'blackberry', [[0, .62, 0, .4], [.4, .5, .12, .3], [-.36, .52, -.16, .32], [.06, .44, .42, .29], [-.12, .46, -.42, .28]], [0x3a5f2b, 0x45692f, 0x2f5124], [0x6d9440, 0x80a34a, 0x58813a], .17);
  },  leaf(b, far) { for (let i = 0; i < (far ? 8 : 20); i++) b.frond([0x4f8b2f, 0x5d9a36, 0x447d2b][i % 3], [0x9bd05a, 0x86c04b, 0xaedb6c][i * 5 % 3], 0, .03, 0, i * 137.5, { len: .75 + i % 4 * .16, w: .17, lift: 72 - i % 4 * 12, droop: 80, n: far ? 3 : 6, fold: .4, round: .55 }); if (!far) for (let i = 0; i < 4; i++) b.as(SKIN).ico(i % 2 ? 0xf5d45e : 0xf0f0e2, .04, 1, 0, Math.cos(i * 1.6) * .3, .43 + i % 2 * .05, Math.sin(i * 1.6) * .3); },
  melon(b, far) {
    const big = (x, z, r, a) => { b.as(SKIN); b.tint = (p, n, q) => { const u = Math.atan2(p.z - z, p.x - x) * 5 + n3(p.x * 9, p.y * 9, p.z * 9) * 2.4; if (Math.sin(u) > .25) q.lerp(col.set(0x1d4a1f), .8); }; b.ico(0x7cb55a, r, 3, 0, x, r * .82, z, 0, a, 0, 1.18, .92, 1, 0); b.tint = null; };
    big(0, .05, .25, 20); big(.42, -.2, .19, 70); big(-.32, -.3, .16, 0); b.as(LEAF); for (let i = 0; i < (far ? 5 : 11); i++) { const a = i * 2.4, r = .3 + i % 4 * .16; b.pipe(0x5f8a35, [[0, .04, 0, .012], [Math.cos(a) * r * .6, .1, Math.sin(a) * r * .6, .01], [Math.cos(a) * r, .05, Math.sin(a) * r, .008]], { n: 4, sub: 2 }); b.frond(0x4d8a34, 0x7bb04c, Math.cos(a) * r, .06, Math.sin(a) * r, i * 80, { len: .34, w: .18, lift: 45, droop: 50, n: 3, fold: .2 }); }
  },
  barrel(b, far) { // staves that bulge in the middle, iron hoops, a lid
    const prof = [[0, .0, 0, .335], [0, .18, 0, .39], [0, .49, 0, .425], [0, .8, 0, .39], [0, .98, 0, .335]].map(([x, y, z, r]) => [x, y, z, r, r]); b.as(WOOD);
    b.tint = (p, n, q) => { const u = Math.atan2(p.z, p.x) / 6.28319 * 16, f = Math.abs(u - Math.round(u)); if (Math.hypot(p.x, p.z) > .3) q.multiplyScalar(f > .42 ? .45 : .88 + .24 * n3(Math.round(u) * 3.1, 1, 2)); };
    b.tube(0xa87745, prof, { n: far ? 12 : 64, sub: far ? 1 : 4 }); b.tint = null; b.cyl(0x8c5f35, .3, .3, .03, 20, 0, .965, 0); if (!far) for (const x of [-.18, -.06, .06, .18]) b.box(0x55371f, .008, .012, .54, x, .982, 0);
    b.as(IRON); for (const [y, r] of [[.1, .375], [.3, .418], [.68, .418], [.88, .375]]) b.tube(0x555f66, [[0, y - .035, 0, r, r], [0, y - .03, 0, r + .016, r + .016], [0, y + .03, 0, r + .016, r + .016], [0, y + .035, 0, r, r]], { n: far ? 12 : 32, sub: 1 });
  },
  crate(b, far) {
    const W = .74, H = .66; b.as(WOOD).round(0x6f4c2b, W - .06, H - .05, W - .06, .01, 0, H / 2, 0);
    for (const a of [0, 90, 180, 270]) { const s = Math.sin(rad(a)), c = Math.cos(rad(a)), q = new Build(a + 3); q.as(WOOD); for (let i = 0; i < 4; i++) q.box([0xb98a52, 0xa97a45, 0xc09358, 0xb08048][(i + a / 90) % 4], W - .05, H / 4 - .012, .03, 0, H / 4 * (i + .5), W / 2 - .03); for (const x of [-1, 1]) q.box(0x8a6238, .1, H, .04, x * (W / 2 - .05), H / 2, W / 2 - .005); q.box(0x8a6238, .09, W * .98, .032, 0, H / 2, W / 2 - .008, 0, 0, 52); if (!far) for (const x of [-1, 1]) for (const y of [.06, H - .06]) q.as(IRON).cyl(0x4b5358, .014, .014, .05, 6, x * (W / 2 - .05), y, W / 2, 90); b.merge(q, (x, y, z) => [x * c + z * s, y, -x * s + z * c]); }
    for (let i = 0; i < 5; i++) b.box([0xb98a52, 0xc79a5f][i % 2], W, .035, W / 5 - .01, 0, H + .01, -W / 2 + W / 5 * (i + .5)); b.as(IRON).box(0x565f66, .12, .1, .03, 0, H - .05, W / 2 + .02); b.as(GRIT).box(0xb8433a, .22, .14, .012, .12, H * .5, W / 2 + .018, 0, 0, 12);
  },
  drum(b, far) { oilDrum(b, far, 0x5c2a22, 0); }, drum1(b, far) { oilDrum(b, far, 0x2a3f52, 1); }, drum2(b, far) { oilDrum(b, far, 0x484d35, 2); },
  roadsign(b, far) { roadSign(b, far, 0); }, roadsign1(b, far) { roadSign(b, far, 1); }, roadsign2(b, far) { roadSign(b, far, 2); }, roadsign3(b, far) { roadSign(b, far, 3); },
  bow_part(b, far) { hull(b, far, 5, z => [1.55 * Math.sqrt(Math.max(0, (z + 1.95) / 3.8)) + .04, 2.15 - .12 * z], [[-1.9, 2.1], [1.9, 0]], 12, () => { b.pipe(0x6a4b2f, [[0, .1, -1.75, .13], [0, 1.4, -2.05, .12], [0, 2.5, -2.2, .1]], { n: 8, sub: 3 }); b.pipe(0x7b5a39, [[0, 2.1, -1.7, .09], [.1, 2.7, -3.3, .05]], { n: 7, sub: 1 }); }); },
  stern_part(b, far) {
    hull(b, far, 9, z => [1.55 + .12 * Math.min(z, 0), 2.3 + .22 * z], [[-1.9, 0], [1.9, 1]], -9, () => {
      for (let i = 0; i < 7; i++) b.box(i % 2 ? 0x7d5c3b : 0x8b6844, 2.9 - (6 - i) * .3, .3, .09, 0, .35 + i * .33, 1.92, 0, 0, (b.r() - .5) * 2); for (let i = 0; i < 7; i++) if (i !== 2) b.box([0x8f6d48, 0x7f5e3c, 0x9a7750][i % 3], 2.65, .06, .27, 0, 1.55, .05 + i * .29, 0, (b.r() - .5) * 4);
      for (const x of [-1.3, -.45, .45, 1.3]) b.box(0x6d4e30, .11, .85, .11, x, 2.95, 1.85, 0, 0, (b.r() - .5) * 8); b.box(0x8b6844, 2.75, .1, .14, 0, 3.36, 1.85, 0, 0, 2);
      b.box(0x6d4e30, .12, 2.3, .34, 0, 1.0, 2.1); b.as(IRON); for (const y of [.35, 1.05, 1.75]) b.box(0x4b5358, .16, .07, .42, 0, y, 2.06); b.as(WOOD); // the rudder on its hinges
    });
  },
};
function hull(b, far, seed, size, ends, roll, more) { // the broken side of a wooden ship: ribs and what is left of the planks
  const r = rng(seed), S = far ? 4 : 7, Z = i => -1.9 + 3.8 * i / (S - 1), q = new Build(seed); q.as(WOOD); q.tint = shade(0, 1.2, .62);
  const at = (z, a) => { const [W, H] = size(z); return [W * Math.sin(a * 1.5) ** .75, H * (1 - Math.cos(a * 1.5))]; };
  for (const s of [-1, 1]) {
    for (let i = 0; i < S; i++) { const z = Z(i), top = .8 + r() * .42, P = []; for (let k = 0; k <= 5; k++) { const [x, y] = at(z, k / 5 * top); P.push([s * x * .95, y, z, .075 - k * .006]); } q.pipe(0x5f4329, P, { n: 6, sub: 2 }); }
    const R = far ? 5 : 8; for (let i = 0; i < S - 1; i++) for (let j = 0; j < R; j++) { if (r() < .06 + (j / R) ** 2 * .5) continue; const a = (j + .5) / R, p0 = at(Z(i), a), p1 = at(Z(i + 1), a), l0 = at(Z(i), a - .4 / R), l1 = at(Z(i), a + .4 / R), w = Math.hypot(l1[0] - l0[0], l1[1] - l0[1]) * 1.12; plank(q, [0x8b6844, 0x7d5c3b, 0x977550, 0x84633f][Math.floor(r() * 4)], [s * p0[0], p0[1], Z(i) - .04], [s * p1[0], p1[1], Z(i + 1) + .04], Math.max(.1, w), .055, s * Math.atan2(l1[1] - l0[1], l1[0] - l0[0]) * 57.3); }
  }
  q.pipe(0x553b24, [[0, 0, -1.9, .13], [0, -.03, 0, .13], [0, 0, 1.9, .13]], { n: 7, sub: 1 }); more();
  b.merge(q); const c = Math.cos(rad(roll)), s = Math.sin(rad(roll)); const t = new Build(); t.merge(b, (x, y, z, n) => [x * c - y * s, x * s + y * c - (n ? 0 : .28), z]); b.p = t.p; b.n = t.n;
}
// ---------------------------------------------------------------- rubbish by the roads, nothing anyone can pick up
const CARD = 0xa67a4a, LITTER = {
  box(b) { b.as(HIDE); for (const s of [-1, 1]) { b.box(CARD, .42, .3, .008, 0, .15, s * .17).box(0x9a6f42, .008, .3, .34, s * .21, .15, 0); b.box(0xae8556, .42, .17, .006, 0, .3 + .085 * Math.cos(1.9 + s * .2), s * (.17 + .085 * Math.sin(1.9 + s * .2)), s * (109 + s * 11)); b.box(0xa27648, .006, .14, .34, s * (.21 + .07 * Math.sin(2.2)), .3 + .07 * Math.cos(2.2), 0, 0, 0, -s * 126); }
    b.box(0x8e6639, .42, .008, .34, 0, .004, 0); b.as(SKIN).box(0xc9bc93, .05, .3, .01, 0, .15, .176); b.as(null); },
  box2(b) { b.as(HIDE).round(CARD, .44, .15, .33, .012, 0, .075, 0, 0, 0, 0, 1, 1, 1, .12).round(0x9c7043, .3, .1, .26, .01, .18, .05, .3, 4, 37, 6); b.as(SKIN).box(0xc4b78e, .44, .004, .055, 0, .152, 0); b.box(0x2c2a27, .1, .002, .06, -.1, .153, .09).box(0x2c2a27, .06, .002, .03, .08, .153, -.1); b.as(null); }, // a squashed box with its tape, and a smaller one fallen against it
  card(b) { b.as(HIDE).box(CARD, .36, .008, .52, -.18, .006, 0, 0, 0, -2).box(0x9a6d40, .36, .008, .5, .18, .012, .01, 0, 4, 3).box(0x7f5a33, .012, .009, .52, 0, .012, 0); b.as(null); }, // a box trodden flat
  bottle(b) { bottle(b, 0x2f5a2a, 0); bottle(b, 0x5a3412, 1, .22, .14, 70); },
  bottle2(b) { bottle(b, 0x6e8a6a, 0); b.as(IRON).cyl(0x4a3018, .034, .036, .1, 12, .2, .05, -.1).cyl(0x4a3018, .022, .034, .03, 12, .2, .115, -.1); b.as(null); }, // and one standing, its neck broken off
  glass(b) { b.as(IRON); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = .05 + (i * 37 % 10) / 50; b.ico(i % 3 ? 0x3f6a39 : 0x8fa69a, .02 + (i % 4) * .009, 1, .3, Math.cos(a) * d, .004, Math.sin(a) * d, 0, i * 40, 0, 1, .18, 1); } b.cyl(0x3f6a39, .034, .034, .035, 12, -.12, .012, .06, 90, 0, 30); b.as(null); }, // a bottle smashed on the ground
  can(b) { b.as(IRON); for (const [x, z, a, c] of [[0, 0, 0, 0xa8322a], [.14, .1, 70, 0x3d5d8c], [-.1, .15, 20, 0x7a5a3a]]) { b.cyl(0x9ea3a6, .032, .032, .11, 14, x, .021, z, 0, a, 90, .65, 1, 1).cyl(c, .0325, .0325, .06, 14, x, .021, z, 0, a, 90, .65, 1, 1); } b.as(null); }, // crushed cans, one rusting
  tyre(b) { b.as(ROCK).ring(0x252322, .29, .1, 0, .1, 0, 90, 0, 0, 1, 1, 1.25).cyl(0x3a3634, .2, .2, .03, 20, 0, .03, 0); b.as(IRON).cyl(0x6b4a30, .16, .16, .04, 16, 0, .05, 0); b.as(null); }, // an old tyre lying flat, its rusty rim still in it
  bag(b) { b.as(SKIN).ico(0xd8d9cf, .13, 2, .35, 0, .055, 0, 0, 0, 0, 1, .45, 1.15).ico(0xc9cabf, .07, 2, .3, .12, .04, .1, 0, 0, 0, 1, .5, 1); b.ring(0xd8d9cf, .035, .008, -.02, .1, -.13, 20, 0, 0); b.as(null); }, // a plastic bag caught on the ground
  bag2(b) { b.as(SKIN).ico(0x35557d, .15, 2, .3, 0, .06, 0, 0, 0, 0, 1, .42, 1.2); b.ring(0x35557d, .04, .009, .02, .1, .16, -25, 0, 0); b.as(null); },
  paper(b) { b.as(SKIN); for (const [x, z, a, y] of [[0, 0, 0, .004], [.12, .08, 28, .008], [-.18, .14, -15, .006]]) { b.box(0xcdc8b8, .34, .003, .26, x, y, z, 0, a, 0); for (let r = 0; r < 4; r++) b.box(0x6f6b62, .26, .002, .018, x + Math.sin(a / 57.3) * (r * .05 - .08), y + .002, z + Math.cos(a / 57.3) * (r * .05 - .08), 0, a, 0); } b.as(null); }, // old newspaper pages
  jerry(b) { b.as(IRON); b.tint = (p, n, q) => { if (n3(p.x * 9, p.y * 9, p.z * 9) > .6) q.lerp(col.set(0x6b3a22), .8); }; b.round(0x4d5a36, .46, .16, .33, .025, 0, .08, 0); for (const x of [-.14, -.04]) b.box(0x4d5a36, .03, .03, .24, x - .2, .08, 0); b.cyl(0x3a3f2b, .02, .025, .06, 10, -.26, .08, .11, 0, 0, 90); b.tint = null; b.as(null); }, // a rusty jerrycan on its side
};
function bottle(b, c, k, x = 0, z = 0, a = 0) { const s = Math.sin(a / 57.3), q = Math.cos(a / 57.3), P = d => [x - q * d, .035, z + s * d]; b.as(IRON).cyl(c, .035, .035, .19, 14, ...P(0), 0, a, 90).cyl(c, .035, .013, .05, 14, ...P(-.12), 0, a, 90).cyl(c, .013, .013, .06, 10, ...P(-.175), 0, a, 90).cyl(k ? 0x9b7a36 : c, .016, .016, .012, 10, ...P(-.205), 0, a, 90); b.as(null); } // lying on its side, its neck to one end
export const litterGeo = k => once('litter' + k, () => { const b = new Build(k.length * 7 + 5); LITTER[k](b); return b.geo(); });
// ---------------------------------------------------------------- seaweed on the bottom of the shallows, swaying with the water (the sway is in the material)
const WEEDS = {
  kelp(b) { for (let i = 0; i < 6; i++) b.frond(i % 2 ? 0x3b4a1d : 0x4a5222, 0x8a8a34, Math.cos(i * 2.4) * .07, 0, Math.sin(i * 2.4) * .07, i * 61, { len: 1.5 + (i % 3) * .3, w: .12, lift: 84 - (i % 3) * 5, droop: 12, n: 7, fold: .12, round: .3, teeth: 0 }); }, // long brown-green ribbons
  weed(b) { for (let i = 0; i < 11; i++) b.frond(i % 2 ? 0x2c5520 : 0x416628, 0x86a84c, Math.cos(i * 1.9) * .05, 0, Math.sin(i * 1.9) * .05, i * 33, { len: .32 + (i % 4) * .07, w: .045, lift: 66 + (i % 3) * 8, droop: 35, n: 4, fold: .2, round: .4, teeth: 0 }); }, // a tuft of sea grass
};
export const weedGeo = k => once('weed' + k, () => { const b = new Build(k.length * 11 + 3); WEEDS[k](b); return b.geo(); });

export const nodeGeo = (t, far = false) => once(`n${t}${far}`, () => { const b = new Build(t.length * 13 + 3); if (t.endsWith('_part')) b.as(WOOD); NODE[t](b, far); return b.geo(); });
export const leafy = t => ['oak', 'pine', 'palm', 'berry', 'blueberry', 'blackberry'].includes(t);
// The pieces a rock or a vein of ore breaks into. k: which of them; the last ones are the ore itself
export const CHUNKS = 6, chunkGeo = (t, k) => once(`chunk${t}${k}`, () => { const b = new Build(k + 5, 1.5), ore = { iron: [0xb9602f, 0xcc7d48], sulfur: [0xf2cf20, 0xfbe24e] }[t], c = { stone: [0xaeb1ae, 0x9a9e9d, 0xbab9b2], iron: [0x585254, 0x4c4749, 0x625a5a], sulfur: [0x6b6053, 0x5d5449, 0x766a5a] }[t][k % 3]; b.as(ROCK); if (ore && k > 3) b.rock(ore[k % 2], .62, 2, k + 40, 0, 0, 0, k * 50, 1.2, .9, 1); else { b.rock(c, 1, 3, k * 7 + 90, 0, 0, 0, k * 40, [1.15, .9, 1.25, 1, 1.3, .85][k], [.8, 1, .65, .95, .7, .9][k], [.9, 1.1, .85, 1, .75, 1.2][k]); if (ore) for (let i = 0; i < 2; i++) b.rock(ore[i], .3, 1, k * 3 + i + 60, Math.cos(i * 2.6 + k) * .72, .25 - i * .4, Math.sin(i * 2.6 + k) * .72, i * 70, 1.2, .9, 1); } return b.geo(); });
export const nodeMat = t => leafy(t) ? TREE : t === 'roadsign' ? METAL : ['stone', 'iron', 'sulfur', 'barrel', 'crate', 'drum', 'bow_part', 'stern_part'].includes(t) ? MAT : PLANT;

// what a felled tree leaves behind
export const stumpGeo = t => once('s' + t, () => {
  const b = new Build(5), [r, c] = { palm: [.31, 0x9a7d55], pine: [.36, 0x6b4a32], oak: [.46, 0x77583a] }[t]; b.as(t === 'palm' ? WOOD : BARK);
  b.pipe(c, [[0, -.4, 0, r * 1.45], [0, .04, 0, r * 1.12], [0, .42, 0, r]], { n: 14, sub: 3 }); b.as(WOOD);
  b.tint = (p, n, q) => { const d = Math.hypot(p.x, p.z); if (n.y > .5) q.multiplyScalar(.85 + .18 * Math.sin(d * 90)); }; b.put(new THREE.CylinderGeometry(r * .93, r * .98, .07, 18, 1), 0xd9b781, 0, .43, 0, 4, 0, 3); b.tint = null;
  for (let i = 0; i < 7; i++) { const a = i * .9 + .2; b.put(new THREE.ConeGeometry(.05, .14 + i % 3 * .09, 4), 0xc9a266, Math.cos(a) * r * .72, .5, Math.sin(a) * r * .72, Math.sin(a) * 8, 0, -Math.cos(a) * 8); } for (let i = 0; i < 5; i++) { const a = i * 1.26; b.pipe(c, [[Math.cos(a) * r * .8, .14, Math.sin(a) * r * .8, .1], [Math.cos(a) * r * 1.7, -.1, Math.sin(a) * r * 1.7, .06], [Math.cos(a) * r * 2.3, -.3, Math.sin(a) * r * 2.3, .02]], { n: 6, sub: 2 }); }
  return b.geo();
});
export const pebbleGeo = k => once('pebble' + k, () => { // small things on the ground: stones, or shells and a starfish
  const b = new Build(60 + k); if (!k) { b.as(ROCK); for (const [x, z, r, c] of [[0, 0, .085, 0x8f9290], [.16, .07, .05, 0xa39d90], [-.11, .13, .04, 0x7b7f7e], [.05, -.16, .06, 0x9a958a]]) b.rock(c, r, 1, Math.round(r * 900), x, r * .25, z, r * 900, 1.2, .62, 1); }
  else { b.as(SKIN); for (const [x, z, a] of [[0, 0, 0], [.3, .16, 130]]) { const q = rad(a); for (let i = 0; i < 7; i++) { const t = q + (i - 3) * .26; b.pipe(i % 2 ? 0xf3dcc4 : 0xe6b79c, [[x, .02, z, .012], [x + Math.cos(t) * .05, .036, z + Math.sin(t) * .05, .014], [x + Math.cos(t) * .09, .018, z + Math.sin(t) * .09, .01]], { n: 5, sub: 1 }); } } for (let i = 0; i < 5; i++) { const t = i * 1.2566; b.pipe(0xd9703f, [[-.28, .022, .1, .026], [-.28 + Math.cos(t) * .06, .02, .1 + Math.sin(t) * .06, .019], [-.28 + Math.cos(t) * .11, .012, .1 + Math.sin(t) * .11, .006]], { n: 6, sub: 1 }); } }
  return b.geo();
});
export const fernGeo = () => once('fern', () => { const b = new Build(71); for (let i = 0; i < 9; i++) b.frond([0x3d6f30, 0x487c38, 0x346228][i % 3], [0x7fae55, 0x6f9f4a, 0x8cba60][i * 2 % 3], 0, .02, 0, i * 137.5, { len: .62 + i % 3 * .12, w: .12, lift: 62 - i % 3 * 14, droop: 78, n: 6, fold: .3, round: .5 }); return b.geo(); });

// ---------------------------------------------------------------- places
const STONES = [0xb3ab97, 0xa69e8b, 0xbdb5a1, 0x9c9583];
function column(b, x, z, h, i, full) { // drums of a fluted column
  b.as(ROCK).round(0xa79f8c, 1.16, .22, 1.16, .04, x, .1, z); let y = .2; const R = k => .43 - k * .02, n = Math.ceil((h - .3) / .62);
  for (let k = 0; k < n; k++) { const H = Math.min(.62, h - .1 - y), end = k === n - 1 && !full; if (H < .12) break; const P = [], M = 40; for (const [yy, f] of [[0, .96], [.03, 1], [H - .03, 1], [H, .96]]) P.push([yy, f]);
    const g = new THREE.CylinderGeometry(R(k), R(k), H, M, 3), a = g.attributes.position.array; for (let j = 0; j < a.length; j += 3) { const t = Math.atan2(a[j + 2], a[j]), d = Math.hypot(a[j], a[j + 2]); if (d > .05) { const f = 1 - .055 * Math.abs(Math.cos(t * 10)); a[j] *= f; a[j + 2] *= f; } if (end && a[j + 1] > H * .4) a[j + 1] -= n3(a[j] * 4 + i, 2, a[j + 2] * 4) * .34; } b.put(weld(g, 50), STONES[(k + i) % 4], x + (b.r() - .5) * .03, y + H / 2, z + (b.r() - .5) * .03, 0, b.r() * 40, 0); y += H; }
  if (full) { b.tube(0xb0a893, [[x, y, z, .42, .42], [x, y + .16, z, .6, .6]], { n: 22, sub: 2 }); b.round(0xa79f8c, 1.28, .2, 1.28, .03, x, y + .25, z); }
}
const SITE = {
  dock(b, v, g, sea, s) { // weathered planks on piles, a rope along both sides and a wider place in the middle
    const w = DOCK.w, L = s.L, W = [0x8d7f6c, 0x7c6d5a, 0x988974, 0x84745f, 0x6f6252]; b.as(WOOD);
    const lay = (x0, x1, z0, z1) => { for (let x = x0; x < x1 - .1; x += .3) { if (b.r() < .025) continue; const e = (b.r() - .5) * .16; b.put(new THREE.BoxGeometry(.272, .055, z1 - z0 + e), W[Math.floor(b.r() * 5)], x + .15, -.03 + (b.r() - .5) * .014, (z0 + z1) / 2 + (b.r() - .5) * .06, (b.r() - .5) * .5, (b.r() - .5) * 1.4, (b.r() - .5) * 1.6); } };
    lay(-L, L, -w, w); lay(-4, 4, w + .02, w + 3); for (const z of [-w + .25, 0, w - .25, w + 2.7]) { const l = z > w ? 4 : L; for (let x = -l; x < l - .1; x += 5) b.put(new THREE.BoxGeometry(Math.min(5, l - x) + .1, .18, .13), 0x5d4c3a, x + Math.min(5, l - x) / 2, -.16, z); }
    const rope = (x0, z0, x1, z1) => b.as(FUR).pipe(0xb29a6c, [[x0, .84, z0, .022], [(x0 * 3 + x1) / 4, .66, (z0 * 3 + z1) / 4, .022], [(x0 + x1) / 2, .6, (z0 + z1) / 2, .022], [(x0 + x1 * 3) / 4, .66, (z0 + z1 * 3) / 4, .022], [x1, .84, z1, .022]], { n: 5, sub: 2 }).as(WOOD);
    const pile = (x, z) => { const t = (b.r() - .5) * .06; b.tint = (p, n, q) => { const y = p.y - sea; if (y < .35) q.lerp(col.set(0x2f3a2a), Math.min(.8, (.35 - y) * 1.6)); }; b.pipe(0x6b5b48, [[x + t, Math.min(-3, g(x, z) - .8), z, .16], [x, -.2, z, .14], [x, .93, z, .125]], { n: 9, sub: 2 }); b.tint = null; for (let i = 0; i < 3; i++) b.as(FUR).ring(0xb29a6c, .135, .02, x, .8 + i * .036, z, 90).as(WOOD); };
    for (const z of [-w + .06, w - .06]) { let last = null; for (let x = -L + 3; x < L - 1; x += 5) { if (z > 0 && Math.abs(x) <= 4) { last = null; continue; } pile(x, z); if (last !== null) rope(last, z, x, z); last = x; } } for (const x of [-3.9, 3.9]) pile(x, w + 2.9); rope(-3.9, w + 2.9, 3.9, w + 2.9);
    for (let x = -L + 5.5; x < L - 3; x += 10) for (const k of [-1, 1]) plank(b, 0x5d4c3a, [x, -.25, -w * k * .9], [x, Math.max(-2.6, g(x, 0) + .2), w * k * .9], .1, .05); // braces
  },
  ruin(b, v) {
    const R = RUINS[v], [x0, z0, x1, z1, fy] = R.floor; b.as(ROCK); b.tint = moss(.7, 0x7a9144, .7); const nx = Math.round((x1 - x0) / 1.3), nz = Math.round((z1 - z0) / 1.3), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.round(STONES[(i * 3 + j * 5) % 4], w - .03, .5, d - .03, .04, x0 + w * (i + .5), fy - .25 - b.r() * .05, z0 + d * (j + .5), (b.r() - .5) * 1.5, 0, (b.r() - .5) * 1.5);
    b.round(0x8f8876, x1 - x0 + .7, .3, z1 - z0 + .7, .05, 0, fy - .38, 0); b.round(0x857e6d, x1 - x0 + 1.2, 2.4, z1 - z0 + 1.2, .06, 0, fy - 1.6, 0);
    for (const [a, c, e, f, h] of R.walls) { const along = e - a > f - c, len = along ? e - a : f - c, t = along ? f - c : e - a, rows = Math.round(h / .46), rh = h / rows; for (let r = 0; r < rows; r++) { let p = r % 2 ? -.45 : 0; while (p < len) { const q = .9 + b.r() * .25, s = Math.max(0, p), g = Math.min(len, p + q); p += q; if (g - s < .12 || (r === rows - 1 && b.r() < .45)) continue; const m = (s + g) / 2, X = along ? a + m : a + t / 2, Z = along ? c + t / 2 : c + m; b.round(STONES[Math.floor(b.r() * 4)], along ? g - s - .02 : t - .02 + b.r() * .05, rh - .02, along ? t - .02 + b.r() * .05 : g - s - .02, .045, X, fy + rh * (r + .5), Z); } } }
    R.cols.forEach(([x, z, h], i) => column(b, x, z, h, i, h > 4.7));
    for (const [x, z, l] of R.fallen) { const n = Math.round(l / .72); for (let i = 0; i < n; i++) b.put(weld(new THREE.CylinderGeometry(.42, .42, l / n - .05, 26), 50), STONES[i % 4], x - l / 2 + l / n * (i + .5), .4, z + (b.r() - .5) * .12, 0, (b.r() - .5) * 9, 90); }
    for (let i = 0; i < 12; i++) { const a = b.r() * 6.28, q = R.R * (.55 + b.r() * .4), s = .18 + b.r() * .3; b.round(STONES[i % 4], s * 1.6, s, s * 1.2, .05, Math.cos(a) * q, s * .3, Math.sin(a) * q, b.r() * 24, b.r() * 180, b.r() * 24); } b.tint = null;
    for (let i = 0; i < 8; i++) { const [a, c, e, f, h] = R.walls[i % R.walls.length], along = e - a > f - c, u = b.r(), X = along ? a + (e - a) * u : e + .06, Z = along ? f + .06 : c + (f - c) * u; for (let k = 0; k < 7; k++) b.frond(0x4c7a2e, 0x83b04b, X + (along ? (b.r() - .5) * .8 : 0), fy + h * (.95 - k * .12), Z + (along ? 0 : (b.r() - .5) * .8), along ? 270 + b.r() * 40 : b.r() * 40, { len: .45, w: .15, lift: 10, droop: 95, n: 3 }); }
  },
  wreck(b, v, g, sea) { // what the waves tore off. g(x, z) is the ground there, so every piece lies on it. sea: the height of the water
    const dry = (x, z) => g(x, z) > sea - .35, rest = (x0, z0, x1, z1, r) => { // a stiff thing from one point to the other, resting on the highest bump between them
      const a = g(x0, z0), c = g(x1, z1); let up = 0; for (let i = 1; i < 12; i++) { const k = i / 12; up = Math.max(up, g(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k) - a - (c - a) * k); } return [a + up + r, c + up + r]; };
    const mast = (c, x0, z0, x1, z1, r0, r1) => { const [a, e] = rest(x0, z0, x1, z1, r0 * .55); b.pipe(c, [[x0, a, z0, r0], [(x0 + x1) / 2, (a + e) / 2, (z0 + z1) / 2, (r0 + r1) / 2], [x1, e, z1, r1]], { n: 10, sub: 3 }); };
    b.as(WOOD); mast(0x765638, 3.1, -1.4, -2.6, 2.4, .17, .1); if (dry(-4.3, 1)) mast(0x6d4e30, -3.2, .2, -4.6, 2.2, .08, .06);
    for (let i = 0; i < 17; i++) { const a = i * 2.4 + v, r = 2.7 + i % 5 * .85, x = Math.cos(a) * r, z = Math.sin(a) * r * 1.2, l = (.9 + i % 4 * .35) / 2, t = i * .87 + v, dx = Math.sin(t) * l, dz = Math.cos(t) * l; if (Math.min(g(x, z), g(x + dx, z + dz), g(x - dx, z - dz)) < sea + .06) continue; const [p, q] = rest(x - dx, z - dz, x + dx, z + dz, .012); plank(b, [0x8b6844, 0x7d5c3b, 0x977550][i % 3], [x - dx, p, z - dz], [x + dx, q, z + dz], .2, .05, (b.r() - .5) * 8); }
    const line = (c, P, r) => b.pipe(c, P.map(([x, z]) => [x, g(x, z) + r * .7, z, r]), { n: 6, sub: 5 }); b.as(FUR); if (dry(2.4, 3.2)) line(0xb8985c, [[1.2, 1.1], [1.6, 1.7], [2.3, 1.9], [2.1, 2.7], [2.9, 3], [3.2, 3.6]], .03); if (dry(2.7, -2.4)) for (let i = 0; i < 3; i++) b.ring(0xb8955a, .24 - i * .02, .03, 2.7, g(2.7, -2.4) + .03 + i * .045, -2.4, 90);
    if (dry(-2.6, -2.6)) { const y = g(-2.6, -2.6), X = u => -2.6 + u * .8, Z = u => -2.6 + u * .6, at = (u, w) => { const x = X(u) - w * .6, z = Z(u) + w * .8; return [x, g(x, z) + .06, z]; }; b.as(IRON); b.tint = (p, n, q) => { if (n3(p.x * 9, p.y * 9, p.z * 9) > .5) q.lerp(col.set(0x7a4326), .7); }; // a rusty anchor, half sunk into the sand
      b.pipe(0x4b4f52, [[...at(-.75, 0), .04], [...at(.6, 0), .05]], { n: 8, sub: 1 }); b.pipe(0x4b4f52, [[...at(.02, -.52), .01], [...at(.2, -.5), .06], [...at(.46, -.36), .05], [...at(.66, 0), .065], [...at(.46, .36), .05], [...at(.2, .5), .06], [...at(.02, .52), .01]], { n: 8, sub: 4 }); b.pipe(0x5a4634, [[...at(-.55, -.4), .035], [...at(-.55, .4), .035]], { n: 7, sub: 1 }); b.tint = null; }
  },
  car,
  station(b, v) { // years without anybody: cracked concrete, a faded canopy on four posts, rusty pumps, a shop with its windows broken and its roof fallen in, a garage, the tall sign
    const R = rng(91 + v), box = (c, [x0, z0, x1, z1, y0, y1], ...t) => b.box(c, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ...t), B = STATION.box;
    const grime = (p, n, q) => q.multiplyScalar(.6 + .4 * Math.min(1, Math.max(0, p.y / 2.4)) - .16 * Math.max(0, n3(p.x * .9, p.y * 2.2, p.z * .9) - .4) + .06 * n.y);
    b.as(ROCK); b.tint = (p, n, q) => { q.multiplyScalar(.8 + .3 * n3(p.x * .3 + v, 1, p.z * .3)); if (n3(p.x * 1.3, 3, p.z * 1.3) > .7) q.multiplyScalar(.6); };
    for (let x = -14; x < 14; x += 4) for (let z = -11; z < 12; z += 4) { const w = Math.min(4, 14 - x), d = Math.min(4, 12 - z); b.round(R() < .5 ? 0xa29d91 : 0x98938a, w - .05, .3, d - .05, .02, x + w / 2, -.13 + (R() - .5) * .03, z + d / 2, (R() - .5) * .5, 0, (R() - .5) * .5); }
    for (let i = 0; i < 7; i++) b.cyl(0x3a3734, .4 + R() * .7, .4 + R() * .7, .01, 14, -6 + R() * 12, .035, -4 + R() * 5); // oil stains
    b.tint = grime; b.as(IRON); for (const [x, z] of [[-5.5, -5], [5.5, -5], [-5.5, 1], [5.5, 1]]) { b.cyl(0xc4beb0, .2, .2, 4.45, 14, x, 2.2, z); b.round(0x8a857b, .66, .3, .66, .05, x, .15, z); }
    b.as(GRIT); b.round(0xd6d0c2, 15, .4, 9, .06, 0, 4.62, -2); b.box(0x93302a, 15.06, .2, 9.06, 0, 4.55, -2); b.as(IRON); for (const x of [-4, 0, 4]) for (const z of [-4.5, .5]) b.box(0x2a2f31, .9, .05, .4, x, 4.4, z);
    for (const [k, x] of [[0, -3], [1, 3]]) { // the pumps
      b.as(ROCK).round(0xa7a296, 2.8, .22, 1.2, .05, x, .11, -2); b.as(IRON).tint = (p, n, q) => { if (n3(p.x * 6, p.y * 6, p.z * 6) > .62) q.lerp(col.set(0x6e3b22), .7); grime(p, n, q); };
      b.round(k ? 0xa4463b : 0x557789, .8, 1.5, .6, .06, x, .97, -2); b.round(0x2f3133, .86, .14, .66, .04, x, 1.78, -2); for (const z of [-2.31, -1.69]) { b.box(0x1e2628, .52, .32, .01, x, 1.36, z); b.box(0xd9d2bf, .56, .1, .01, x, 1.05, z); }
      b.tint = null; b.as(SKIN).pipe(0x1c1c1b, [[x + .41, 1.15, -2, .025], [x + .62, .6, -2.05, .025], [x + .55, .24, -2.45, .025], [x + .3, .3, -2.95, .025]], { n: 6, sub: 3 }); b.as(IRON).round(0x6f7478, .07, .1, .26, .02, x + .28, .32, -3.05, 30); b.tint = grime;
    }
    b.as(ROCK); for (let i = 0; i < 12; i++) box(0xd2c8b0, B[i]); // walls of painted block
    b.as(GRIT).tint = null; for (let i = 12; i < 15; i++) box(0x5f5a53, B[i]); b.tint = grime; plank(b, 0x5f5a53, [-2, 3.3, 6.2], [-2, .5, 9.7], 3.6, .2, 4); // the roof gave way here
    b.as(ROCK); for (let i = 0; i < 16; i++) b.round([0xbcb3a0, 0x8f8778, 0x5f5a53][i % 3], .2 + R() * .5, .1 + R() * .25, .2 + R() * .5, .04, -3.4 + R() * 3, .1, 6.8 + R() * 3, R() * 30, R() * 90, R() * 30);
    b.as(IRON); for (const [x0, x1] of [[-6.6, -2.2], [.4, 2.8]]) { b.box(0x2b2e30, x1 - x0, .08, .3, (x0 + x1) / 2, 2.27, 4.12); b.box(0x2b2e30, x1 - x0, .08, .3, (x0 + x1) / 2, 1.03, 4.12); for (const x of [x0 + .04, (x0 + x1) / 2, x1 - .04]) b.box(0x2b2e30, .08, 1.3, .3, x, 1.65, 4.12); b.as(SKIN); for (let i = 0; i < 4; i++) { const k = R(); b.box(0x4d5f63, .07 + k * .14, .12 + k * .16, .008, x0 + .15 + R() * (x1 - x0 - .3), 1.13 + k * .05, 4.12, 0, 0, R() * 70 - 35); } b.as(IRON); } // empty window frames, a few shards
    for (const x of [-2.24, -.96]) b.box(0x2b2e30, .08, 2.3, .3, x, 1.15, 4.12); b.as(WOOD).box(0x6d5a45, 1.1, 2.1, .05, -2.1 + Math.cos(1.2) * .55, 1.07, 4.3 + Math.sin(1.2) * .55, 0, -69, 0); // the door hangs open
    b.as(IRON).tint = (p, n, q) => { q.multiplyScalar(.75 + .3 * Math.abs(Math.sin(p.y * 31))); if (n3(p.x * 3, p.y * 3, p.z * 3) > .58) q.lerp(col.set(0x7a4326), .6); }; box(0x7b766c, [3.25, 4.05, 9.25, 4.2, 2.1, 3.4]); b.tint = grime; // the garage door, half down
    b.as(WOOD); box(0x75614c, B[16]); for (let i = 0; i < 4; i++) b.box(0x806a52, 5.4, .05, .6, -3.7, .2 + i * .55, 9.9); for (const x of [-6.35, -1.05]) b.box(0x5f4e3c, .06, 1.9, .6, x, .95, 9.9); box(0x6e5b47, B[18]);
    b.as(IRON); for (let i = 0; i < 9; i++) b.cyl([0xb2402f, 0x3d6c8a, 0xd8b445][i % 3], .05, .05, .14, 8, -6 + R() * 4.8, .3 + Math.floor(R() * 3) * .55 + .07, 9.75); // cans nobody took
    b.as(GRIT); b.round(0xe0d6b8, 6, .75, .14, .03, -2.4, 2.86, 3.86); write(b, 0x9a2a22, 'GAS', .11, -2.4, 2.75, 3.78);
    b.as(IRON); b.cyl(0x8c8a84, .18, .2, 5.6, 12, 11.5, 2.8, -8.6); b.box(0x8c8a84, 2.2, .12, .12, 11.5, 5.5, -8.6); b.round(0xe8e1cf, 2.6, 2.2, .26, .05, 11.5, 6.6, -8.6, 0, 0, 4); b.box(0x93302a, 2.7, .3, .3, 11.5, 7.6, -8.6, 0, 0, 4);
    for (const [z, back] of [[-8.75, false], [-8.45, true]]) { write(b, 0x93302a, 'GAS', .16, 11.5, 6.75, z, back); write(b, 0x2a2b2c, '399', .09, 11.5, 5.85, z, back); }
    b.as(SKIN); for (let i = 0; i < 5; i++) b.ring(0x232221, .3, .11, 8.4 + (i % 2) * .15, .11 + i * .2, 6.4 - (i > 2 ? .4 : 0), 90); b.as(IRON); for (const [x, z, c] of [[8.75, 8.3, 0x2f5c7a], [8.1, 8.95, 0x8a3a2a]]) b.cyl(c, .3, .3, .9, 16, x, .45, z);
    b.tint = null; for (let i = 0; i < 26; i++) { const x = -13 + R() * 26, z = -10.5 + R() * 22; if (x > -8.5 && x < 10 && z > 3.5) continue; b.frond(R() < .5 ? 0x6b7a3a : 0x8a8148, 0xa3a46a, x, .03, z, R() * 360, { len: .3 + R() * .3, w: .06, lift: 50, droop: 40, n: 3, fold: .3 }); } // weeds in the cracks
    b.as(null);
  },
  boulder(b, v) { // grey stone on the island, layered sandstone in the desert
    const d = v > 2, k = v % 3; b.as(ROCK).tint = d ? (p, n, q) => q.multiplyScalar(.8 + .14 * Math.max(0, n.y) + .14 * Math.sin(p.y * 8 + n3(p.x * 1.5, p.y * .5, p.z * 1.5) * 4)) : moss(.62, 0x6c8a3e, .7);
    b.rock(d ? [0xc0895a, 0xb57f50, 0xc99766][k] : [0x9a9992, 0x908f8a, 0xa39f94][k], 1.12, 7, 31 + v * 4, 0, 0, 0, 0, 1, [1, 1.12, .9][k], 1); b.rock(d ? 0xb07a4e : 0x8f8e88, .5, 4, 50 + v, .95, -.15, .55); b.rock(d ? 0xbd8a5d : 0x9d9b92, .36, 3, 53 + v, -.9, -.1, -.6); b.tint = null; },
};
const MATS = { dock: PLANT, cave: CRAG, ruin: PLANT, wreck: PLANT, car: METAL, boulder: MAT, station: METAL };
export const siteKind = s => s.t + (s.t === 'cave' ? s.den : s.t === 'ruin' ? s.v % 3 : s.t === 'car' ? s.v % 4 : s.t === 'boulder' || s.t === 'wreck' ? s.v : 0);
export const siteGeo = (s, h, far) => once('site' + siteKind(s) + (far ? 'far' : ''), () => { const b = new Build(s.t.length + 40, s.t === 'boulder' ? 1.6 : 1); if (s.t === 'car') car(b, s.v % 4, far); else SITE[s.t](b, s.t === 'ruin' ? s.v % 3 : s.t === 'car' ? s.v % 4 : s.v, (x, z) => h(s.x + x * Math.cos(s.rot) + z * Math.sin(s.rot), s.z - x * Math.sin(s.rot) + z * Math.cos(s.rot)) - s.y, -s.y, s); return b.geo(); });
export const siteMat = s => MATS[s.t];

// ---------------------------------------------------------------- caves: a few workers carve them while the menu is open (carver.js)
const DUG = new Map(), QUEUE = []; let crew = null;
const own = job => import('./carver.js').then(m => job.done(m.carve(job.k))); // without workers the game does it itself
const next = w => { const job = QUEUE.shift(); if (!job) { w.terminate(); return; } w.job = job; w.postMessage(job.k); };
const hire = () => { const w = new Worker(new URL('./carver.js', import.meta.url), { type: 'module' }); w.onmessage = e => { w.job.done(e.data); next(w); }; w.onerror = e => { e.preventDefault?.(); w.terminate(); if (w.job) own(w.job); while (QUEUE.length) own(QUEUE.shift()); }; return w; };
export const caveGeo = k => DUG.get(k) ?? DUG.set(k, new Promise(done => { QUEUE.push({ k, done }); crew ??= Promise.resolve().then(() => { QUEUE.sort((a, b) => CAVES[b.k].R - CAVES[a.k].R); const n = Math.min(QUEUE.length, Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1))); try { for (let i = 0; i < n; i++) next(hire()); } catch { while (QUEUE.length) own(QUEUE.shift()); } crew = null; }); }).then(dress)).get(k);
function dress(o) { // the rock itself, and on it icicles of stone, loose stones and creepers
  const c = CAVES[o.k], b = new Build(44), hues = [0x97938a, 0xc09468, 0x4a4b4e, 0xc9c6bb], hue = hues[c.hue], dim = k => (p, n, q) => q.multiplyScalar(k), green = moss(.55, 0x66853a, .7); b.as(ROCK);
  for (const [x, y, z, h, l] of o.drops) { b.tint = dim(.9 * (.2 + .8 * l)); b.pipe(hue, [[x, y + .35, z, .15 + h * .1], [x + .03, y - h * .4, z, .05 + h * .035], [x, y - h, z, .012]], { n: 8, sub: 3 }); }
  o.stones.forEach(([x, z, r, l], i) => { b.tint = l < 0 ? green : dim(l); b.rock(hue, r, 2, i + 70, x, r * .3, z, i * 50, 1.2, .75, 1); }); b.tint = null;
  o.vines.forEach(([x, y, z, l], i) => { b.as(LEAF).pipe(0x4f6f2c, [[x, y + .3, z, .025], [x + .08, y - l * .5, z, .018], [x, y - l, z, .007]], { n: 4, sub: 2 }); for (let j = 0; j < 4; j++) b.frond(0x4b6b2a, 0x7d9f43, x, y - l * j * .24, z, i * 77 + j * 100, { len: .42, w: .14, lift: 10, droop: 110, n: 3 }); });
  const d = b.geo(), n = o.P.length / 3, m = d.attributes.position.count, g = new THREE.BufferGeometry(), D = new Float32Array(n * 4), q = SCALE[ROCK], I = new Uint32Array(o.I.length + d.index.count); for (let i = 0; i < n; i++) { D[i * 4] = o.P[i * 3] * q + 3; D[i * 4 + 1] = o.P[i * 3 + 1] * q + 5; D[i * 4 + 2] = o.P[i * 3 + 2] * q + 7; D[i * 4 + 3] = ROCK; }
  for (const [k, a, w] of [['position', o.P, 3], ['normal', o.N, 3], ['color', o.T, 3], ['dk', D, 4]]) { const A = new Float32Array((n + m) * w); A.set(a); A.set(d.attributes[k].array, n * w); g.setAttribute(k, new THREE.BufferAttribute(A, w)); }
  I.set(o.I); for (let i = 0; i < d.index.count; i++) I[o.I.length + i] = d.index.array[i] + n; g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); d.dispose(); return g;
}