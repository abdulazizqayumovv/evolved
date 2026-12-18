// Birds and fish. Their bodies are shaped from bones and muscles like those of the big animals (see beast.js). Birds are then
// covered with feathers one by one, each lying over the next; fish get scales, gills and fins with rays. Animals look towards -z.
import * as THREE from 'three';
import { Build, FUR, SKIN, HIDE, SCALY, n3, once } from './build.js';
import { ell, rod, lump, after, lines, finish, twin, clamp, step } from './flesh.js';
import { along, half, mixc, rgb } from './beast.js';
import { net } from './mesh.js';

const rnd = (i, k = 1) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1, hex = c => new THREE.Color(c[0], c[1], c[2]);
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, flat = (d, n) => { const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; return unit([d[0] - n[0] * k, d[1] - n[1] * k, d[2] - n[2] * k]); };
const at = (F, x, y, z) => F.at(F.pick(x, y, z, .06), x, y, z);

// ---------------------------------------------------------------- feathers: strips for locks() in fur.js, the shader draws vane and shaft
// Covers a skin. f(x, y, z, n) tells for every point: [distance to the next feather, length, half width, which way, colour, how far it stands off] or nothing
function cover(g, F, f, barbs = 16) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => rnd(a, 3) - rnd(b, 3)), cells = new Map(), out = [], S = .03, key = (a, b, c) => (a + 99) * 40000 + (b + 99) * 200 + c + 99;
  for (const i of order) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], m = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], q = f(...p, m); if (!q) continue; const [gap, l, w, way, c, up = .006] = q, [a, b, e] = p.map(v => Math.floor(v / S)); let free = true;
    for (let u = -1; u < 2 && free; u++) for (let v = -1; v < 2 && free; v++) for (let t = -1; t < 2 && free; t++) for (const o of cells.get(key(a + u, b + v, e + t)) ?? []) if ((o[0] - p[0]) ** 2 + (o[1] - p[1]) ** 2 + (o[2] - p[2]) ** 2 < gap * gap) { free = false; break; }
    if (!free) continue; const k = key(a, b, e); (cells.get(k) ?? cells.set(k, []).get(k)).push(p);
    const d = flat(way, m), L = l * (.85 + rnd(i, 4) * .3), s = (rnd(i, 5) - .5) * .25, x = [d[1] * m[2] - d[2] * m[1], d[2] * m[0] - d[0] * m[2], d[0] * m[1] - d[1] * m[0]], r = unit([0, 1, 2].map(j => d[j] + x[j] * s));
    out.push([[[-.15, 0], [.45, .55], [1, 1]].map(([t, h]) => { const o = p.map((v, j) => v + r[j] * L * t), e = at(F, ...o), lift = .0012 + h * up * (.6 + rnd(i, 6) * .8); return [...o.map((v, j) => v - m[j] * (clamp(e, -.03, .03) - lift)), w]; }), m, c, barbs + rnd(i, 7) * .99]);
  } return out;
}
// moves strips, and mirrors them when k is -1
export const shift = (l, [x, y, z], k = 1) => l.map(([pts, out, c, s]) => [pts.map(p => [(p[0] + 0) * k + x, p[1] + y, p[2] + z, p[3]]), [out[0] * k, out[1], out[2]], c, s]);
const scaled = (l, s) => l.map(([pts, ...r]) => [pts.map(p => p.map(v => v * s)), ...r]);
const shaky = (c, i, a = .16) => c.map(v => v * (1 - a / 2 + a * rnd(i, 9)));

// ---------------------------------------------------------------- hens and cocks
const henParts = cock => [
  along(cock ? [[-.215, .03, .04, .05, .4], [-.185, .08, .09, .105, .385], [-.11, .115, .125, .14, .365], [0, .122, .118, .145, .35], [.1, .1, .1, .118, .355], [.18, .066, .075, .075, .38], [.24, .036, .045, .045, .41]]
    : [[-.2, .03, .04, .05, .365], [-.175, .082, .085, .1, .355], [-.1, .118, .112, .138, .345], [0, .132, .118, .155, .338], [.1, .118, .112, .14, .342], [.18, .08, .085, .09, .368], [.245, .04, .05, .05, .4]], .03),
  rod([0, .41, -.12], .074, [0, .5, -.16], .044, .07), rod([0, .5, -.16], .042, [0, .57, -.176], .031, .04),
  ell([0, .583, -.188], [.0295, .032, .041], .02), ell([0, .572, -.212], [.0205, .021, .024], .015),
  rod([.06, .25, .01], .05, [.063, .19, .012], .03, .05), // thigh
];
const henSkin = cock => lump(henParts(cock), true);
const COMB = {
  hen: lump([rod([0, .602, -.232], .0055, [0, .622, -.19], .0065, .01), rod([0, .622, -.19], .0065, [0, .614, -.152], .005, .01), ...[[-.224, .634], [-.207, .65], [-.188, .655], [-.169, .648], [-.152, .634]].map(([z, y], i) => rod([0, .612, z + .003], .0085, [0, y - .006, z + (i - 2) * .003], .0026, .009)),
    ell([.027, .571, -.199], [.0065, .017, .0165], .008), ell([.011, .537, -.222], [.0052, .0185, .0095], .006)], true),
  cock: lump([rod([0, .602, -.24], .0075, [0, .632, -.195], .0095, .012), rod([0, .632, -.195], .0095, [0, .612, -.128], .006, .012), ...[[-.24, .638], [-.222, .656], [-.2, .666], [-.176, .665], [-.152, .655], [-.13, .637]].map(([z, y], i) => rod([0, .618, z + .004], .0125, [0, y, z + (i - 1) * .004], .0038, .012)),
    ell([.0265, .566, -.203], [.006, .016, .0165], .008), ell([.012, .526, -.224], [.0062, .029, .013], .008)], true),
};
const LOOKS = {
  chicken: { cock: 0, s: 1, body: [0xa4622f, 0xb97a42], low: 0xc79a66, neck: [0xb06a2c, 0xd39a55], back: [0x8a4d24, 0xa6652f], tail: [0x4a2d1c, 0x2a1c16], wing: [0x8f5227, 0xa9682f], quill: [0x6d4022, 0x3b261a] },
  rooster: { cock: 1, s: 1.18, body: [0x17211c, 0x24332a], low: 0x1a1a17, neck: [0xc9671a, 0xe9a637], back: [0x7c2412, 0xa83c16], tail: [0x0d2a20, 0x12463a], wing: [0x8e2d14, 0x6f2212], quill: [0x163a30, 0x9a5a22] },
};
const henBase = cock => once(`hen${cock}`, () => { const F = henSkin(cock); return twin(finish(net(after(F, (d, x, y) => Math.max(d, .165 - y)), half(.0105, .16), lines(.15, .0105, .49, .0065, .63), lines(-.25, .0065, -.14, .0105, .27)), F, FUR, null, .06)); });
const fowl = kind => {
  const o = LOOKS[kind], C = k => Array.isArray(o[k]) ? o[k].map(rgb) : rgb(o[k]), cock = o.cock, s = o.s, F = henSkin(cock), body = C('body'), neck = C('neck'), back = C('back'), tail = C('tail'), wing = C('wing'), quill = C('quill'), low = C('low'), red = rgb(0xa8201a), horn = 0xb98f4a, PIV = [.1, .37, 0];
  const onNeck = (y, z) => step(.415, .47, y - z * .25 - .04) , colour = (x, y, z, n, t) => { const c = mixc([...body[0]], body[1], t); mixc(c, low, step(.0, -.8, n[1]) * step(.36, .26, y) * .7); if (z > -.06 || n[1] > .5) mixc(c, mixc([...back[0]], back[1], t), step(.1, .6, n[1])); mixc(c, mixc([...neck[0]], neck[1], t), onNeck(y, z)); return c; };
  const bare = (x, y, z) => z < -.197 && y > .545 && y < .6 || y > .55 && Math.hypot(Math.abs(x) - .028, y - .574, z + .199) < .02;
  const dress = () => twice(cover(henBase(cock), F, (x, y, z, n) => {
    if (x < -.0005 || y < .205 || bare(x, y, z)) return; const t = rnd(Math.round(x * 9e3 + y * 7e3 + z * 5e3), 2), k = onNeck(y, z), c = hex(shaky(colour(x, y, z, n, t), x * 999 + y * 777, .2)), head = step(.53, .56, y), way = [x * .6 * k, -.18 - k * .95, 1 - k * .75]; if (head > .5) return [.0062, .014, .0052, [0, -.45, 1], c, .0018];
    if (cock && k > .35) return [.0105, .085, .0058, way, [hex(shaky(neck[0], x * 999, .25)), hex(shaky(neck[1], z * 999, .2))], .009]; if (cock && y > .395 && z > .06) return [.0125, .1, .0062, [x * 3, -.55, 1], [hex(back[1]), hex(neck[0])], .01]; // hackle and saddle of the cock
    return [.0155 - k * .003, .05 + (z > .1 ? .012 : 0), .0125 - k * .0035, way, [c, c.clone().multiplyScalar(n[1] < -.4 ? 1 : cock ? 1.5 : 1.22)], .005]; }));
  // a folded wing: small feathers at the shoulder, then longer and longer ones. Its points are found on the side of the body
  const side = (y, z) => { let x = .2; for (let i = 0; i < 9; i++) x -= clamp(at(F, x, y, z) - .006, -.05, .05); return Math.max(.035, x); }, layer = (a, y0, z0, l, w, up, c, i) => { const d = [0, -Math.sin(a), Math.cos(a)]; return [[0, .34, .7, 1].map((t, j) => { const y = y0 + d[1] * l * t, z = z0 + d[2] * l * t; return [side(y, z) + up + t * .003 - PIV[0], y - PIV[1], z - PIV[2], w]; }), [1, .12, .1], c, 22 + rnd(i, 8) * .9]; };
  const folded = () => { const L = [], row = (n, a, b, l, w, up, t, f) => { for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0; L.push(layer(t + (rnd(i, 11) - .5) * .06, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, l * (.94 + rnd(i, 12) * .12), w, up + k * .0006, f(i, k), L.length)); } }, two = (a, b, i) => [hex(shaky(a, i, .2)), hex(shaky(b, i + 5, .2))];
    row(6, [.318, .03], [.35, .055], .155, .011, .0015, .02, i => two(quill[1], quill[1], i)); row(10, [.4, .035], [.31, -.01], .125, .0135, .004, .1, i => two(quill[0], cock ? quill[1] : wing[0], i)); row(9, [.412, -.0], [.305, -.045], .075, .0135, .0085, .16, i => cock ? two(tail[0], tail[1], i) : two(wing[0], wing[1], i));
    row(8, [.415, -.03], [.31, -.068], .058, .0135, .0115, .2, i => two(wing[0], wing[1], i)); row(7, [.412, -.058], [.32, -.088], .045, .013, .0135, .24, i => two(wing[1], wing[0], i)); row(6, [.405, -.082], [.335, -.105], .036, .012, .0145, .28, i => two(wing[0], wing[1], i)); return L; };
  const fan = () => { const L = []; if (!cock) for (let i = 0; i < 14; i++) { const k = Math.floor(i / 2) / 6, q = i % 2 ? 1 : -1, l = .15 - k * .03, up = 1.02 - k * .55; L.push([[0, .4, .75, 1].map(t => [q * (.006 + k * .02 + t * (.012 + k * .05)), .405 - k * .02 + Math.sin(up) * l * t - t * t * .012, .195 + Math.cos(up) * l * t, .017]), [q, .25, -.1], [hex(tail[0]), hex(shaky(tail[1], i))], 30 + rnd(i) * .9]); }
    else for (let i = 0; i < 16; i++) { const k = Math.floor(i / 2) / 7, q = i % 2 ? 1 : -1, r = .2 - k * .1, w = .017 - k * .004, x = q * (.006 + k * .03); L.push([[[x, .41 - k * .015, .19, w], [x * 1.3 + q * .006, .41 + r * 1.0, .215 + r * .28, w], [x * 1.5 + q * .012, .41 + r * 1.22, .215 + r * .95, w], [x * 1.6 + q * .016, .41 + r * .82, .215 + r * 1.62, w * .95], [x * 1.6 + q * .018, .41 + r * .1, .215 + r * 1.95, w * .7]], [q, .1, -.1], [hex(tail[0]), hex(shaky(tail[1], i, .4))], 46 + rnd(i) * .9]); } return L; };
  return {
    s, legs: [[-.065, .22 * s, .01], [.065, .22 * s, .01]], wings: [[.1 * s, .37 * s, 0], [-.1 * s, .37 * s, 0]],
    body: b => {
      b.take(henBase(cock), (x, y, z, n, c) => { const q = colour(x, y, z, n, .4), f = bare(x, y, z) ? 1 : 0; mixc(q, red, f); return [c * q[0] * .8, c * q[1] * .8, c * q[2] * .8]; }, s); const M = COMB[cock ? 'cock' : 'hen'];
      b.take(once(`comb${cock}`, () => twin(finish(net(M, half(.0034, .045), lines(.48, .0036, .7), lines(-.26, .0036, -.1)), M, SKIN, (x, y, z) => { const k = .75 + .4 * n3(x * 260, y * 260, z * 260); return [red[0] * 1.35 * k, red[1] * k, red[2] * k]; }, .012))), null, s);
      b.as(SKIN); for (const q of [[[0, .577, -.222, .0115], [0, .576, -.243, .0088], [0, .568, -.259, .005], [0, .558, -.2645, .0012]], [[0, .566, -.22, .0085], [0, .565, -.239, .0062], [0, .562, -.252, .002]]]) b.pipe(horn, q.map(p => p.map(v => v * s)), { n: 10, sub: 4 });
      for (const q of [-1, 1]) { b.ico(0x2a1608, .0016 * s, 1, 0, q * .0052 * s, .579 * s, -.243 * s); eye(b, [q * .0275 * s, .5795 * s, -.2025 * s], [q, .08, -.32], .0066 * s, 0xc9651c, .5); }
    },
    leg: b => {
      const c = 0xc79336, y = -.212 * s; b.as(HIDE); b.pipe(c, [[0, -.02 * s, .004, .0125], [0, -.075 * s, .012, .0088], [0, y + .05, .01, .0082], [0, y + .016, .002, .0105]], { n: 10, sub: 4 });
      for (const [a, l] of [[-34, .074], [0, .086], [34, .074], [172, .04]]) { const X = Math.sin(a * Math.PI / 180), Z = -Math.cos(a * Math.PI / 180); b.as(HIDE).pipe(c, [[0, y + .016, .002, .0095], [X * l * .3, y + .0135, Z * l * .3, .0072], [X * l * .62, y + .0085, Z * l * .62, .0066], [X * l * .9, y + .008, Z * l * .9, .0062]], { n: 9, sub: 4 }); b.as(SKIN).pipe(0x8c7a5c, [[X * l * .86, y + .0105, Z * l * .86, .0045], [X * l * 1.06, y + .009, Z * l * 1.06, .003], [X * l * 1.2, y + .001, Z * l * 1.2, .0008]], { n: 7, sub: 3 }); }
      if (cock) b.as(SKIN).pipe(0xcdbb95, [[0, y + .052, .014, .0065], [0, y + .054, .034, .0045], [0, y + .064, .052, .0008]], { n: 7, sub: 3 });
    },
    wing: b => { b.as(FUR).ico(o.wing[0], .055 * s, 3, 0, -.004 * s, -.015 * s, -.015 * s, 0, 0, 0, .25, .8, 1.3); },
    fine: { body: () => scaled(dress(), s) }, long: { body: () => scaled(fan(), s), wing: () => scaled(folded(), s), leg: () => scaled(cuff(cock ? body : [low, body[1]]), s) },
  };
};
const twice = l => l.flatMap(p => [p, ...shift([p], [0, 0, 0], -1)]);
const cuff = c => { const L = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 11; i++) { const a = (i + r * .5) / 11 * 6.283, x = Math.cos(a), z = Math.sin(a), R = .034 - r * .006, y = .0 - r * .021; L.push([[[x * R, y + .012, z * R + .002, .0115], [x * (R + .002), y - .016, z * (R + .002) + .003, .0115], [x * (R - .004), y - .044, z * (R - .004) + .004, .0105]], [x, .1, z], hex(shaky(mixc([...c[0]], c[1], rnd(i + r * 11)), i + r * 5)), 14 + rnd(i + r * 11) * .9]); } return L; }; // feathers around the thigh
// an eyeball that looks to the side: pupil, ring, and a dark rim
function eye(b, p, way, r, iris, pupil) { const d = unit(way), col = new THREE.Color(iris), was = b.tint, k = b.k; b.as(SKIN).tint = (v, n, q) => { const t = Math.acos(clamp(n.x * d[0] + n.y * d[1] + n.z * d[2], -1, 1)); if (t < pupil) q.setRGB(.006, .005, .005); else if (t > 1.15) q.copy(col).multiplyScalar(.12); else q.copy(col).multiplyScalar(t < pupil + .1 ? .5 : 1); }; b.put(new THREE.SphereGeometry(r, 20, 14).toNonIndexed(), iris, ...p, 0, 0, 0, 1, 1, 1, 0); b.tint = was; const h = [0, .5, -.6].map((v, i) => v + d[i]), H = unit(h); b.ico(0xffffff, r * .14, 1, 0, p[0] + H[0] * r * .97, p[1] + H[1] * r * .97, p[2] + H[2] * r * .97); b.as(k); }

// ---------------------------------------------------------------- the gull
const GULL = lump([
  along([[-.185, .03, .035, .04, .3], [-.15, .07, .07, .08, .285], [-.06, .098, .09, .108, .258], [.05, .098, .085, .1, .25], [.15, .076, .066, .07, .25], [.25, .042, .036, .036, .255], [.33, .016, .014, .014, .258]], .03),
  rod([0, .292, -.125], .068, [0, .372, -.19], .045, .05), ell([0, .402, -.226], [.0375, .041, .053], .025), ell([0, .396, -.265], [.022, .0225, .026], .02), rod([.045, .2, .04], .035, [.045, .165, .038], .02, .04),
], true);
const gullBase = () => once('gull', () => twin(finish(net(GULL, half(.0095, .13), lines(.13, .0095, .31, .0075, .42), lines(-.32, .0075, -.18, .0105, .35)), GULL, FUR, null, .05)));
const gull = () => {
  const white = rgb(0xf0eef2), grey = rgb(0x9795a6), shade = rgb(0xcbcad2), black = rgb(0x1b1d1f), leg = 0xd9a08e, PIV = [.07, .3, -.02], tone = (y, z, n) => mixc(mixc([...white], shade, step(.1, -.8, n[1]) * .35), grey, step(.35, .6, n[1]) * step(-.12, -.06, z) * step(.2, .13, z));
  const lead = x => x < .3 ? -.055 - x * .13 : -.094 + (x - .3) ** 1.6 * .42, lift = x => .05 * Math.sin(Math.min(1, x / .62) * 1.9) - Math.max(0, x - .4) * .09; // the front edge of the spread wing, seen from above and from the front
  const strip = (x, z, d, l, w, y, c, out, i, bend = .012) => [[0, .35, .7, 1].map(t => [x + d[0] * l * t, lift(x + d[0] * l * t * .6) + y - t * t * bend * out, z + d[1] * l * t, w]), [0, out, 0], c, 34 + rnd(i) * .9], two = (a, b, i) => [hex(shaky(a, i, .1)), hex(shaky(b, i, .05))];
  const spread = () => { const L = []; let k = 0;
    for (let i = 0; i < 13; i++) L.push(strip(.0 + i * .03, lead(i * .03) + .05, [.03 + i * .012, 1], .16 - i * .002, .0195, -.001 + (i % 2) * .0008, two(grey, white, k++), 1, i)); // secondaries
    for (let i = 0; i < 10; i++) { const t = i / 9, a = 1.38 - t * 1.02, x = .385 + i * .0245; L.push(strip(x, lead(x) + .034 - t * .012, [Math.cos(a), Math.sin(a)], .17 + t * .115 - t * t * .015, .019 - t * .004, -.001 - t * .001 + (i % 2) * .0007, i < 4 ? two(grey, mixc([...white], grey, .1), k++) : two(i > 7 ? black : mixc([...grey], black, (i - 4) * .12), black, k++), 1, i + 20)); } // primaries
    const rows = (out, y, c) => { for (const [n, z, l, w, h] of [[20, .034, .075, .017, .003], [22, .012, .06, .016, .006], [24, -.006, .045, .0145, .0085], [24, -.02, .034, .0135, .0095]]) for (let i = 0; i < n; i++) { const x = .0 + i / (n - 1) * .62, q = Math.max(0, (x - .34) / .28); L.push(strip(x, lead(x) + z * (1 - q * .35) + .004, unit([.12 + q * .9, 1]), l, w, y * h, two(c(x), mixc([...c(x)], white, .15), k++), out, k, .004)); } };
    rows(1, 1, x => mixc([...grey], black, step(.5, .62, x) * .35)); rows(-1, -1, () => white); return L; };
  // the wing folded on the back: each row lies over the next, the black points cross behind the tail
  const closed = () => { const L = [], side = (y, z) => { let x = .16; for (let i = 0; i < 9; i++) x -= clamp(at(GULL, x, y, z) - .005, -.04, .04); return Math.max(.012, x); }, row = (n, [y0, z0], [y1, z1], l, w, up, a, f) => { for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) : 0, q = l * (.95 + rnd(i, 12) * .1), y = y0 + (y1 - y0) * k, z = z0 + (z1 - z0) * k; L.push([[0, .34, .7, 1].map(t => { const Z = z + Math.cos(a) * q * t, Y = y + Math.sin(a) * q * t; return [(Z < .2 ? side(Y, Z) : side(Y, .2) * Math.max(.25, 1 - (Z - .2) * 4.5)) + up + t * .002, Y, Z, w]; }), [.8, .62, 0], f(i), 30 + rnd(i, 8) * .9]); } };
    row(5, [.292, .06], [.268, .08], .31, .0125, .002, -.05, i => two(mixc([...grey], black, .6), black, i)); row(9, [.318, .02], [.25, .03], .17, .015, .0055, -.06, i => two(grey, white, i)); row(9, [.325, -.02], [.243, -.015], .12, .016, .009, -.08, i => two(grey, mixc([...grey], white, .2), i)); row(9, [.325, -.06], [.24, -.05], .085, .0155, .012, -.1, i => two(grey, mixc([...grey], white, .15), i + 9)); row(8, [.32, -.09], [.245, -.078], .06, .0145, .0145, -.12, i => two(grey, mixc([...grey], white, .1), i + 18)); return L; };
  const tail = () => Array.from({ length: 12 }, (_, i) => { const q = (i - 5.5) / 5.5, l = .155 - Math.abs(q) * .012; return [[0, .4, .75, 1].map(t => [q * (.014 + t * .04), .262 - Math.abs(q) * .004 - (i % 2) * .0012, .25 + l * t, .0165]), [q * .2, 1, 0], two(white, white, i), 30 + rnd(i) * .9]; });
  return {
    s: 1, legs: [[-.045, .15, .03], [.045, .15, .03]], wings: [PIV, [-PIV[0], PIV[1], PIV[2]]],
    body: b => {
      b.take(gullBase(), (x, y, z, n, c) => tone(y, z, n).map(v => v * c * .92)); b.as(SKIN); const Y = 0xdba01f;
      b.pipe(Y, [[0, .3665, -.297, .0145], [0, .3645, -.33, .0118], [0, .361, -.362, .0095], [0, .352, -.383, .006], [0, .342, -.388, .0012]], { n: 12, sub: 4 }, 0, .036, .02, 0, 0, 0, .82, 1, 1); b.pipe(Y, [[0, .354, -.295, .0105], [0, .3515, -.33, .0085], [0, .349, -.355, .0072], [0, .3465, -.373, .002]], { n: 12, sub: 4 }, 0, .036, .02, 0, 0, 0, .82, 1, 1);
      for (const q of [-1, 1]) { b.ico(0xc2281c, .0055, 2, 0, q * .0032, .3835, -.337, 0, 0, 0, .75, 1, 1.5); b.round(0x2a1608, .0014, .0022, .012, .0006, q * .0093, .4025, -.316); eye(b, [q * .0315, .4125, -.2515], [q, .05, -.35], .0078, 0xe4cf6a, .42); b.ring(0xc8642a, .0078, .0013, q * .0318, .4125, -.2517, 0, q * 70); }
    },
    leg: b => { b.as(HIDE).pipe(leg, [[0, .03, 0, .0115], [0, -.02, .004, .0078], [0, -.07, .007, .0062], [0, -.125, .002, .0066], [0, -.139, -.002, .008]], { n: 9, sub: 4 }); const T = [[-.03, -.062], [0, -.073], [.03, -.062]]; for (const [x, z] of T) { b.as(HIDE).pipe(leg, [[0, -.138, 0, .0068], [x * .5, -.1425, z * .5, .0052], [x, -.1455, z, .0042]], { n: 7, sub: 3 }); b.as(SKIN).pipe(0x2b2522, [[x * .97, -.1435, z * .97, .0032], [x * 1.13, -.149, z * 1.15, .0006]], { n: 6, sub: 1 }); }
      const W = []; for (let i = 0; i < 2; i++) { const [a, c] = [T[i], T[i + 1]], m = [(a[0] + c[0]) * .45, (a[1] + c[1]) * .45]; for (const t of [[[0, 0], a, m], [[0, 0], m, c]]) for (const o of [t, [t[0], t[2], t[1]]]) for (const p of o) W.push(p[0], -.1445, p[1]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(W, 3)); b.as(HIDE).put(g, 0xcf9484); },
    wing: b => { b.as(FUR).tint = (p, n, q) => { if (n.y > .1) q.setRGB(...grey); }; b.tube(0xe9ebe9, [-.03, .08, .2, .32, .44, .56].map((x, i) => [x, lift(Math.max(0, x)) - .002, lead(Math.max(0, x)) + .016, [.02, .0135, .012, .0105, .008, .004][i], [.05, .034, .028, .024, .019, .01][i]]), { axis: 'x', n: 12, sub: 4 }); b.tint = null; },
    fine: { body: () => twice(cover(gullBase(), GULL, (x, y, z, n) => { if (x < -.0005 || z < -.268) return; const k = step(-.14, -.2, z), c = hex(shaky(tone(y, z, n), x * 999 + z * 777, .07)); return k > .5 ? [.008, .02, .0068, [0, -.2, 1], c, .0018] : [.0155, .046, .0128, [0, -.12, 1], c, .003]; })) }, long: { body: tail, wing: spread, rest: () => twice(closed()), leg: () => shift(cuff([shade, white]), [0, .034, 0]).map(([p, ...r]) => [p.map(q => [q[0] * .62, q[1] * .8, q[2] * .62, q[3] * .8]), ...r]) },
  };
};

// ---------------------------------------------------------------- fish
// A fin: rays from one line to another with skin between them. from, to: points; notch: how far the skin falls back between the tips
function fin(b, from, to, n, c, { notch = .07, thick = .0016, soft = .35 } = {}) {
  const on = (l, t) => { const q = clamp(t) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(q)), f = q - i; return l[i].map((v, k) => v + (l[i + 1][k] - v) * f); }, N = n * 2, R = [0, .3, .62, 1], A = [], a0 = from[0], a1 = from.at(-1), b1 = on(to, .5), u = a1.map((v, i) => v - a0[i]), w = b1.map((v, i) => v - a0[i]), m = unit([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]), base = new THREE.Color(c);
  for (let j = 0; j <= N; j++) { const p = on(from, j / N), q = on(to, j / N), ray = j % 2 === 0; A.push(R.map(t => { const k = t * (ray ? 1 : 1 - notch * t), h = (ray ? thick : thick * .1) * (1 - t * .75); return [p.map((v, i) => v + (q[i] - v) * k), h, ray, t]; })); }
  const P = [], C = [], K = [], nor = []; const v = ([p, h, ray, t], s) => { P.push(p[0] + m[0] * h * s, p[1] + m[1] * h * s, p[2] + m[2] * h * s); const f = (ray ? .72 : 1.12) * (1 + soft * t); C.push(base.r * f, base.g * f, base.b * f); };
  for (const s of [1, -1]) for (let j = 0; j < N; j++) for (let i = 0; i < R.length - 1; i++) { const a = A[j][i], d = A[j + 1][i], e = A[j][i + 1], f = A[j + 1][i + 1]; for (const q of s > 0 ? [a, d, e, d, f, e] : [a, e, d, d, e, f]) v(q, s); }
  for (let i = 0; i < P.length; i += 9) { const p = [3, 4, 5].map(k => P[i + k] - P[i + k - 3]), q = [6, 7, 8].map(k => P[i + k] - P[i + k - 6]), o = unit([p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]); for (let k = 0; k < 3; k++) nor.push(...o); } b.raw(P, C, nor, SKIN);
}
const CY = .0, SHAPE = { // half of the fish is described in its own measures, about .4 long; nose at z = -.22
  sardine: { s: 1.05, rows: [[-.222, .005, .007, .007, -.004], [-.2, .0165, .019, .021, -.002], [-.165, .025, .031, .034, 0], [-.11, .031, .041, .048, 0], [-.04, .0335, .045, .055, 0], [.03, .029, .04, .047, 0], [.085, .0195, .028, .031, 0], [.125, .011, .018, .019, 0], [.152, .0075, .0155, .0155, 0], [.168, .004, .016, .016, 0]], eye: [.0215, .009, -.186, .0105], gill: -.118, back: 0x24485a, side: 0xb9c6cb, belly: 0xdfe5e6, iris: 0xd9d3ad, fin: 0x6f858f },
  salmon: { s: 1.75, rows: [[-.228, .005, .007, .006, -.004], [-.205, .0165, .02, .018, -.001], [-.165, .0265, .035, .032, 0], [-.11, .0345, .05, .048, 0], [-.04, .0375, .057, .058, 0], [.03, .0335, .05, .051, 0], [.085, .0235, .035, .035, 0], [.125, .0145, .0235, .0235, 0], [.152, .0095, .0205, .0205, 0], [.17, .005, .0215, .0215, 0]], eye: [.0215, .013, -.186, .0078], gill: -.118, back: 0x4b5650, side: 0xc0877b, belly: 0xded3c9, iris: 0xc9a85a, fin: 0x7a6a62 },
  tuna: { s: 2.7, rows: [[-.225, .005, .007, .007, -.002], [-.2, .0215, .026, .025, 0], [-.155, .0385, .045, .046, 0], [-.095, .049, .06, .062, 0], [-.025, .0505, .0635, .066, 0], [.04, .0405, .051, .053, 0], [.095, .0235, .029, .03, 0], [.135, .0105, .012, .012, 0], [.158, .0085, .008, .008, 0], [.172, .004, .008, .008, 0]], eye: [.0275, .007, -.183, .0082], gill: -.112, back: 0x0d1c30, side: 0x8fa2ae, belly: 0xd5dcde, iris: 0xd8d2b6, fin: 0x27303a },
};
const fishSkin = kind => { const o = SHAPE[kind], g = o.gill, [ex, ey, ez, er] = o.eye, deep = o.rows[3][2], wide = o.rows[3][1]; return lump([along(o.rows, .02), ell([wide * .42, -.004, g - .034], [wide * .68, deep * .66, .036], .012),
  rod([wide * .62, deep * .72, g - .016], .0016, [wide * 1.08, deep * .1, g + .002], .0022, .007, true), rod([wide * 1.08, deep * .1, g + .002], .0022, [wide * .5, -deep * .86, g - .03], .0016, .007, true), rod([wide * .82, deep * .2, g - .024], .0008, [wide * .72, -deep * .5, g - .036], .0008, .005, true), // the gill cover
  rod([0, -.0055, -.232], .0011, [.0125, -.0085, -.206], .0012, .005, true), rod([.0125, -.0085, -.206], .0012, [.0185, -.0145, ez + .004], .0008, .005, true), ell([ex + .004, ey, ez], [er * .7, er * 1.05, er * 1.05], .004, 0, true), ell([.0085, .0125, -.2105], [.0022, .0014, .0022], .003, 0, true)], true); }; // mouth, socket of the eye, nostril
const fishBase = kind => once(`fish${kind}`, () => { const F = after(fishSkin(kind), (d, x, y, z) => Math.max(d, z - .166)); return twin(finish(net(F, half(.0052, .062), lines(-.075, .0068, .075), lines(-.235, .0042, -.1, .0085, .172)), F, SCALY, (x, y, z) => [1, 1, 1, z < SHAPE[kind].gill - .006 ? SKIN : SCALY], .02)); });
const fishTone = (kind, cooked) => { const o = SHAPE[kind], back = rgb(cooked ? 0x6e4420 : o.back), side = rgb(cooked ? { sardine: 0xa97b42, salmon: 0xbf7a45, tuna: 0x8a6238 }[kind] : o.side), belly = rgb(cooked ? 0xd0a062 : o.belly), dark = rgb(cooked ? 0x2a170b : 0x161a1c), gold = rgb(0xb9a25c);
  return (x, y, z, n, c) => { const h = y / o.rows[4][2], w = n3(x * 40, y * 30, z * 24) * .24, q = mixc([...belly], side, step(-.75, -.15, h + w - .12)), t = step(.18, .52, h + w - .12); mixc(q, back, t); const ax = Math.abs(x);
    if (kind === 'sardine') { const k = Math.round((z + .1) / .031); if (k >= 0 && k < 7) mixc(q, dark, step(.0075, .005, Math.hypot(z + .1 - k * .031, (y - .012) * 1.1)) * .55); mixc(q, gold, step(.006, .002, Math.abs(y - .017)) * step(o.gill, o.gill + .02, z) * .4); }
    if (kind === 'salmon' && y > -.004) { const a = n3(x * 70 + 5, y * 105, z * 105); mixc(q, dark, step(.74, .79, a) * step(-.004, .02, y) * .85); } if (kind === 'tuna') mixc(q, back, step(.06, .1, z) * .5 * step(-.2, .2, h));
    if (kind !== 'tuna') mixc(q, dark, step(.0016, .0006, Math.abs(y - .004 - Math.sin(z * 9) * .002)) * step(o.gill + .01, o.gill + .03, z) * .35); // the line along its side
    if (cooked) { const l = Math.abs(((z * 24 % 1) + 1) % 1 - .5); mixc(q, dark, step(.14, .06, l) * step(.2, .6, ax / o.rows[4][1]) * .8); } return q.map(v => v * c * (.9 + .2 * n3(x * 120, y * 120, z * 90))); }; };
const fishBody = (b, kind, cooked) => { const o = SHAPE[kind], r = new Build(5), k = o.rows, [ex, ey, ez, er] = o.eye, f = cooked ? 0x7a4a22 : o.fin, top = z => { let i = 1; while (i < k.length - 1 && k[i][0] < z) i++; const t = (z - k[i - 1][0]) / (k[i][0] - k[i - 1][0]); return [k[i - 1][2] + (k[i][2] - k[i - 1][2]) * t, k[i - 1][3] + (k[i][3] - k[i - 1][3]) * t, k[i - 1][1] + (k[i][1] - k[i - 1][1]) * t]; };
  r.take(fishBase(kind), fishTone(kind, cooked)); const up = z => [0, top(z)[0] - .004, z], down = z => [0, -top(z)[1] + .004, z], F = { sardine: [[-.035, .025, .042, .03, 13]], salmon: [[-.045, .02, .045, .028, 12], [.088, .102, .022, .03, 3]], tuna: [[-.085, -.02, .03, .022, 9], [.012, .032, .075, .06, 6]] }[kind];
  for (const [a, e, h, back, n] of F) fin(r, [up(a), up((a + e) / 2), up(e)], [[0, top(a)[0] + h, a + back], [0, top(a)[0] + h * .62, a + (e - a) * .7 + back], [0, top(e)[0] + h * .18, e + back * .55]], n, f); // on the back
  for (const [a, e, h, back, n] of { sardine: [[.065, .118, .012, .012, 10]], salmon: [[.06, .098, .034, .02, 8]], tuna: [[.03, .05, .075, .06, 6]] }[kind]) fin(r, [down(a), down(e)], [[0, -top(a)[1] - h, a + back], [0, -top(e)[1] - h * .3, e + back * .6]], n, f);
  for (const q of [-1, 1]) { const g = o.gill + .004, w = top(g)[2], L = kind === 'tuna' ? .1 : .058; fin(r, [[q * w * .96, -.008, g], [q * w * .88, -.021, g + .004]], [[q * (w + .02), -.012, g + L], [q * (w + .024), -.032, g + L * .72], [q * (w + .016), -.04, g + L * .4]], 9, f, { soft: .5 }); fin(r, [[q * .008, -top(.0)[1] + .005, -.005], [q * .015, -top(.01)[1] + .008, .012]], [[q * .016, -top(.0)[1] - .022, .02], [q * .024, -top(.0)[1] - .012, .038]], 6, f);
    const p = [q * (ex - er * .3), ey, ez]; if (cooked) r.as(SKIN).ico(0xe9e3d2, er * .86, 2, 0, ...p); else eye(r, p, [q, .05, -.12], er, o.iris, .72); }
  if (kind === 'tuna') for (let i = 0; i < 7; i++) { const z = .055 + i * .0135; for (const q of [1, -1]) { const y = q > 0 ? top(z)[0] : -top(z)[1]; fin(r, [[0, y - q * .002, z], [0, y - q * .002, z + .007]], [[0, y + q * .012, z + .013], [0, y + q * .009, z + .015]], 2, cooked ? f : 0xc79a1e); } } return r; };
const fishTail = (b, kind, cooked) => { const o = SHAPE[kind], r = new Build(6), h = kind === 'tuna' ? .0075 : o.rows.at(-1)[2], f = cooked ? 0x7a4a22 : o.fin, E = { sardine: [.068, .062, .03], salmon: [.062, .058, .042], tuna: [.098, .07, .016] }[kind]; for (const q of [1, -1]) fin(r, [[0, q * h, -.003], [0, 0, .004]], [[0, q * E[0], E[1]], [0, q * E[0] * .62, E[1] * .74], [0, q * E[0] * .28, E[2] * 1.12], [0, 0, E[2]]], 11, f, { notch: .05 }); return r; };
const grown = (b, r, s, y = 0) => b.merge(r, (x, v, z, n) => n ? [x, v, z] : [x * s, v * s + y, z * s]);
const fishy = kind => { const s = SHAPE[kind].s; return { tailAt: .162 * s, body: b => grown(b, fishBody(b, kind), s, .12), tail: b => grown(b, fishTail(b, kind), s) }; };
export const fishItem = (b, kind, cooked) => { const s = { sardine: .74, salmon: 1, tuna: 1.12 }[kind], lay = (x, y, z) => [z, y, -x]; for (const [r, dz] of [[fishBody(b, kind, cooked), 0], [fishTail(b, kind, cooked), .162]]) b.merge(r, (x, y, z, n) => n ? lay(x, y, z) : lay(x * s, y * s, (z + dz) * s)); }; // lying on its side along x, the head to the left
export const FAUNA = { chicken: () => fowl('chicken'), rooster: () => fowl('rooster'), gull, sardine: () => fishy('sardine'), salmon: () => fishy('salmon'), tuna: () => fishy('tuna') };
