// Makes the pictures of the caves away from the game, so nobody waits for them. Runs as a worker; without workers nature.js calls carve() itself.
import { CAVES, rock, hollow, lit, noise3 } from '../shared/cave.js';
import { net, evenly } from './mesh.js';

const C = v => v < 0 ? 0 : v > 1 ? 1 : v, lerp = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { v = C((v - a) / (b - a)); return v * v * (3 - 2 * v); };
// two shades of every stone, and what grows on it
const HUES = [[[.22, .226, .24], [.325, .308, .272]], [[.43, .265, .15], [.56, .42, .26]], [[.062, .065, .074], [.128, .122, .116]], [[.39, .385, .36], [.56, .545, .49]]], GREEN = [.098, .156, .034];

export function carve(k) {
  const c = CAVES[k], F = { pick: () => c, at: rock }, R = c.R + 1, m = net(F, evenly(-R, R, c.cell), evenly(-c.deep, c.top + 1, c.cell), evenly(-R, R, c.cell)), n = m.P.length / 3, T = new Float32Array(n * 3), [cold, warm] = HUES[c.hue];
  let seed = 77 + k; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const x = m.P[i * 3], y = m.P[i * 3 + 1], z = m.P[i * 3 + 2], nx = m.N[i * 3], ny = m.N[i * 3 + 1], nz = m.N[i * 3 + 2], gap = e => C(rock(c, x + nx * e, y + ny * e, z + nz * e) / e);
    const a = C(1 - (hollow(c, x, y, z) - .1) * 1.6) /* on the inner side */, l = lit(c, x, y, z), e = .5 * gap(.6) + .3 * gap(1.9) + .2 * gap(4.5);
    const v = c.hue === 2 ? noise3(x * .4, y * .25, z * .4) : C(noise3(x * .13, y * (c.hue === 1 ? 1.7 : 1.1) + noise3(x * .07, 3, z * .07) * 3, z * .13) * 1.5 - .25), w = noise3(x * .11 + 9, y * .11, z * .11); // layers of other stone, and large stains
    const run = c.hue === 2 ? 0 : step(.55, .8, noise3(x * .9, y * .07, z * .9)) * (1 - Math.abs(ny)) * .35; // where water runs down it is darker
    const g = C((ny - .5) * 3) * C((noise3(x * 1.1 + 5, y, z * 1.1) - .3) * 2.6) * (1 - a) * (c.hue === 2 ? .45 : .75) * step(52, 34, y), s = k === 5 ? step(34, 50, y + (w - .5) * 22) * C((ny - .34) * 3.4) * (1 - a) : 0; // green on top; snow on a high peak
    const dim = (.36 + .64 * e) * (1 - a * (1 - (.25 + .75 * l))) * (y < 1.2 && a < .5 ? .8 + .2 * C((y + .3) / 1.4) : 1) * (.8 + .4 * w) * (1 - run);
    const b = a * C(.55 - ny * .6) * .85; for (let j = 0; j < 3; j++) T[i * 3 + j] = lerp(lerp(lerp(cold[j], warm[j], v), GREEN[j], g), .8, s) * dim * (1 + b * [-.03, -.07, .34][j]); // no green light from the meadows comes up to a roof in the dark
  }
  const roof = (x, z, y = 2.5) => { if (rock(c, x, y, z) < .3) return 0; while (y < c.top) { const d = rock(c, x, y, z); if (d < .04) return y; y += Math.max(.04, d * .6); } return 0; }, B = c.R * .8, big = k === 5 ? 2.4 : 1;
  const drops = [], stones = [], vines = [];
  if (c.hue !== 2) for (let i = 0; i < 700 * big && drops.length < 46 * big; i++) { const x = (r() - .5) * 2 * B, z = (r() - .5) * 2 * B, y = roof(x, z), h = (.35 + r() * r() * 2.4) * (y > 8 ? 1.7 : 1); if (!y || y - h < 3.2) continue; drops.push([x, y, z, h, lit(c, x, y, z)]); } // stone icicles, all above everybody's head
  for (let i = 0; i < 900 * big && stones.length < 60 * big; i++) { const a = r() * 6.283, q = 3 + r() * (c.R * .95 - 3), x = Math.cos(a) * q, z = Math.sin(a) * q, d = rock(c, x, .3, z); if (d < .1 || d > 1.2) continue; const h = hollow(c, x, .3, z); stones.push([x, z, (.1 + r() * r() * .34) * (big > 1 ? 1.3 : 1), h < .5 ? .22 + .78 * lit(c, x, .3, z) : -1]); } // loose stones at the foot of the walls, in and out
  for (const q of c.mouths) if (!q.up) for (let i = 0, j = 0; i < 160 && j < 11 + (big > 1 ? 10 : 0); i++) { const u = r() * 5 - 1, dx = q.ox - q.x, dz = q.oz - q.z, L = Math.hypot(dx, dz) || 1, s = (r() - .5) * 2.2 * q.r, x = q.x - dx / L * u - dz / L * s, z = q.z - dz / L * u + dx / L * s, y = roof(x, z); if (!y || y < 3.1 || rock(c, x, y - 1, z) < .2) continue; j++; vines.push([x, y, z, Math.min(y - 2.3, .6 + r() * 1.7 * big)]); } // creepers hang over every mouth
  return { k, P: new Float32Array(m.P), N: new Float32Array(m.N), I: new Uint32Array(m.I), T, drops, stones, vines };
}
if (typeof document === 'undefined') onmessage = e => { const o = carve(e.data); postMessage(o, [o.P.buffer, o.N.buffer, o.I.buffer, o.T.buffer]); };
