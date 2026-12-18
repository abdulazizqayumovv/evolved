// The rock of a cave as one formula: how many metres a point is from the stone (below 0: inside it). The picture is made from it
// and bodies, looks, bullets and cameras meet it, so nobody can ever get into a wall. Local metres, y = 0 is the floor, the first mouth is at +z.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const dot = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 1103515245) + Math.imul(z, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export const noise3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w); const m = (a, b, t) => a + (b - a) * t; return m(m(m(dot(i, j, k), dot(i + 1, j, k), u), m(dot(i, j + 1, k), dot(i + 1, j + 1, k), u), v), m(m(dot(i, j, k + 1), dot(i + 1, j, k + 1), u), m(dot(i, j + 1, k + 1), dot(i + 1, j + 1, k + 1), u), v), w); };
const melt = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; }; // two shapes flow into one another
const egg = (x, y, z, [cx, cz, rx, ry, rz]) => { const a = (x - cx) / rx, b = y / ry, c = (z - cz) / rz, p = Math.hypot(a, b, c), q = Math.hypot(a / rx, b / ry, c / rz); return q < 1e-6 ? -Math.min(rx, ry, rz) : p * (p - 1) / q; };
const peak = (x, y, z, [cx, cz, rx, ry, rz]) => { const a = (x - cx) / rx, c = (z - cz) / rz; return (Math.sqrt(a * a + c * c + .003) + y / ry - 1) / Math.hypot(1 / Math.min(rx, rz), 1 / ry); }; // steep, with a point
let FLOOR = 0, SIDE = 0; // how high the way last asked for runs at that place, and how far away it passes
const tube = (x, y, z, w) => { const dx = w[3] - w[0], dz = w[4] - w[1], t = clamp(((x - w[0]) * dx + (z - w[1]) * dz) / (dx * dx + dz * dz), 0, 1), r = w[2] + (w[5] - w[2]) * t; FLOOR = w[7] ? w[7] + (w[8] - w[7]) * Math.max(0, (t - w[9]) / (1 - w[9])) : 0; SIDE = Math.hypot(x - w[0] - dx * t, z - w[1] - dz * t); return (Math.hypot(SIDE, Math.max(0, y - FLOOR) * w[2] / w[6]) - r) * Math.min(1, w[6] / w[2]); };

// R: nothing of it lies further out. top: nothing lies higher. cell: how fine its picture is.
// hill: [x, z, half width, height, half length], with a 1 at the end: a pointed peak. rooms: the same, hollow. ways: [x, z, radius, x, z, radius, height], and two more when it climbs: the floor at both ends.
// holes in the roof: [x, z, radius, from what height, how much wider per metre, how much it leans to the south, so the sun gets in]. pillars: [x, z, radius, height]. heaps: rocks on the floor, like rooms but of stone.
// skin: how the stone looks. [bumps, their size, small bumps, cracks, layers, their height, ridges, their size, columns]. hue: the stone, 0 grey limestone, 1 warm sandstone, 2 dark basalt, 3 pale chalk
export const CAVES = [
  { name: 'hall', R: 30, top: 21, cell: .55, hue: 0, skin: [2.8, 6.6, 1.5, .75, .5, 3, 0, 1, 0], // a hall with two holes in its roof, a dark hall behind it and a small room
    hill: [[0, -2, 20.5, 15, 20], [-12, -9, 11, 11, 11], [12, 7, 11.5, 12, 11], [7, 17.5, 4.5, 6.4, 4], [-8.8, 17.5, 5, 8, 4.4], [3, -13, 12.5, 18, 10.5]],
    rooms: [[-3, 0, 11, 9.4, 9.6], [10, -11, 6.8, 6.2, 6.2], [-14, -10, 4.3, 4.2, 4.3]], ways: [[-.8, 30, 4.6, -1, 5, 4.1, 6], [2, -4, 2.8, 10, -11, 2.8, 4.2], [-8, -4, 2, -14, -10, 2, 3]],
    holes: [[-6, -2.5, 2, 7.5, .14, .45], [3, 3.5, .9, 7, .06, .4]], pillars: [[4.4, 1.4, 1, 9]], heaps: [[-6.2, 1.4, 3, 1.1, 2.4], [-9.4, 4.4, 1.5, 1.5, 1.3]],
    things: [['crate', 11.4, -13, 1], ['crate', 8.6, -13.6, 1], ['iron', -11, -2.6, .95], ['iron', -6, 7, .95], ['sulfur', 13.4, -9.4, .95], ['iron', 7.4, -10.2, .9], ['sulfur', -15, -11, .9], ['stone', 4.8, -3.8, .8], ['stone', -1, -7.4, .9]] },
  { name: 'pass', R: 32, top: 17, cell: .55, hue: 1, skin: [2.4, 8, 1.1, .6, .62, 2.7, 2, 9, 0], // a winding way through a long ridge of layered sandstone, with a side door
    hill: [[-3, 14, 13, 12, 12.5], [3, 0, 14, 14, 13], [1.5, -15, 13, 11, 11], [15, -2, 9, 8, 8], [-11, 2, 6, 7, 9]],
    rooms: [[4.4, 2, 6.4, 7.4, 6]], ways: [[-5, 32, 4.2, -6, 15, 3.5, 5.4], [-6, 15, 3.4, 4, 3, 3.6, 5], [4, 3, 3.4, -3, -10, 3.2, 5], [-3, -10, 3.2, 4, -31, 4, 5.4], [5, 2, 2.6, 16, -2, 2.6, 4], [16, -2, 2.6, 30, -4, 3.4, 4.4], [-3, -10, 1.9, -8, -13, 2.2, 3]],
    holes: [[5, 2.4, 1.6, 5.8, .16, .45]], pillars: [], heaps: [[7.6, 5, 1.8, 1, 1.5]],
    things: [['crate', -8.4, -13.2, 1], ['crate', 9.4, .2, 1], ['iron', 2.6, 6.6, .9], ['sulfur', 8, -1.8, .9], ['stone', -7.6, 13, .8], ['iron', -4.4, -8.6, .9]] },
  { name: 'spire', R: 25, top: 45, cell: .6, hue: 2, skin: [1.2, 7, .5, 0, .35, 5, 0, 1, .42], // a tower of basalt columns, hollow up to the sky. A steep passage winds up inside the wall to a window high above the land
    hill: [[0, 0, 19.5, 41, 19.5, 1], [9, 7, 10.5, 25, 10.5, 1], [-9, 7.5, 11, 31, 10, 1], [5, -10, 11, 24, 10, 1], [0, 0, 18, 7, 18]],
    rooms: [[0, 0, 6, 19, 6]], ways: [[0, 26, 3.2, 0, 3, 2.7, 4.4], [-24, -8, 2.4, -2, -1, 2.2, 3.4], [4, 0, 1.9, 9.6, -2.6, 1.9, 3.4], [9.6, -2.6, 1.8, 5.6, -8.6, 1.8, 3.4, .01, 2.4], [5.6, -8.6, 1.8, -2, -9.6, 1.8, 3.3, 2.4, 5.6], [-2, -9.6, 1.8, -8, -5, 1.8, 3.2, 5.6, 8.8], [-8, -5, 1.8, -8.6, 2.6, 1.8, 3.2, 8.8, 12], [-8.6, 2.6, 1.8, -10.4, 14, 2.2, 3.4, 12, 14.5]],
    holes: [[0, 0, 1.6, 14, .1, .2]], pillars: [], heaps: [[-2, -2.4, 1.6, 1, 1.4]],
    things: [['crate', 3, 3.4, 1], ['crate', -3, 3, 1], ['sulfur', -4.2, .4, .9], ['iron', 2, -4, .85]] },
  { name: 'shelter', R: 29, top: 20, cell: .55, hue: 1, skin: [2.6, 9, 1.2, .4, .9, 2.7, 0, 1, 0], // a wide open roof of rock on three natural pillars, and a low passage to a dark room behind
    hill: [[0, -5, 21.5, 14, 16], [-11, -8, 10.5, 17, 9.5], [13, -7, 9.5, 11.5, 10]],
    rooms: [[0, 5, 14, 7.6, 10], [9, -14, 5, 4.6, 4.4], [-10, -11, 3.6, 3.4, 3.4]], ways: [[0, 28, 7, 0, 9, 9, 6.4], [4, -2, 2.4, 9, -13, 2.2, 3.5], [-6, -2, 1.9, -10, -11, 1.9, 2.8]],
    holes: [], pillars: [[-6.4, 8.4, 1.2, 8], [5.4, 7.4, 1.5, 8], [-.6, 1.6, 1, 8]], heaps: [[9, 9, 2.2, 1.2, 1.8]],
    things: [['crate', 10.4, -15.4, 1], ['crate', 7.2, -15.6, 1], ['iron', -10.6, 2.4, .95], ['iron', 11, 1.4, .9], ['sulfur', -10.4, -12, .9], ['stone', 2, -3, .85]] },
  { name: 'court', R: 31, top: 17, cell: .55, hue: 3, skin: [3, 8, 1.6, .9, .6, 2.6, 0, 1, 0], // its roof fell in long ago: a green court between high walls, with rooms around it
    hill: [[0, 0, 21.5, 12, 21.5], [12, 9, 11, 14.4, 11], [-12, -10, 11.5, 12.5, 11], [-14, 9, 10, 10.5, 10], [9, -15, 9, 11, 8]],
    rooms: [[0, 0, 10.4, 8, 10.4], [13, -11, 5.2, 5, 5], [-12, 10.5, 4.6, 4.6, 4.6]], ways: [[3, 31, 3.8, 1, 7, 3.3, 5.2], [-30, -7, 3.2, -8, -2, 3, 4.6], [6, -5, 2.4, 13, -11, 2.4, 3.6], [-6, 5, 2, -12, 10.5, 2, 3], [13, -11, 1.8, 18, -3, 1.8, 2.8]],
    holes: [[0, 0, 8.4, 3, .32, 0]], pillars: [], heaps: [[3.6, -3.4, 2.6, 1.6, 2.1], [-4.6, 3, 1.7, 1.1, 1.5]],
    things: [['crate', 14.6, -13, 1], ['crate', -13.6, 11.6, 1], ['iron', 11, -13, .9], ['sulfur', -11, 12.6, .9], ['iron', 18, -3.4, .9], ['stone', -6, -5.6, .9]] },
  { name: 'mountain', R: 68, top: 68, cell: .9, deep: 14, hue: 0, skin: [5, 17, 1.6, 1.1, .5, 7.5, 8.4, 19, 0], // a whole mountain: a hall like a cathedral under a fallen roof, more halls around it, and passages that climb to a balcony and out on the slope
    hill: [[0, -5, 49, 58, 46, 1], [-25, 14, 31, 38, 30, 1], [27, 10, 30, 35, 30, 1], [15, -27, 31, 41, 28, 1], [-21, -28, 28, 29, 26, 1], [-2, 32, 22, 22, 18, 1], [0, 0, 46, 10, 44]],
    rooms: [[0, -2, 19, 21, 16.5], [23, -20, 10, 8.6, 8.6], [-25, -13, 9.4, 11, 11], [21, 17, 7.6, 6, 7.4], [-19, 21, 6.6, 6.4, 6.4], [-4, -32, 7, 7, 5.6]],
    ways: [[2, 68, 6.4, 0, 30, 5.6, 8.4], [0, 30, 5.6, 0, 10, 5.4, 8], [66, -25, 4.6, 24, -20, 3.6, 5.6], [-48, -46, 4.4, -25, -15, 3.5, 5.6], [8, -8, 3.6, 23, -20, 3.2, 4.8], [-10, -5, 3.2, -25, -13, 3.2, 4.8], [8, 6, 2.6, 21, 17, 2.6, 3.8], [-8, 6, 2.5, -19, 21, 2.4, 3.6], [-2, -14, 2.4, -4, -32, 2.4, 3.6], [-24, -14, 2.2, -4, -32, 2, 3.2],
      [23, -20, 2.4, 33, -12, 2.2, 3.6], [33, -12, 2.1, 34, 2, 2.1, 3.6, .01, 5], [34, 2, 2.1, 26, 12, 2.1, 3.6, 5, 9.4], [26, 12, 2.1, 12, 6, 2.2, 3.8, 9.4, 11], [26, 12, 2.1, 22, 24, 2.1, 3.6, 9.4, 13.5], [22, 24, 2.1, 10, 31, 2.1, 3.6, 13.5, 17], [10, 31, 2.1, 5, 45, 2.8, 4, 17, 17.5]],
    holes: [[-5, 1, 3.4, 13, .42, .5], [-27, -12, 1.5, 8, .12, .45], [24, -21, .9, 7, .08, .4]], pillars: [[10, -10, 1.8, 18], [-12.4, 3.4, 1.5, 15], [5, 9, 1.3, 15], [-24, -8, 1, 10], [26, -23, .9, 8]], heaps: [[-5, 6, 5.4, 2.1, 4.4], [-9, 9, 2.2, 2.6, 2], [-1, 2, 2.6, 1.3, 2.2], [13, -2, 2.8, 1.6, 2.4], [-31.6, -9, 2.4, 1.6, 2]],
    things: [['crate', 26.6, -16, 1], ['crate', 18.4, -23, 1], ['crate', -29, -8.4, 1], ['crate', -6.4, -33.4, 1], ['crate', 23.6, 19.4, 1], ['crate', -21.6, 22.6, 1], ['iron', 12.6, 4.4, 1], ['iron', -14.6, -5, 1], ['iron', 2.4, -14.6, .95], ['iron', 19, -16.8, .95], ['sulfur', 29, -19.4, .95], ['iron', -19.4, -16, .95], ['sulfur', -21.4, -18.6, .95], ['iron', 19.4, 20.6, .95], ['sulfur', 24.6, 14, .9], ['sulfur', -17.4, 24.4, .95], ['iron', -21.8, 19.2, .9], ['sulfur', -1.6, -33, .9], ['iron', -5.4, -30, .9], ['stone', 14.4, -8.6, 1], ['stone', -7, -12.6, 1], ['stone', 9.6, 2.4, .9]] },
  { name: 'columns', R: 31, top: 14, cell: .55, hue: 3, skin: [2.4, 7, 1.2, .5, .5, 1.9, 0, 1, 0], // low and wide like a cellar: a flat roof on many pillars, light falls through small holes
    hill: [[0, 0, 22.5, 9.2, 21], [10, -8, 12.5, 10.6, 11.5], [-11, 8, 12, 9, 11.5]],
    rooms: [[0, 0, 17, 5.2, 14.5]], ways: [[1, 31, 3.6, 0, 11, 3.6, 4], [30, -9, 3.2, 12, -4, 3, 3.8], [-28, -15, 2.8, -10, -6, 2.8, 3.6]],
    holes: [[-7, 4, 1, 3.6, .16, .45], [8, 5, .8, 3.6, .12, .45], [2, -7, 1.2, 3.6, .16, .45]], pillars: [[-9.4, -3.4, 1.2, 6], [-4, 6.4, 1, 6], [3.6, -3, 1.4, 6], [6.6, 2.4, .9, 6], [10.4, -8, 1.1, 6], [-2.6, -8.4, 1.1, 6], [-3, .4, .8, 6], [-11, 5, .9, 6], [11.6, 3.4, 1, 6]], heaps: [[-7, 6.6, 1.5, .7, 1.2]],
    things: [['crate', 5, -11, 1], ['crate', -12.4, 1.6, 1], ['iron', 7.4, -4.6, .9], ['iron', -6, -10, .9], ['sulfur', 13.4, -1, .9], ['stone', 5.4, 8.6, .85]] },
];

// where they are: which one, x, z, how high its floor lies and where its first mouth looks
export const DENS = [[3, 111.9, -283.2, 8, 0], [1, -100.9, 112.9, 11.3, 1.963], [2, 120, 19, 12.6, 2.356], [4, -207.7, -19, 12.2, 0], [5, -65, -140, 10.4, 2.553], [0, -310, 240, 12.2, 0], [6, 330, -320, 2.6, 3.534]];
for (const [k, , , , rot] of DENS) { CAVES[k].sx = -Math.sin(rot); CAVES[k].sz = Math.cos(rot); } // south, seen from inside the cave

// how much the stone stands out (above 0) or falls back here
const skin = (c, x, y, z) => {
  const [a, w, b, crack, layer, high, ridge, rw, post] = c.skin; let d = (noise3(x / w + 3, y / w * 1.3, z / w + 8) - .5) * a + (noise3(x * .42 + 20, y * .5, z * .42) - .5) * b;
  if (crack) d -= crack * Math.max(0, 1 - 7 * Math.abs(noise3(x * .24 + 60, y * .11, z * .24) - .5)); // from top to bottom
  if (layer) { const u = (y + .22 * high * Math.sin(y * 2.3 / high + 1)) / high + 1.6 * noise3(x * .07, y * .05, z * .07 + 50), f = u - Math.floor(u); d += layer * (f < .82 ? f / .82 * (2 - f / .82) : 1 - step(.82, 1, f)) - layer * .55; } // every layer bulges and then falls back
  if (ridge) { const n = 1 - Math.abs(noise3(x / rw + 7, y / rw * .4, z / rw + 31) * 2 - 1), m = 1 - Math.abs(noise3(x / rw * 2.3 + 17, y / rw * .9, z / rw * 2.3) * 2 - 1); d += ridge * (n * n - .45) + ridge * .34 * (m * m - .45); }
  if (post) { const X = x / 2, Z = z / 2, i = Math.floor(X), j = Math.floor(Z); let p = 9, q = 9, h = 0; for (let l = -1; l < 2; l++) for (let m = -1; m < 2; m++) { const e = dot(i + l, 5, j + m), t = Math.hypot(i + l + .25 + .5 * e - X, j + m + .25 + .5 * (e * 37 % 1) - Z); if (t < p) { q = p; p = t; h = e * 91 % 1; } else if (t < q) q = t; } d += (h - .5) * post * 2 * step(0, .3, q - p) - post * step(.34, 0, q - p); } // six-sided columns
  return d;
};
const solid = (c, x, y, z) => { const Y = Math.max(0, y), V = Math.max(-5, y); let d = 99; for (const q of c.hill) d = melt(d, q[5] ? peak(x, V, z, q) : egg(x, Y, z, q), c.soft); return d; }; // the hill before anything is cut into it
export const hollow = (c, x, y, z) => { // metres from the air inside, below 0: in it
  let d = 99, e = 99; const Y = Math.max(0, y); for (const q of c.rooms) d = melt(d, egg(x, Y, z, q), 2.4);
  for (const q of c.ways) if (!q[7]) d = melt(d, tube(x, Y, z, q), 1.8);
  const n = (noise3(x * .34 + 9, y * .34, z * .34 + 4) - .5) * 1.5 + (noise3(x * .9, y * .9 + 7, z * .9) - .5) * .5; d += n * (.35 + .65 * step(.2, 2.4, y));
  if (c.climbs && y > -1) { let F = 0, W = 0; for (const q of c.ways) if (q[7]) { e = melt(e, tube(x, y, z, q), .5); const w = Math.exp(-2.6 * SIDE); F += FLOOR * w; W += w; } F /= W; e = Math.max(e + n * (.25 + .6 * step(.3, 2.4, y - F)), F - y + n * .12); } // passages with a floor of their own, smooth where they bend
  for (const [sx, sz, sr, from, wide, lean] of c.holes) if (y > from - 1.5) { const u = Math.max(0, y - from); d = melt(d, Math.max((Math.hypot(x - sx - u * lean * c.sx, z - sz - u * lean * c.sz) - sr - u * wide) / Math.hypot(1, wide + lean) - (noise3(x * .5, y * .3, z * .5 + 30) - .5) * 1.1, from + 1 - y), 1.2); }
  return e < 90 ? melt(d, e, .6) : d;
};
export const rock = (c, x, y, z) => { // metres to the stone
  const Y = Math.max(0, y); let d = solid(c, x, y, z); if (d > c.amp + 1.3) return d - c.amp;
  d -= skin(c, x, Math.max(-5, y), z); const h = -hollow(c, x, y, z); let o = -melt(-d, -h, .7);
  for (const [px, pz, pr, ph] of c.pillars) { let q = Math.hypot(x - px, z - pz) - pr; if (q < 3) q += (noise3(x * .8, Y * .8, z * .8 + 11) - .5) * .5 - (Y < ph * 1.2 ? 1.1 * ((Y / ph - .45) / .55) ** 2 : 0); else q -= 1.4; o = melt(o, Math.max(q, Y - ph * 1.15), .9); } // slim in the middle
  for (const q of c.heaps) { const t = egg(x, Y, z, q); o = melt(o, t < 2 ? t - (noise3(x * .7 + 40, Y * .7, z * .7) - .5) * .9 : t - .5, .6); }
  return o;
};
export const floorAir = (c, x, z) => { let d = 99; for (const q of c.rooms) d = Math.min(d, egg(x, 0, z, q)); for (const q of c.ways) if (!q[7]) d = Math.min(d, tube(x, 0, z, q)); return d; }; // how far the rooms are from here at floor level, without the fine shape: the land lies flat there
for (const c of CAVES) for (const q of c.ways) if (q[7]) q[9] = q[7] < .1 ? (q[2] + .4) / Math.hypot(q[3] - q[0], q[4] - q[1]) : 0; // a passage begins to climb only behind the round end of the one before it
for (const c of CAVES) { // what follows from the numbers: how far the stone stands out at most, and where daylight comes in
  const [a, , b, , l, , r, , p] = c.skin; c.soft = c.name === 'mountain' ? 7 : 2.6; c.amp = a / 2 + b / 2 + l * .45 + r * .74 + p; c.climbs = c.ways.some(q => q[7]); c.deep ??= 8; c.lights = []; c.mouths = [];
  for (const [x0, z0, r0, x1, z1, r1, high, y0 = 0, y1 = 0] of c.ways) for (const [ax, az, ar, ay, bx, bz, by] of [[x0, z0, r0, y0, x1, z1, y1], [x1, z1, r1, y1, x0, z0, y0]]) if (solid(c, ax, ay + 1, az) > 0) {
    let t = 0; while (t < 1 && solid(c, ax + (bx - ax) * t, ay + (by - ay) * t + 1, az + (bz - az) * t) > -.6) t += .02; // from outside to where the rock begins
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; c.mouths.push({ x, y, z, r: ar, ox: ax, oz: az, high, up: ay > .1 }); c.lights.push([x, y + 1, z, 6 + ar * 4.2, 1, 1]);
  }
  for (const [x, z, r, from, wide] of c.holes) c.lights.push([x, 1, z, 6 + r * 3.6 + wide * 16 + (from > 10 ? 4 : 0), r * .5, r > 6 ? 1 : .85, .3]);
}
export const lit = (c, x, y, z) => { let l = 0; for (const [a, b, d, far, near, k, v = .7] of c.lights) { const q = step(far, near, Math.hypot(x - a, (y - b) * v, z - d)) * k; if (q > l) l = q; } return l; }; // daylight that reaches a point in there, 0 to 1: from the mouths and the holes in the roof
