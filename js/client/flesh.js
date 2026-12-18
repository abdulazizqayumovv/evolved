// The human body as one piece of flesh. Bones, muscles, skull and fingers are simple shapes that melt into each other;
// a fine net is then laid over them, and every point of it knows which bones it follows, so the skin bends instead of breaking.
// Clothes are cut from the same shapes a little further out, so they always fit. People look towards -z.
import * as THREE from 'three';
import { SCALE, SKIN, ROCK, GRIT, IRON, MAIL, HIDE, WEAVE, n3, once } from './build.js';
import { net, evenly } from './mesh.js';

// ---------------------------------------------------------------- measures of a man of 1.75 m
export const HIPY = .91, KNEE = .43, ANKLE = .405, SOLE = .075, HIP = .092, WAIST = .92, SHY = 1.415, SHOULDER = .188, ELBOW = .29, GRIP = .3, NECK = 1.485;
const ARM_OUT = .62, LEG_OUT = .075, ca = Math.cos(ARM_OUT), sa = Math.sin(ARM_OUT), cl = Math.cos(LEG_OUT), sl = Math.sin(LEG_OUT); // how the limbs are spread while the skin is made
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

// ---------------------------------------------------------------- shapes: each one tells how far a point is from its surface (below 0: inside)
const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, carve = (a, b, k) => -join(-a, b, k); export { join, carve };
const shape = (f, c, r, k, cut) => ({ f, c, r, k, cut });
export const ell = (c, r, k = .02, turn = 0, cut = false) => { const [x0, y0, z0] = c, [a, b, d] = r, s = Math.sin(turn), o = Math.cos(turn); return shape((x, y, z) => { x -= x0; y -= y0; z -= z0; const X = (x * o + y * s) / a, Y = (y * o - x * s) / b, Z = z / d, l = Math.sqrt(X * X + Y * Y + Z * Z), m = Math.sqrt(X * X / a / a + Y * Y / b / b + Z * Z / d / d); return m < 1e-6 ? -Math.min(a, b, d) : l * (l - 1) / m; }, c, Math.max(a, b, d), k, cut); };
export const rod = (a, ra, b, rb, k = .02, cut = false) => { const [x0, y0, z0] = a, dx = b[0] - x0, dy = b[1] - y0, dz = b[2] - z0, L = dx * dx + dy * dy + dz * dz || 1e-9; return shape((x, y, z) => { x -= x0; y -= y0; z -= z0; const t = clamp((x * dx + y * dy + z * dz) / L), u = x - t * dx, v = y - t * dy, w = z - t * dz; return Math.sqrt(u * u + v * v + w * w) - ra - (rb - ra) * t; }, [x0 + dx / 2, y0 + dy / 2, z0 + dz / 2], Math.sqrt(L) / 2 + Math.max(ra, rb), k, cut); };
const slab = (c, h, r, k = .01) => shape((x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; }, c, Math.hypot(...h), k);
const pad = (c, h, r, turn, k = .02) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).elements; return shape((x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const a = Math.abs(x * m[0] + y * m[1] + z * m[2]) - h[0] + r, b = Math.abs(x * m[4] + y * m[5] + z * m[6]) - h[1] + r, d = Math.abs(x * m[8] + y * m[9] + z * m[10]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; }, c, Math.hypot(...h), k); }; // a turned, rounded plate
// a trunk or a limb seen slice by slice, from the top down: [height, half width, front, back, middle in depth]
export function loft(rows, k = .03, pw = 2, x0 = 0) {
  const n = rows.length, N = 160, y1 = rows[0][0], y0 = rows[n - 1][0], T = new Float32Array((N + 1) * 4), H = (y1 - y0) / N, v = (r, q) => r[q + 1] ?? 0;
  for (let i = 0, j = 0; i <= N; i++) {
    const y = y1 - i * H; while (j < n - 2 && rows[j + 1][0] > y) j++;
    const A = rows[Math.max(0, j - 1)], B = rows[j], C = rows[j + 1], D = rows[Math.min(n - 1, j + 2)], h = B[0] - C[0], t = clamp((B[0] - y) / h), t2 = t * t, t3 = t2 * t;
    for (let q = 0; q < 4; q++) { const m0 = (v(C, q) - v(A, q)) / (A[0] - C[0]) * h, m1 = (v(D, q) - v(B, q)) / (B[0] - D[0]) * h; T[i * 4 + q] = v(B, q) * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + v(C, q) * (3 * t2 - 2 * t3) + m1 * (t3 - t2); }
  }
  return shape((x, y, z) => {
    const q = clamp((y1 - y) / H, 0, N - .001), i = Math.floor(q), o = i * 4, t = q - i, w = T[o] + (T[o + 4] - T[o]) * t, zz = z - T[o + 3] - (T[o + 7] - T[o + 3]) * t, e1 = zz < 0 ? 1 : 2, d = T[o + e1] + (T[o + 4 + e1] - T[o + e1]) * t, X = Math.abs(x - x0), Z = Math.abs(zz);
    const L = pw === 2 ? Math.sqrt(X * X / w / w + Z * Z / d / d) : Math.pow(Math.pow(X / w, pw) + Math.pow(Z / d, pw), 1 / pw), r = Math.sqrt(X * X + Z * Z), e = y > y1 ? y - y1 : y0 - y, s = L < 1e-4 ? -Math.min(w, d) : r - r / L;
    return e > 0 ? s > 0 ? Math.sqrt(s * s + e * e) : Math.max(s, e) : s;
  }, [0, 0, 0], 99, k);
}

// ---------------------------------------------------------------- the muscles
const TRUNK = [[1.5, .035, .035, .05, .014], [1.47, .085, .052, .074, .012], [1.445, .125, .064, .09, .006], [1.405, .156, .087, .104], [1.34, .172, .104, .112], [1.27, .165, .107, .106], [1.19, .15, .103, .092], [1.12, .139, .101, .08], [1.06, .141, .1, .079], [1, .153, .1, .09], [.94, .164, .097, .103], [.88, .158, .09, .1], [.82, .12, .07, .08], [.79, .07, .045, .055]];
const THROAT = [[1.605, .05, .052, .056, 0], [1.56, .054, .055, .058, .002], [1.51, .058, .056, .062, .012], [1.46, .068, .058, .07, .018], [1.43, .08, .05, .07, .02]];
const ARM = [[.045, .016, .02, .022], [.03, .036, .042, .044], [-.03, .044, .05, .05], [-.1, .042, .048, .048], [-.18, .038, .046, .046], [-.25, .036, .039, .042], [-.29, .0365, .036, .04], [-.335, .0405, .041, .041], [-.38, .038, .04, .039], [-.44, .03, .034, .033], [-.5, .0225, .029, .0285], [-.535, .02, .0275, .027], [-.59, .02, .028, .027]];
const LEG = [[.17, .02, .03, .03], [.1, .052, .06, .062], [.04, .076, .078, .084], [-.04, .087, .088, .092], [-.13, .085, .089, .088], [-.22, .075, .081, .08], [-.31, .063, .068, .066], [-.38, .0545, .057, .056], [-.43, .052, .052, .05], [-.48, .0495, .047, .053], [-.55, .0525, .044, .064], [-.62, .049, .042, .061], [-.7, .04, .038, .048], [-.77, .0325, .035, .0385], [-.82, .031, .0355, .0385], [-.87, .031, .036, .04]];
const core = [
  loft(TRUNK, .02, 2.25), loft(THROAT, .05),
  rod([.03, 1.54, .03], .021, [.082, 1.467, .024], .024, .045), rod([.082, 1.467, .024], .024, [.155, 1.45, .01], .024, .04), // trapezius
  ell([.078, 1.382, -.056], [.084, .06, .036], .04, .25), ell([.074, 1.337, -.077], [.076, .04, .027], .022, .1), pad([.083, 1.343, -.0715], [.066, .036, .023], .0225, [.34, -.42, .16], .03), // chest: a broad flat plate, full at the top, with a straight lower edge that runs to the armpit
  ell([.118, 1.285, .036], [.05, .13, .062], .06), ell([.078, 1.36, .082], [.072, .085, .034], .035, .25), ell([.034, 1.1, .062], [.026, .13, .026], .02), // back
  ell([.03, 1.215, -.0955], [.033, .03, .016], .022), ell([.03, 1.152, -.09], [.032, .029, .016], .022), ell([.029, 1.09, -.0865], [.031, .031, .015], .022), ell([.032, 1.01, -.085], [.034, .05, .016], .025), // belly
  ell([.108, 1.055, -.015], [.036, .08, .07], .05), ell([.115, 1.19, -.03], [.036, .085, .06], .05, .1), // flanks
  rod([.022, 1.439, -.049], .0085, [.168, 1.452, -.012], .009, .03), // collarbone
  rod([.016, 1.45, -.042], .0085, [.052, 1.585, .018], .012, .018), ell([0, 1.535, -.05], [.011, .016, .009], .014), // neck
  ell([.076, .885, .052], [.078, .078, .058], .03), // seat
  rod([0, 1.4, .125], .012, [0, 1.02, .1], .012, .035, true), rod([0, 1.4, -.125], .009, [0, 1.27, -.128], .009, .022, true), ell([0, 1.052, -.104], [.0075, .0095, .011], .008, 0, true),
];
const armS = [
  loft(ARM, .02), ell([.012, -.045, .002], [.048, .085, .058], .024), ell([-.002, -.16, -.022], [.031, .072, .031], .016), ell([.005, -.13, .022], [.035, .088, .031], .02), // shoulder, biceps, triceps
  ell([.012, -.335, -.012], [.029, .07, .031], .022), ell([-.013, -.35, .006], [.027, .08, .032], .02), ell([0, -.292, .031], [.015, .024, .012], .018), ell([.012, -.528, .016], [.011, .012, .011], .012), // forearm, elbow, wrist bone
];
const legS = [
  loft(LEG, .02), ell([.026, -.21, -.028], [.05, .15, .052], .03), ell([0, -.2, -.052], [.036, .15, .035], .025), ell([-.029, -.35, -.026], [.027, .05, .029], .018), ell([.022, -.25, .046], [.031, .13, .034], .022), ell([-.022, -.24, .046], [.032, .13, .034], .022), // thigh
  ell([0, -.425, -.044], [.023, .029, .0155], .016), rod([0, -.475, -.04], .011, [-.003, -.78, -.0275], .011, .018), ell([-.02, -.55, .034], [.031, .075, .036], .018), ell([.021, -.54, .032], [.028, .065, .031], .018), // kneecap, shin, calf
  rod([0, -.7, .036], .011, [0, -.84, .037], .0105, .018), ell([-.03, -.828, -.002], [.01, .014, .013], .014), ell([.029, -.84, .005], [.01, .015, .012], .014),
];
// points in the space of one limb
const inArm = (x, y) => [(x - SHOULDER) * ca + (y - SHY) * sa, (y - SHY) * ca - (x - SHOULDER) * sa], inLeg = (x, y) => [(x - HIP) * cl + (y - HIPY) * sl, (y - HIPY) * cl - (x - HIP) * sl];

// Something that can be covered with a net: groups of shapes, each in its own space, melted together; `after` may change the outcome
const near = (l, x, y, z, r) => l.filter(p => p.r > 9 || Math.hypot(p.c[0] - x, p.c[1] - y, p.c[2] - z) - p.r < r + p.k);
const sum = (l, x, y, z) => { let d = 9; for (let i = 0; i < l.length; i++) { const p = l[i], v = p.f(x, y, z); d = p.cut ? carve(d, v, p.k) : d > 8 ? v : join(d, v, p.k); } return d; };
const man = (C, A, L, k = .03) => ({ // the whole body is even on both sides
  pick: (x, y, z, r) => { x = Math.abs(x); const a = inArm(x, y), l = inLeg(x, y); return [near(C, x, y, z, r), near(A, a[0], a[1], z, r), near(L, l[0], l[1], z, r)]; },
  at: (q, x, y, z) => {
    x = Math.abs(x); let d = q[0].length ? sum(q[0], x, y, z) : 9;
    if (q[1].length) { const v = sum(q[1], (x - SHOULDER) * ca + (y - SHY) * sa, (y - SHY) * ca - (x - SHOULDER) * sa, z); d = d > 8 ? v : join(d, v, k); }
    if (q[2].length) { const v = sum(q[2], (x - HIP) * cl + (y - HIPY) * sl, (y - HIPY) * cl - (x - HIP) * sl, z); d = d > 8 ? v : join(d, v, k); } return d;
  },
});
export const lump = (l, even) => ({ pick: (x, y, z, r) => near(l, even ? Math.abs(x) : x, y, z, r), at: (q, x, y, z) => sum(q, even ? Math.abs(x) : x, y, z) });
export const after = (F, g, reach = 0) => ({ pick: (x, y, z, r) => F.pick(x, y, z, r + reach), at: (q, x, y, z) => g(F.at(q, x, y, z), x, y, z) });

// ---------------------------------------------------------------- the net
export const lines = (...l) => { const o = [l[0]]; for (let i = 1; i < l.length; i += 2) o.push(...evenly(o.at(-1), l[i + 1], l[i]).slice(1)); return o; }; // lines(from, gap, to, gap, to…): finer where it matters
// How open a point lies between others: less in folds, armpits and under the chin
const shade = (F, x, y, z, n, far = .05) => { const s = h => { const X = x + n[0] * h, Y = y + n[1] * h, Z = z + n[2] * h; return clamp(F.at(F.pick(X, Y, Z, .05), X, Y, Z) / h); }; return .5 * s(far * .3) + .5 * s(far); };
// points, colours and surface -> something to draw. tone(x, y, z, n) gives a factor for the colour; kind is the surface
export function finish(m, F, kind, tone, far) {
  const g = new THREE.BufferGeometry(), n = m.P.length / 3, C = new Float32Array(n * 3), D = new Float32Array(n * 4), q = SCALE[kind];
  for (let i = 0; i < n; i++) {
    const x = m.P[i * 3], y = m.P[i * 3 + 1], z = m.P[i * 3 + 2], o = [m.N[i * 3], m.N[i * 3 + 1], m.N[i * 3 + 2]], e = .45 + .55 * (F ? shade(F, x, y, z, o, far) : 1), c = tone ? tone(x, y, z, o) : [1, 1, 1];
    C[i * 3] = c[0] * Math.pow(e, .75); C[i * 3 + 1] = c[1] * e; C[i * 3 + 2] = c[2] * Math.pow(e, 1.1); D[i * 4] = x * q + 3; D[i * 4 + 1] = y * q + 5; D[i * 4 + 2] = z * q + 7; D[i * 4 + 3] = c[3] ?? kind;
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('dk', new THREE.BufferAttribute(D, 4)); g.setIndex(m.I); g.computeBoundingSphere(); return g;
}
// only the half at x > 0 was made: the other half is its mirror picture. Points at x = 0 belong to both
export function twin(g) {
  const A = g.attributes, P = A.position.array, n = P.length / 3, to = new Int32Array(n), I = g.index.array, J = []; let m = n; for (let i = 0; i < n; i++) if (Math.abs(P[i * 3]) < 4e-4) { P[i * 3] = 0; to[i] = i; } else to[i] = m++;
  for (const k in A) { const w = A[k].itemSize, a = A[k].array, o = new a.constructor(m * w); o.set(a); for (let i = 0; i < n; i++) if (to[i] !== i) for (let j = 0; j < w; j++) { let v = a[i * w + j]; if (!j && (k === 'position' || k === 'normal')) v = -v; if (k === 'skinIndex' && v > 2) v = v > 11 ? v - 9 : v + 9; o[to[i] * w + j] = v; } g.setAttribute(k, new THREE.BufferAttribute(o, w)); }
  for (let i = 0; i < I.length; i++) J.push(I[i]); for (let i = 0; i < I.length; i += 3) J.push(to[I[i]], to[I[i + 2]], to[I[i + 1]]); g.setIndex(J); g.computeBoundingSphere(); return g;
}
// the other hand, the other foot
const flip = g => { const o = g.clone(); for (const k of ['position', 'normal']) { const a = o.attributes[k].array; for (let i = 0; i < a.length; i += 3) a[i] = -a[i]; } const I = o.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } o.computeBoundingSphere(); return o; };
// the same shape in another colour: everything but the colour is shared
const tinted = (g, color) => { const c = new THREE.Color(color), o = new THREE.BufferGeometry(), A = g.attributes, a = A.color.array, C = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { C[i] = a[i] * c.r; C[i + 1] = a[i + 1] * c.g; C[i + 2] = a[i + 2] * c.b; } for (const k in A) o.setAttribute(k, A[k]); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setIndex(g.index); o.boundingSphere = g.boundingSphere; return o; };

// ---------------------------------------------------------------- bones. sho, elb, hip and kne turn half as far as the joint they sit in: knees and elbows keep their thickness
export const BONES = ['hips', 'torso', 'head', 'armL', 'foreL', 'legL', 'shinL', 'footL', 'shoL', 'elbL', 'hipL', 'kneL', 'armR', 'foreR', 'legR', 'shinR', 'footR', 'shoR', 'elbR', 'hipR', 'kneR'];
const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const REST = { arm: ARM_OUT, leg: LEG_OUT };
const all = man(core, armS, legS);
function weigh(x, y, z) { // which bones hold this point, and how firmly
  const s = x < 0 ? 0 : 9, ax = Math.abs(x), [a, b] = inArm(ax, y), [l, m] = inLeg(ax, y), q = all.pick(x, y, z, .12), W = new Map(), add = (i, w) => { if (w > .002) W.set(i, (W.get(i) ?? 0) + w); };
  const three = (t, p, h, c, w) => { add(p, Math.max(0, 1 - 2 * t) * w); add(h, (1 - Math.abs(2 * t - 1)) * w); add(c, Math.max(0, 2 * t - 1) * w); };
  const dc = q[0].length ? sum(q[0], ax, y, z) : .3, da = q[1].length ? sum(q[1], a, b, z) : .3, dl = q[2].length ? sum(q[2], l, m, z) : .3;
  let wa = y > 1 || ax > .24 ? step(-.028, .028, dc - da) : 0, wl = y < 1 && ax < .25 ? step(-.04, .04, dc - dl) * step(.97, .86, y) : 0; if (b < -.16 && ax > .24) wa = 1; if (m < -.14 && ax < .25) wl = 1;
  const wc = 1 - Math.max(wa, wl);
  if (wa) { if (b > -.18) three(step(.07, -.1, b), B.torso, B.shoL + s, B.armL + s, wa); else three(step(-ELBOW + .055, -ELBOW - .055, b), B.armL + s, B.elbL + s, B.foreL + s, wa); }
  if (wl) { if (m > -.25) three(step(.08, -.13, m), B.hips, B.hipL + s, B.legL + s, wl); else if (m > -.66) three(step(-KNEE + .075, -KNEE - .075, m), B.legL + s, B.kneL + s, B.shinL + s, wl); else { const t = step(-KNEE - ANKLE + .045, -KNEE - ANKLE - .012, m); add(B.shinL + s, (1 - t) * wl); add(B.footL + s, t * wl); } }
  if (wc > .002) { const t = step(.9, 1.13, y), h = step(1.475, 1.565, y + z * .25); add(B.hips, (1 - t) * wc); add(B.torso, t * (1 - h) * wc); add(B.head, h * wc); }
  const e = [...W].sort((p, r) => r[1] - p[1]).slice(0, 4), t = e.reduce((p, r) => p + r[1], 0) || 1; return e.map(r => [r[0], r[1] / t]);
}
export const bind = (g, f) => { const P = g.attributes.position.array, n = P.length / 3, I = new Uint8Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).forEach(([b, w], k) => { I[i * 4 + k] = b; W[i * 4 + k] = w; }); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return g; };

// ---------------------------------------------------------------- the naked body
const bump = (x, y, z, c, r) => clamp(1 - Math.hypot(x - c[0], y - c[1], z - c[2]) / r);
const skinTone = (x, y, z) => { // redder at elbows, knees and shoulders, nothing on a body has exactly one colour
  const ax = Math.abs(x), [a, b] = inArm(ax, y), [l, m] = inLeg(ax, y), r = Math.max(bump(a, b, z, [0, -.29, .03], .05), bump(l, m, z, [0, -.43, -.045], .06), bump(ax, y, z, [.15, 1.45, .03], .13) * .6) * .5 + (n3(x * 22, y * 22, z * 22) - .5) * .14;
  const k = .97 + (n3(x * 5 + 9, y * 5, z * 5) - .5) * .12, p = bump(ax, y, z, [.112, 1.319, -.094], .014), q = Math.min(.75, p * 3); return [k * (1 + r * .12) * (1 - q * .22), k * (1 - r * .14) * (1 - q * .42), k * (1 - r * .16) * (1 - q * .4)];
};
// Which part of the body a point belongs to, so that what lies under clothes need not be drawn:
// 0 hips, 1 trunk, 2 neck, 3 shoulder, 4 upper arm, 5 elbow, 6 forearm, 7 wrist, 8 knee above, 9 knee below, 10 shin, 11 ankle
const place = (x, y) => { const ax = Math.abs(x), [, b] = inArm(ax, y), [, m] = inLeg(ax, y); if (ax > .2 && y > .95 || (ax > .15 && y > 1.33 && b < .03)) return b > -.16 ? 3 : b > -.265 ? 4 : b > -.4 ? 5 : b > -.5 ? 6 : 7; if (y > 1.462) return 2; if (y > 1) return 1; if (m > -.27) return 0; return m > -.4 ? 8 : m > -.58 ? 9 : m > -.79 ? 10 : 11; };
const bodyBase = far => once(`flesh${far}`, () => {
  const h = far ? .027 : .0145, F = after(all, (d, x, y) => { const ax = Math.abs(x); return Math.max(d, y - 1.598, ax > .3 ? -.54 - inArm(ax, y)[1] : -1, y < .2 ? -.862 - inLeg(ax, y)[1] : -1); });
  const g = twin(bind(finish(net(F, lines(-h / 2, h, h / 2, h, .72), lines(.03, h, 1.62), lines(-.18, h, .18)), all, SKIN, skinTone), weigh)), P = g.attributes.position.array; g.userData.place = Uint8Array.from({ length: P.length / 3 }, (_, i) => place(P[i * 3], P[i * 3 + 1])); return g;
});
export const bodySkin = (color, hidden, far) => once(`flesh${far},${color},${hidden}`, () => { // hidden: one bit for every place that clothes cover
  const b = bodyBase(far), g = tinted(b, color); if (!hidden) return g; const I = b.index.array, p = b.userData.place, l = [], h = i => hidden >> p[i] & 1; for (let i = 0; i < I.length; i += 3) if (!(h(I[i]) && h(I[i + 1]) && h(I[i + 2]))) l.push(I[i], I[i + 1], I[i + 2]); g.setIndex(l); return g;
});

// ---------------------------------------------------------------- hands. The origin is the middle of the grip, the arm comes from +y, the palm looks to -x
const finger = (l, r, k = .006) => l.slice(1).map((p, i) => rod(l[i], r[i], p, r[i + 1], k));
const wristS = loft([[.12, .0175, .025, .0245], [.075, .0194, .027, .0262], [.055, .0208, .03, .029], [.035, .0185, .031, .03]], .02); // thinner than the arm at the top, thicker at the bottom: the seam lies where they cross
const PALM = [[.085, .014, .022, .022], [.06, .016, .031, .03], [.035, .0145, .0385, .036], [.01, .0125, .041, .039], [-.008, .0105, .0385, .037], [-.018, .007, .034, .033]];
const FIST = [wristS, loft(PALM, .02, 2.5, .015), ell([-.004, .04, -.024], [.016, .026, .018], .014), ell([.001, .044, .014], [.014, .024, .022], .018),
  ...[-.033, -.0115, .01, .03].flatMap((z, i) => { const r = [.0102, .0106, .01, .009][i], q = [.97, 1.06, 1, .9][i]; return finger([[.024, .004, z], [.029, -.026 * q, z * .97], [.006, -.0425 * q, z * .95], [-.02, -.031 * q, z * .94], [-.0235, -.01, z * .93]], [r * 1.08, r * 1.08, r, r * .95, r * .86], .0035); }),
  ...finger([[-.002, .052, -.026], [-.018, .03, -.045], [-.031, .006, -.047], [-.034, -.016, -.036]], [.0145, .0125, .0115, .0098], .008)];
const HAND = [wristS, loft(PALM, .02, 2.5, .005), ell([-.007, .04, -.022], [.0135, .026, .018], .014), ell([-.006, .03, .022], [.01, .028, .014], .012),
  ...[-.03, -.0105, .0095, .0275].flatMap((z, i) => {
    const L = [[.041, .025, .021], [.045, .029, .022], [.042, .027, .022], [.033, .02, .019]][i], r = [.0092, .0096, .0091, .0081][i]; let a = .12 + i * .06, x = .007, y = -.006 + (i === 3 ? .007 : 0), q = z; const l = [[x, y + .02, z * .96]];
    for (const [j, h] of L.entries()) { l.push([x, y, q]); x -= Math.sin(a) * h; y -= Math.cos(a) * h; q += z * .02; a += [.45, .3, 0][j] + i * .05; } l.push([x, y, q]); return finger(l, [r, r * 1.06, r, r * .93, r * .82], .0045);
  }),
  ...finger([[-.004, .056, -.022], [-.014, .026, -.043], [-.021, -.002, -.052], [-.024, -.025, -.051]], [.0145, .0122, .0108, .0088], .009)];
// A stone that fills the hand, chipped on all sides. It is made in the space of the hand, so the fingers can be laid around its real surface
const ROCKAT = [-.0385, -.005, -.019], ROCKR = [.037, .043, .067], CHIPS = [[.2, .9, .35, .8], [-.75, .6, .1, .84], [-.95, -.1, .3, .83], [-.5, -.8, .25, .86], [-.35, .25, -.9, .84], [.45, -.2, -.9, .86], [-.2, -.6, -.75, .85], [-.4, .5, .78, .85], [-.1, -.5, .85, .87], [-.72, -.25, -.62, .87], [.25, .7, -.66, .85], [-.8, .35, -.45, .9]].map(([x, y, z, q]) => { const l = Math.hypot(x, y, z), n = [x / l, y / l, z / l]; return [...n, q * Math.hypot(n[0] * ROCKR[0], n[1] * ROCKR[1], n[2] * ROCKR[2])]; });
const STONE = after(lump([ell(ROCKAT, ROCKR)]), (d, x, y, z) => { const a = x - ROCKAT[0], b = y - ROCKAT[1], c = z - ROCKAT[2]; for (const [u, v, w, h] of CHIPS) d = carve(d, h - a * u - b * v - c * w, .005); return d + (n3(x * 55 + 3, y * 55, z * 55) - .5) * .0032 + (n3(x * 170, y * 170 + 9, z * 170) - .5) * .0011; });
export const stone = () => once('stoneheld', () => finish(net(STONE, lines(-.084, .0052, .008), lines(-.056, .0052, .046), lines(-.095, .0052, .056)), STONE, ROCK, (x, y, z, n) => { const t = .8 + n3(x * 34 + 2, y * 34, z * 34) * .34 + (n3(x * 150, y * 150, z * 150) - .5) * .14, w = step(.55, .8, n3(x * 20, y * 20 + 5, z * 20)); return [.3 * t * (1 + w * .1), .31 * t * (1 + w * .02), .315 * t * (1 - w * .12)]; }, .03));
const around = (a, z, r) => { const c = Math.cos(a), s = Math.sin(a); let R = .075; const q = STONE.pick(ROCKAT[0], ROCKAT[1], z, .2); for (let i = 0; i < 12; i++) R -= (STONE.at(q, ROCKAT[0] + c * R, ROCKAT[1] + s * R, z) - r) * .9; return [ROCKAT[0] + c * R, ROCKAT[1] + s * R, z]; }; // a point that lies r over the stone, in one direction
const lay = (from, a, way, parts) => parts.reduce((l, [h, z, r]) => { const p = l.at(-1); let q = p; for (let i = 0; i < 160; i++) { a += way * .02; q = around(a, z, r); if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) >= h) break; } l.push(q); return l; }, from); // bone after bone goes around it
const HOLD = [wristS, loft(PALM, .02, 2.5, .0125), ell([.002, .042, -.024], [.0145, .026, .018], .014), ell([.003, .036, .02], [.011, .028, .016], .014),
  ...[-.034, -.0118, .0102, .0305].flatMap((z, i) => { const L = [[.041, .025, .021], [.045, .029, .022], [.042, .027, .022], [.034, .021, .019]][i], r = [.0094, .0098, .0093, .0083][i], k = i === 3 ? .006 : 0; return finger(lay([[.0125, .02, z * .95], [.013, -.004 + k, z]], -.05, -1, L.map((h, j) => [h, z * (1 + .05 * j), r * .86])), [r, r * 1.08, r, r * .94, r * .84], .0042); }),
  ...finger(lay([[.001, .056, -.02]], 1.0, 1, [[.037, -.039, .0105], [.03, -.044, .0098], [.024, -.045, .0088]]), [.0148, .0126, .0112, .0092], .009)];
const handTone = (x, y, z, n) => { const r = y < .012 ? .5 + .5 * clamp(-y / .03) : .5 * clamp((.055 - y) / .043), p = n[0] < -.35 && y < .045 ? .5 : 0; return [.97 + r * .05, .97 - r * .1 - p * .02, .97 - r * .12]; };
const handBase = (open, far, g) => once(`hand${open}${far}${g}`, () => { const f = after(lump([FIST, HAND, HOLD][open]), (d, x, y) => Math.max(d - g + (g ? 0 : .008 * step(.035, .082, y)), y - (g ? .085 : .082))), h = far ? .0095 : open > 1 ? .004 : .0046; return finish(net(f, lines(open > 1 ? -.115 : -.075, h, .06), lines([-.07, -.12, -.085][open], h, .1), lines(-.08, h, .065)), f, g > .005 ? IRON : g ? HIDE : SKIN, g ? null : handTone, .02); });
export const hand = (color, open, side, far, glove = 0) => once(`hand${color}${open}${side}${far}${glove}`, () => { const g = tinted(handBase(open, far, glove), color); return side < 0 ? flip(g) : g; });

// ---------------------------------------------------------------- feet. The origin is the ankle, the toes point to -z, the big toe is at -x
const heelS = loft([[.05, .028, .032, .035], [.015, .0298, .0345, .0375], [-.01, .0328, .0385, .041], [-.03, .033, .041, .043]], .03);
const FOOT = [heelS, ell([0, -.042, .03], [.03, .034, .036], .03), rod([-.002, -.028, -.015], .031, [-.004, -.05, -.095], .0225, .03), ell([-.0035, -.054, -.11], [.0435, .0195, .04], .02), rod([.018, -.056, .015], .0175, [.028, -.06, -.095], .015, .02), ell([-.026, -.04, .006], [.013, .014, .03], .02),
  rod([-.0265, -.0575, -.135], .0145, [-.024, -.061, -.17], .0128, .012), ...[[-.0035, -.172], [.0125, -.166], [.0265, -.154], [.0385, -.139]].map(([x, z], i) => rod([x * .9 + .002, -.055, -.118 + i * .006], .0098, [x, -.0655, z], .0088 - i * .0005, .007)), ell([-.012, -.078, -.03], [.013, .012, .04], .012, 0, true)];
const footBase = far => once(`foot${far}`, () => { const F = after(lump(FOOT), (d, x, y) => carve(Math.max(d, y - .02), y + SOLE, .008)), h = far ? .012 : .0058; return finish(net(F, lines(-.06, h, .065), lines(-.09, h, .04), lines(-.2, h, .085)), F, SKIN, (x, y, z) => { const r = (z < -.13 || z > .045 ? .6 : .2) * clamp(-y / .03); return [.97, .97 - r * .1, .97 - r * .11]; }, .02); });
export const foot = (color, side, far) => once(`foot${color}${side}${far}`, () => { const g = tinted(footBase(far), color); return side < 0 ? flip(g) : g; });

// ---------------------------------------------------------------- the head. The origin is the bottom of the neck
export const EYES = [.0315, .1475, -.0795], LID = .0138;
const UP = [[0, .0845, -.0985], [.011, .0865, -.0965], [.026, .0805, -.083]], LOW = [[0, .0745, -.0965], [.012, .0755, -.0935], [.025, .0795, -.0825]];
const SKULL = [
  loft(THROAT.map(r => [r[0] - NECK, r[1] - .001, r[2] - .001, r[3] - .001, r[4]]), .03),
  ell([0, .182, .016], [.0755, .081, .094], .03), ell([0, .165, -.03], [.0655, .072, .0655], .035), ell([0, .115, -.035], [.056, .062, .056], .03), // brain case, forehead, middle of the face
  rod([.0515, .128, .01], .0135, [.0445, .0725, -.002], .013, .035), rod([.0445, .0725, -.002], .013, [.0145, .0415, -.07], .0155, .03), ell([0, .07, -.035], [.046, .034, .046], .028), ell([.0385, .098, -.028], [.0235, .032, .036], .03), ell([0, .041, -.0775], [.0215, .0145, .0155], .018), // jaw and chin
  ell([.047, .1205, -.057], [.0225, .0125, .0215], .022, -.25), rod([.052, .123, -.045], .0075, [.07, .131, .004], .0065, .02), ell([.0335, .094, -.062], [.018, .022, .02], .025), // cheekbone, cheek
  rod([.009, .166, -.0905], .0085, [.0465, .1665, -.076], .0075, .02), ell([0, .205, -.07], [.042, .028, .025], .035), // brow
  ell([.031, .1465, -.095], [.0175, .0125, .0155], .016, .05, true), // the hollow of the eye
  rod([0, .156, -.0895], .0062, [0, .1195, -.1125], .0078, .014), ell([0, .1135, -.1135], [.0088, .0082, .0108], .01), ell([.0115, .1095, -.1025], [.0068, .0068, .0112], .008), // nose
  ell([0, .081, -.0765], [.0275, .0205, .0195], .022), ell([.0062, .1035, -.1055], [.0032, .0035, .0058], .004, 0, true), rod([0, .1005, -.1045], .0022, [0, .091, -.101], .0026, .006, true),
  ...[0, 1].map(i => rod(UP[i], [.0046, .0048][i], UP[i + 1], [.0048, .0026][i], .007)), ...[0, 1].map(i => rod(LOW[i], [.0062, .0056][i], LOW[i + 1], [.0056, .0026][i], .007)), // lips
  rod([0, .0797, -.1042], .0014, [.012, .0803, -.1003], .0014, .005, true), rod([.012, .0803, -.1003], .0014, [.027, .08, -.0872], .0012, .005, true), rod([0, .0597, -.0955], .0024, [.012, .0605, -.0895], .0014, .016, true),
  ell(EYES, [LID, LID, LID], .007), ell([EYES[0], EYES[1] - .0005, -.0955], [.0142, .0039, .0145], .0016, -.08, true), // the eyelids lie around the ball
  ell([.0765, .1375, .0155], [.0062, .0305, .0185], .008, -.2), ell([.0835, .1395, .0135], [.0062, .0215, .0115], .005, -.2, true), rod([.0775, .1235, .0035], .0035, [.078, .134, .003], .0035, .005), ell([.0745, .112, .009], [.0055, .0085, .0078], .006), // ear
];
const seg = (p, a, b) => { const d = b.map((v, i) => v - a[i]), q = p.map((v, i) => v - a[i]), t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t); };
const faceTone = (x, y, z) => {
  const ax = Math.abs(x), p = [ax, y, z], up = Math.min(seg(p, UP[0], UP[1]), seg(p, UP[1], UP[2])), lo = Math.min(seg(p, LOW[0], LOW[1]), seg(p, LOW[1], LOW[2])), lip = z < -.07 ? Math.max(step(.0078, .0052, up), step(.0088, .0062, lo)) : 0, gap = z < -.08 && ax < .027 ? step(.003, .0006, Math.abs(y - (.0799 + ax * .01))) * step(.028, .02, ax) : 0;
  const red = Math.max(bump(ax, y, z, [.044, .106, -.07], .04) * .8, bump(ax, y, z, [0, .11, -.115], .026), ax > .072 && y > .1 && y < .18 ? .8 : 0) + (n3(x * 45, y * 45, z * 45) - .5) * .16, eye = bump(ax, y, z, [.031, .1385, -.086], .022) * .6;
  const lash = z < -.083 && Math.abs(ax - .0315) < .0165 ? step(.0022, .0006, Math.abs(y - (EYES[1] + .0048 - ((ax - .0315) / .0145) ** 2 * .0045))) : 0, d = (1 - eye * .16) * (1 - gap * .62) * (1 - lash * .72) * (.97 + (n3(x * 12, y * 12, z * 12) - .5) * .08);
  return [d * (1 + red * .07 - lip * .1), d * (1 - red * .14 - lip * .36 - eye * .05), d * (1 - red * .15 - lip * .3)];
};
const headBase = far => once(`head${far}`, () => {
  const F = after(lump(SKULL, true), (d, x, y) => Math.max(d, .004 - y)), m = far ? net(F, lines(-.0044, .0088, .0044, .0088, .096), lines(-.004, .0088, .278), lines(-.135, .0088, .125))
    : net(F, lines(-.0014, .0028, .0014, .0028, .052, .0065, .07, .0038, .094), lines(-.004, .01, .048, .006, .066, .0026, .0745, .0017, .085, .0028, .12, .0045, .132, .0021, .163, .006, .18, .0105, .278), lines(-.135, .0032, -.068, .0075, -.01, .0052, .036, .0115, .125)); return twin(finish(m, F, SKIN, faceTone, .03));
});
// how far the scalp, the cheeks and the jaw are from a point inside the head, in one direction. Hair and beards grow on it
const SCALP = lump(SKULL.slice(1, 12), true);
export function scalp(x0, y0, z0, dx, dy, dz) { let r = .17; const q = SCALP.pick(x0, y0, z0, .3); for (let i = 0; i < 14; i++) { const d = SCALP.at(q, x0 + dx * r, y0 + dy * r, z0 + dz * r); r -= d * .95; if (Math.abs(d) < 3e-4) break; } return r; }
export const headSkin = (color, far) => once(`head${color}${far}`, () => tinted(headBase(far), color));

// ---------------------------------------------------------------- clothes that bend: the body a little thicker, cut off at the hems
const HANG = TRUNK.map(q => { const t = step(1.36, 1.2, q[0]) * step(.97, 1.04, q[0]); return [q[0], q[1] + (.161 - q[1]) * t, q[2] + (.112 - q[2]) * t, q[3], q[4]]; }); // cloth does not follow the waist: it hangs straight down from the chest
const LOOSE = { trunk: [loft(HANG, .02, 2.25), core[1], core[2], core[3], ell([.084, 1.352, -.06], [.09, .062, .044], .06), core[5], core[6], ell([.076, .885, .052], [.08, .08, .06], .04)], flat: [core[0], core[1], core[2], core[5], core[6], ell([.076, .885, .052], [.08, .08, .06], .04)], arm: [armS[0], armS[1]] }, folds = (x, y, z, f, a) => (n3(Math.abs(x) * f + 3, y * f * .3, z * f) * .7 + n3(Math.abs(x) * f * 1.9 + 7, y * f * 1.1, z * f * 1.9) * .3 - .5) * a;
// cut(x, y, z, b along the arm, m along the leg) is above 0 where the cloth ends
const SKIRT = [[.16, .04, .05, .05], [.09, .082, .084, .088], [.03, .107, .107, .112], [-.1, .111, .113, .113], [-.36, .111, .113, .112]]; // shirts hang over the trousers
const CLOTHES = {
  shorts: { kind: WEAVE, g: .011, fold: .016, leg: [[.16, .04, .05, .05], [.09, .074, .078, .083], [.03, .093, .096, .102], [-.1, .1, .102, .103], [-.2, .1, .1, .099], [-.36, .102, .102, .1]], cut: (x, y, z, b, m) => Math.max(y - 1.018, -.315 - m), tone: (x, y, z, b, m) => y > .988 || m < -.298 ? .72 : 1 },
  pants: { kind: HIDE, g: .012, fold: .009, leg: [[.16, .04, .05, .05], [.09, .076, .078, .084], [.03, .089, .093, .101], [-.1, .0935, .098, .099], [-.22, .086, .092, .09], [-.43, .069, .071, .069], [-.6, .063, .058, .074], [-.8, .052, .054, .058], [-.87, .05, .052, .056]], cut: (x, y, z, b, m) => Math.max(y - 1.04, -.815 - m), tone: (x, y, z, b, m, n) => m < -.79 ? .75 : Math.abs(n[2]) < .16 && x > .08 && m < -.06 ? .82 : 1 },
  shirt: { kind: HIDE, g: .0115, fold: .008, cut: (x, y, z, b) => Math.max(.87 - y, y - 1.462 + z * .3, -.205 - b), tone: (x, y, z, b) => y < .892 || b < -.185 ? .72 : y > 1.452 - z * .3 ? .7 : 1 },
  mail: { kind: MAIL, g: .0135, fold: .004, cut: (x, y, z, b) => Math.max(.8 - y, y - 1.475 + z * .2, -.43 - b) },
  under: { flat: true, kind: WEAVE, g: .008, fold: .004, cut: (x, y, z, b) => Math.max(.86 - y, y - 1.475 + z * .2, -.31 - b) },
  undermail: { kind: MAIL, g: .009, fold: .003, cut: (x, y, z, b) => Math.max(.84 - y, y - 1.475 + z * .2, -.31 - b) },
};
CLOTHES.tucked = { ...CLOTHES.pants, cut: (x, y, z, b, m) => Math.max(y - 1.04, -.585 - m), tone: undefined }; // trousers in boots
const clothBase = (name, far, kind) => once(`cloth${name}${far}${kind}`, () => {
  const c = CLOTHES[name], low = !!c.leg, base = man(c.flat ? LOOSE.flat : LOOSE.trunk, low ? [] : LOOSE.arm, [loft(c.leg ?? SKIRT, .02)], low ? .05 : .035), arm = (x, y) => !low && x > .16 ? inArm(x, y)[1] : 1, leg = (x, y) => low ? inLeg(x, y)[1] : 1;
  const F = after(base, (d, x, y, z) => { const ax = Math.abs(x); return carve(d - (low && y < .9 ? c.g * clamp((y - .8) / .1) : c.g) + folds(x, y, z, 17, c.fold), -c.cut(ax, y, z, arm(ax, y), leg(ax, y)), .006); }, .05), h = far ? .028 : .0135;
  const m = net(F, lines(-h / 2, h, h / 2, h, low ? .3 : .66), low ? lines(name === 'shorts' ? .54 : .04, h, 1.06) : lines(.78, h, 1.53), lines(-.21, h, .21));
  return twin(bind(finish(m, F, kind, (x, y, z, n) => { const ax = Math.abs(x), t = (c.tone?.(ax, y, z, arm(ax, y), leg(ax, y), n) ?? 1) * (1 - folds(x, y, z, 17, .3)); return [t, t, t]; }), weigh));
});
export const cloth = (name, color, far, kind = CLOTHES[name].kind) => once(`cloth${name}${color}${far}${kind}`, () => tinted(clothBase(name, far, kind), color));
// Boots are stiff and are worn around the ankle; their shafts belong to the shin
const BOOT = [ell([0, -.04, .028], [.04, .042, .046], .03), rod([-.002, -.024, -.02], .04, [-.003, -.046, -.11], .031, .03), ell([-.003, -.05, -.13], [.05, .028, .062], .03), rod([.012, -.055, .01], .03, [.016, -.058, -.1], .026, .02), loft([[.06, .0465, .05, .056], [0, .0435, .05, .054], [-.04, .04, .05, .05]], .03)];
export const boot = (color, side, far, kind = HIDE) => once(`boot${color}${side}${far}${kind}`, () => {
  const F = after(lump(BOOT), (d, x, y) => carve(Math.max(d + folds(x, y, 0, 40, .003), y - .03), y + SOLE, .005)), h = far ? .014 : .0075, g = tinted(finish(net(F, lines(-.07, h, .07), lines(-.09, h, .045), lines(-.215, h, .1)), F, kind, (x, y) => { const t = y < -.058 ? .34 : 1; return [t, t, t, y < -.058 ? GRIT : kind]; }, .02), color); return side < 0 ? flip(g) : g;
});
export const shaft = (color, far, kind = HIDE, top = -.12) => once(`shaft${color}${far}${kind}${top}`, () => {
  const r = LEG.map(q => [q[0] + KNEE, q[1] + .022, q[2] + .021, q[3] + .019]).filter(q => q[0] < .02 && q[0] > -.48), F = after(lump([loft(r, .02)]), (d, x, y, z) => carve(d + folds(x, y, z, 30, .004), Math.min(top - y, y + ANKLE + .02), .006)), h = far ? .025 : .013;
  return tinted(finish(net(F, lines(-.09, h, .09), lines(-.45, h, top + .02), lines(-.09, h, .1)), F, kind, (x, y) => { const t = y > top - .02 ? .8 : 1; return [t, t, t]; }, .03), color);
});

// ---------------------------------------------------------------- the forearm seen in first person: near the wrist it follows the hand (bone 0), further up the arm (bone 1)
export const viewArm = (color, mail = 0, glove = 0) => once(`view${color}${mail},${glove}`, () => { // origin: the middle of the grip, the elbow is at +y. glove: the colour of its wrist
  const F = after(lump(armS), (d, x, y) => Math.max(d - mail * .012 - (glove ? .004 * step(-.4, -.46, y) : 0) + (mail ? 0 : .006 * step(-.25, -.2, y)), y + .2, (mail ? -.43 : -.54) - y)), g = finish(net(F, lines(-.07, .009, .07), lines(-.6, .009, -.19), lines(-.07, .009, .07)), F, mail ? MAIL : SKIN, (x, y, z) => { const r = mail ? 0 : (n3(x * 30, y * 30, z * 30) - .5) * .1; return [1 + r * .1, 1 - r, 1 - r]; }, .03); g.translate(0, ELBOW + GRIP, 0);
  const o = tinted(bind(g, (x, y) => { const t = step(.165, .088, y); return [[0, t], [1, 1 - t]]; }), color); if (glove) { const a = new THREE.Color(color), b = new THREE.Color(glove), C = o.attributes.color.array, P = o.attributes.position.array; for (let i = 0; i < C.length; i += 3) if (P[i + 1] < .17) { C[i] *= b.r / a.r; C[i + 1] *= b.g / a.g; C[i + 2] *= b.b / a.b; } } return o;
});
export { TRUNK, ARM, LEG };
