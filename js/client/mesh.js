// A net of small squares over any shape that can tell how far a point is from its surface. No pictures in here, so a worker can use it too.
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const evenly = (a, b, h) => { const n = Math.max(1, Math.round((b - a) / h)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
export function net(F, X, Y, Z) {
  const nx = X.length, ny = Y.length, nz = Z.length, V = new Float32Array(nx * ny * nz).fill(NaN), id = (i, j, k) => (i * ny + j) * nz + k, B = 4, cells = new Map(), P = [], N = [], I = [], blocks = [], g = [0, 0, 0];
  const slope = (q, x, y, z, o) => { const e = .0012, a = F.at(q, x + e, y - e, z - e), b = F.at(q, x - e, y - e, z + e), c = F.at(q, x - e, y + e, z - e), d = F.at(q, x + e, y + e, z + e); o[0] = a - b - c + d; o[1] = -a - b + c + d; o[2] = -a + b - c + d; const l = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= l; o[1] /= l; o[2] /= l; return l / (4 * e); };
  for (let a = 0; a < nx - 1; a += B) for (let b = 0; b < ny - 1; b += B) for (let c = 0; c < nz - 1; c += B) {
    const a1 = Math.min(a + B, nx - 1), b1 = Math.min(b + B, ny - 1), c1 = Math.min(c + B, nz - 1), x = (X[a] + X[a1]) / 2, y = (Y[b] + Y[b1]) / 2, z = (Z[c] + Z[c1]) / 2, r = Math.hypot(X[a1] - x, Y[b1] - y, Z[c1] - z), q = F.pick(x, y, z, r * 2 + .02);
    if (Math.abs(F.at(q, x, y, z)) > r * 1.7 + .006) continue; // nothing of the surface in this block
    for (let i = a; i <= a1; i++) for (let j = b; j <= b1; j++) for (let k = c; k <= c1; k++) { const n = id(i, j, k); if (V[n] !== V[n]) V[n] = F.at(q, X[i], Y[j], Z[k]) || 1e-7; } blocks.push([a, b, c, a1, b1, c1, q]);
  }
  for (const [a, b, c, a1, b1, c1, q] of blocks) for (let i = a; i < a1; i++) for (let j = b; j < b1; j++) for (let k = c; k < c1; k++) {
    const v = [V[id(i, j, k)], V[id(i, j, k + 1)], V[id(i, j + 1, k)], V[id(i, j + 1, k + 1)], V[id(i + 1, j, k)], V[id(i + 1, j, k + 1)], V[id(i + 1, j + 1, k)], V[id(i + 1, j + 1, k + 1)]]; let s = 0; for (const w of v) if (w < 0) s++; if (!s || s === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [p, w] of EDGES) if (v[p] < 0 !== v[w] < 0) { const t = v[p] / (v[p] - v[w]); x += (p >> 2) + ((w >> 2) - (p >> 2)) * t; y += (p >> 1 & 1) + ((w >> 1 & 1) - (p >> 1 & 1)) * t; z += (p & 1) + ((w & 1) - (p & 1)) * t; m++; }
    const hx = X[i + 1] - X[i], hy = Y[j + 1] - Y[j], hz = Z[k + 1] - Z[k], lim = Math.min(hx, hy, hz) * .45; x = X[i] + hx * x / m; y = Y[j] + hy * y / m; z = Z[k] + hz * z / m;
    { const l = slope(q, x, y, z, g), d = clamp(F.at(q, x, y, z) / Math.max(l, .5), -lim, lim); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    slope(q, x, y, z, g); cells.set(id(i, j, k), P.length / 3); P.push(x, y, z); N.push(g[0], g[1], g[2]);
  }
  const quad = (a, b, c, d, f) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; if (f) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); };
  for (const n of cells.keys()) {
    const k = n % nz, j = Math.floor(n / nz) % ny, i = Math.floor(n / nz / ny), v = V[n] < 0, G = (a, b, c) => cells.get(id(a, b, c));
    if (j && k && V[id(i + 1, j, k)] < 0 !== v) quad(G(i, j - 1, k - 1), G(i, j, k - 1), G(i, j - 1, k), G(i, j, k), v);
    if (i && k && V[id(i, j + 1, k)] < 0 !== v) quad(G(i - 1, j, k - 1), G(i - 1, j, k), G(i, j, k - 1), G(i, j, k), v);
    if (i && j && V[id(i, j, k + 1)] < 0 !== v) quad(G(i - 1, j - 1, k), G(i, j - 1, k), G(i - 1, j, k), G(i, j, k), v);
  }
  return { P, N, I };
}
