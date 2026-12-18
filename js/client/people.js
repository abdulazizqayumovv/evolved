// People: how they move, their hair and beards, and everything they wear. The body itself is in flesh.js.
// Every piece is drawn around its own joint. People look towards -z.
import * as THREE from 'three';
import { ITEMS, SKINS, HAIR_COLORS, cleanLook } from '../shared/defs.js';
import * as F from './flesh.js';
import { Build, weld, n3, once, rad, known, MAT, METAL, SKIN, WOOD, FUR, IRON, MAIL, HIDE, WEAVE } from './build.js';

known(SKIN, ...SKINS); known(FUR, ...HAIR_COLORS);
const BRASS = 0xcf9f45, ROPE = 0xc7a66a, CLOTH = 0x84868a, ease = k => k * k * (3 - 2 * k), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

// ---------------------------------------------------------------- measures for stiff clothes: [x, y, z, half width, half depth]
const TORSO = [[0, -.06, 0, .15, .11], [0, .05, 0, .165, .118], [0, .16, 0, .148, .102], [0, .29, -.004, .166, .114], [0, .41, -.008, .194, .128], [0, .485, -.002, .205, .112], [0, .535, .004, .178, .086], [0, .575, .006, .112, .07], [0, .615, .006, .066, .063], [0, .69, .002, .058, .06]];
const ARM = [[0, .052, 0, .034, .04], [0, .03, 0, .056, .06], [0, -.03, 0, .064, .068], [0, -.1, 0, .056, .06], [0, -.18, -.003, .052, .057], [0, -.25, 0, .043, .047], [0, -.285, 0, .04, .043], [0, -.32, 0, .024, .026]];
const FORE = [[0, .04, 0, .024, .026], [0, .01, 0, .0405, .0435], [0, -.06, 0, .047, .05], [0, -.14, 0, .04, .043], [0, -.235, 0, .028, .032]];
const LEG = [[0, .06, 0, .09, .1], [0, -.08, 0, .094, .105], [0, -.22, 0, .08, .09], [0, -.34, 0, .064, .07], [0, -.42, 0, .056, .061], [0, -.48, 0, .036, .04]];
const SHIN = [[0, .06, 0, .036, .04], [0, .01, 0, .056, .0605], [0, -.07, .008, .057, .064], [0, -.15, .012, .055, .064], [0, -.27, .004, .041, .045], [0, -.37, 0, .036, .042]];
const fat = (R, g, a = 0, z = R.length) => R.slice(a, z).map(([x, y, q, u, v]) => [x, y, q, u + g, v + g]);

// How a person steps. A foot on the ground stays exactly where it is while the body travels over it: it lands on the heel, lies flat, rolls over the ball and pushes off.
// Then it swings through the air along a smooth curve, kicked up behind when running, the knee leading. Hip and knee follow from where the ankle has to be.
const HEEL = -.05, TOES = .115, LIFTS = [0, .27, .54, .8, 1], KEYS = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], TO = [0, 0, 0], T2 = [0, 0, 0], ANK = [0, 0, 0], step01 = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
const stance = (run, fast, L) => Math.min(.8 - .08 * run + .05 * fast, .6 * L); // how far the body travels over one foot
function planted(o, u, L, T, run, fast) { // [ahead of the hip, over the ground, toes up] of an ankle, u cycles after the foot has landed
  const s = u * L / T, m = .5 - .08 * run, P = s < .24 ? (.34 - .26 * run) * (1 - step01(s / .24)) : s > m ? -(.8 + .2 * run) * ((s - m) / (1 - m)) ** 1.7 : 0, p = P > 0 ? HEEL : TOES, c = Math.cos(P), d = Math.sin(P), f = (.3 - .08 * run + .03 * fast) * Math.min(1, T / .7);
  o[0] = f - L * u + p - p * c - F.SOLE * d; o[1] = F.SOLE * c - p * d; o[2] = P; return o;
}
function tread(o, u, L, run, fast, low) { // the whole cycle. low: how high the foot is lifted
  const T = stance(run, fast, L), b = T / L; u -= Math.floor(u); if (u < b) return planted(o, u, L, T, run, fast); const [X, Y, Z] = KEYS, e = .004, w = (u - b) / (1 - b);
  planted(TO, b, L, T, run, fast); planted(T2, b - e, L, T, run, fast); X[0] = TO[0]; Y[0] = TO[1]; Z[0] = TO[2]; const q = (1 - b) / e, v0 = (TO[0] - T2[0]) * q, v1 = (TO[1] - T2[1]) * q, v2 = (TO[2] - T2[2]) * q; planted(T2, 0, L, T, run, fast); X[4] = T2[0]; Y[4] = T2[1]; Z[4] = T2[2];
  X[1] = mix(-.35, -.45 - .08 * fast, run); X[2] = mix(-.02, -.04 + .03 * fast, run); X[3] = mix(.3, .33 + .08 * fast, run); Y[1] = F.SOLE + mix(.135, .31 + .16 * fast, run) * low; Y[2] = F.SOLE + mix(.095, .27 + .12 * fast, run) * low; Y[3] = F.SOLE + mix(.04, .11 + .08 * fast, run) * low; Z[1] = mix(-1.1, -1.65 - .35 * fast, run) * low; Z[2] = mix(-.45, -1.15 - .15 * fast, run) * low; Z[3] = mix(.25, .02, run);
  let i = 0; while (i < 3 && w > LIFTS[i + 1]) i++; const t0 = LIFTS[i], h = LIFTS[i + 1] - t0, t = (w - t0) / h, t2 = t * t, t3 = t2 * t, back = -L * (1 - b);
  for (let k = 0; k < 3; k++) { const K = KEYS[k], slope = j => j === 0 ? [v0, v1, v2][k] : j === 4 ? [back, -.12, 0][k] : (K[j + 1] - K[j - 1]) / (LIFTS[j + 1] - LIFTS[j - 1]); o[k] = K[i] * (2 * t3 - 3 * t2 + 1) + slope(i) * h * (t3 - 2 * t2 + t) + K[i + 1] * (3 * t2 - 2 * t3) + slope(i + 1) * h * (t3 - t2); } return o;
}
// the height of the hips: walking, they are highest over the standing leg; running, they sink into it and fly between two steps
const ride = (c, L, run, fast) => { const a = Math.cos((c - stance(run, fast, L) / L / 2) * 12.56637); return mix(.881 + .014 * a, .858 - .012 * fast - .029 * a, run); };
// hip, knee and ankle for an ankle that is to be at o, under a hip at height H
const legTo = (o, H) => { const A = F.KNEE, B = F.ANKLE, d = H - o[1]; let l = Math.hypot(o[0], d); if (l > .81) l = .81 + .02 * (1 - Math.exp((.81 - l) / .02)); if (l < .2) l = .2; const hip = Math.atan2(o[0], d) + Math.acos(clamp((A * A + l * l - B * B) / (2 * A * l), -1, 1)), knee = Math.PI - Math.acos(clamp((A * A + B * B - l * l) / (2 * A * B), -1, 1)); return [hip, knee, o[2] - hip + knee]; };
const under = k => { const foot = k[0] - k[1] + k[2], deep = F.SOLE * Math.cos(foot) + Math.max(-.16 * Math.sin(foot), .06 * Math.sin(foot)); return Math.exp((F.KNEE * Math.cos(k[0]) + F.ANKLE * Math.cos(k[0] - k[1]) + deep - .9) / .014); }; // how far a foot reaches down, so that the lower one counts

// ---------------------------------------------------------------- head
const skull = (x, y, z, g = 0) => { // from a direction to a point on the head
  const low = Math.max(0, -y), px = x * .103 * (1 - .3 * low * low), py = y * (y < 0 ? .15 : .14); let pz = z * (z < 0 ? .118 : .126); if (z < 0) pz *= 1 - .1 * Math.max(0, 1 - Math.abs(y + .1) * 1.6); else pz *= 1 - .42 * low; pz -= low * low * .022;
  // the direction is kept, the distance comes from the real head. Hair is drawn in a space that CAP shrinks onto it
  const X = px * CAP[0], Y = py * CAP[1], Z = pz * CAP[2], L = Math.hypot(X, Y, Z) || 1, k = (F.scalp(0, .165 * CAP[1] + CAP[3], CAP[4], X / L, Y / L, Z / L) + g * .85) / L; return [px * k, .165 + py * k, pz * k];
}, CAP = [.785, .82, .85, .0135, .004];
const shell = (b, c, g, keep, rough = .012, det = 7) => b.blob(c, det, (x, y, z, force) => !keep(x, y, z) ? force ? skull(x, y, z, -.006) : null : skull(x, y, z, g + (n3(x * 7 + 3, y * 7, z * 7) - .5) * rough), 75);
const line = (t = .12) => (x, y, z) => y + z * (z < 0 ? .52 : .9) - Math.abs(x) * .06 > t;
const dir = (a, e) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; // a = 0 is the back of the head
const lock = (b, c, d, g, way, r, n = 5) => { const p = skull(...d, g), q = [p[0] + way[0], p[1] + way[1], p[2] + way[2]], m = p.map((v, i) => (v + q[i]) / 2 + (i === 1 ? .012 : d[i] * .012)); return b.pipe(c, [[...p, r], [...m, r * .85], [...q, r * .12]], { n, sub: 2 }); };
const HAIR = [
  () => {},
  (b, h) => { shell(b, h, .013, line(.13), .008); for (let i = 0; i < 190; i++) { const j = i * .618 % 1 - .5, k = i * .382 % 1 - .5, a = i * 2.4, e = .2 + i / 190 * 1.3, d = dir(a, e); if (!line(.145)(...d)) continue; lock(b, h, d, .008 + k * .006, [d[0] * .012 + .019 + j * .02, .006 - (1 - d[1]) * .026 + k * .008, d[2] * .012 - .026 + k * .02], .0085 + (j + .5) * .004, 4); } for (let i = 0; i < 22; i++) { const a = Math.PI + (i - 10.5) * .085, j = i * .618 % 1 - .5; lock(b, h, dir(a, .92 + j * .16), .011, [.018 + j * .022, .004 + j * .012, -.024 - j * .01], .0085, 4); } },
  (b, h) => shell(b, h, .005, line(.14), .002),
  (b, h) => { shell(b, h, .0025, line(.16), .001); for (let i = 0; i < 26; i++) { const t = i / 25, a = t < .5 ? Math.PI : 0, e = t < .5 ? .85 + t * 1.4 : Math.PI / 2 - (t - .5) * 2.6, d = dir(a, e); for (const s of [-1, 0, 1]) lock(b, h, [d[0] + s * .07, d[1], d[2]], -.004, [s * .016, .1 * (1 - Math.abs(t - .45) * .9) * d[1], d[2] * .1 + .02], .022); } },
  (b, h) => { shell(b, h, .02, line(.08)); for (let i = 0; i < 84; i++) { const a = (i / 83 - .5) * 3.7, r = i % 3, j = i * .618 % 1 - .5, x = Math.sin(a) * (.112 + r * .009), z = Math.cos(a) * .112 + .012 + r * .008, l = .25 + (i * 7 % 5) * .02 - Math.abs(a) * .03; b.pipe(h, [[x * .9, .25, z * .92, .019], [x * 1.04 + j * .008, .12, z * 1.04, .019], [x * 1.1 + j * .016, .12 - l * .5, z * 1.06 + j * .01, .016], [x * 1.04 + j * .03, .1 - l, z + j * .02, .003]], { n: 5, sub: 3 }); } for (const s of [-1, 1]) for (let i = 0; i < 4; i++) lock(b, h, dir(Math.PI - s * (.25 + i * .22), .9), .012, [s * .05, -.035 - i * .012, -.012], .022); },
  (b, h) => { shell(b, h, .012, line(.13), .006); for (let i = 0; i < 18; i++) { const d = dir(Math.PI - (i - 8.5) * .16, .88); lock(b, h, d, .006, [-d[0] * .02, .03, .045], .014); } b.as(WEAVE).ring(0xb8433a, .03, .012, 0, .245, .15, 62).as(FUR); for (let i = 0; i < 6; i++) { const s = (i - 2.5) * .011; b.pipe(h, [[s * .4, .25, .14, .018], [s, .26, .2, .024], [s * 1.5, .16, .225, .024], [s, .02, .2, .015], [0, -.05, .19, .003]], { n: 6, sub: 4 }); } },
  (b, h) => { const k = line(-.02); b.blob(h, 9, (x, y, z) => { if (!k(x, y, z)) return skull(x, y, z, -.008); const r = .205 + (n3(x * 11, y * 11, z * 11) - .5) * .035; return [x * r, .215 + y * r * .92, z * r + .025]; }, 70); },
  (b, h) => { shell(b, h, .01, line(.12)); for (let i = 0; i < 96; i++) { const a = i * 2.4, e = .15 + i / 96 * 1.4, d = dir(a, e), j = i * .618 % 1 - .5; if (!line(.17)(...d)) continue; const l = .05 + i % 5 * .012; lock(b, h, d, -.002, [d[0] * l + j * .02, d[1] * l + .018, d[2] * l - j * .02], .0145, 4); } },
  (b, h) => { shell(b, h, .014, line(.1)); for (let i = 0; i < 74; i++) { const a = i * 2.4, e = -.1 + i / 74 * 1.6, d = dir(a, e); if (!line(.1)(...d)) continue; const p = skull(...d, .016), r = .025 + i % 3 * .004; b.blob(h, 2, (x, y, z) => { const R = r * (.9 + n3(x * 2.2 + i, y * 2.2, z * 2.2) * .25); return [p[0] + x * R, p[1] + y * R, p[2] + z * R]; }, 90); } },
  (b, h) => { shell(b, h, .009, line(.15), .004); for (let i = 0; i < 20; i++) { const d = dir(i * .314, .75); if (line(.15)(...d)) lock(b, h, d, .004, [-d[0] * .045, .035, -d[2] * .045 + .01], .013); } b.as(WEAVE).cyl(0xb8433a, .03, .034, .025, 12, 0, .322, .025, 12).as(FUR); b.blob(h, 4, (x, y, z) => { const r = .052 + (n3(x * 6, y * 9, z * 6) - .5) * .014; return [x * r, .367 + y * r * .9, .035 + z * r]; }, 80); for (let i = 0; i < 5; i++) b.pipe(h, [[0, .39, .035, .012], [Math.cos(i * 1.3) * .03, .425, .035 + Math.sin(i * 1.3) * .03, .002]], { n: 5, sub: 1 }); },
];
const mouth = (x, y, z) => Math.abs(x) < .36 && y > -.62 && y < -.28 && z < 0, jaw = (x, y, z) => !mouth(x, y, z) && z < .22 && (y < -.5 + Math.abs(x) * .36 || (Math.abs(x) > .84 && y < .12 && z < .1)) && y > -1.1 && !(y < -.8 && z > -.05);
const lip = (b, h, w = .05, r = .011) => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.pipe(h, [[s * .002, .1 - i * .003, -.1265, r * .9], [s * w * .55, .0955 - i * .004, -.12, r * .85], [s * w * .9, .083 - i * .006, -.1, r * .2]], { n: 5, sub: 3 }); };
const whisk = (b, h, n, l, r, x0 = .07) => { for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * 2, j = i % 3, x = a * x0, z = -.094 + a * a * .05 - j * .006; b.pipe(h, [[x, .045, z, r], [x * .95, .02 - l * .3, z - .014, r * .95], [x * .5, .02 - l * (1 - a * a * .4), z - .012, r * .12]], { n: 6, sub: 3 }); } };
const BEARD = [
  () => {},
  (b, h, sk) => b.as(SKIN).blob(new THREE.Color(sk).lerp(new THREE.Color(h), .42).getHex(), 8, (x, y, z, f) => !jaw(x, y, z) && !(mouth(x, y, z) && y > -.38) ? f ? skull(x, y, z, -.004) : null : skull(x, y, z, .0025), 80),
  (b, h) => lip(b, h, .062, .013),
  (b, h) => { lip(b, h, .042, .009); shell(b, h, .009, (x, y, z) => z < -.1 && y < -.55 && Math.abs(x) < .42, .006); whisk(b, h, 7, .05, .015, .026); },
  (b, h) => { shell(b, h, .014, jaw, .012); lip(b, h); whisk(b, h, 13, .045, .019); },
  (b, h) => { shell(b, h, .016, jaw, .012); lip(b, h, .055, .013); whisk(b, h, 19, .24, .026, .075); whisk(b, h, 9, .17, .024, .05); },
  (b, h) => { shell(b, h, .015, jaw, .012); lip(b, h, .055, .012); whisk(b, h, 11, .04, .02); for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) b.blob(h, 1, (x, y, z) => [s * .026 + x * .02, .03 - i * .03 + y * .021, -.112 + z * .02 + (i % 2) * .006], 90); b.as(IRON).cyl(BRASS, .017, .017, .022, 10, s * .026, -.18, -.108).as(FUR); b.pipe(h, [[s * .026, -.19, -.108, .012], [s * .026, -.24, -.104, .002]], { n: 6, sub: 1 }); } },
  (b, h) => { shell(b, h, .013, (x, y, z) => Math.abs(x) > .66 && y < .2 && y > -.62 && z < .14 && z > -.72, .012); },
];
// A fist closed around something that points along z. The origin is the middle of the grip, the arm comes from +y.
function fist(b, c, s, g, plate) {
  b.tube(c, [[s * .0, .072, 0, .028 + g, .034 + g], [s * .012, .045, .002, .024 + g, .041 + g], [s * .024, .01, .002, .0175 + g, .046 + g], [s * .027, -.018, 0, .014 + g, .045 + g]], { n: 14, sub: 4, pw: 2.5, vary: 0 });
  for (let i = 0; i < 4; i++) { const z = -.034 + i * .0225, r = .0118 - (i === 3 ? .0018 : 0) + g * .55, k = i === 1 || i === 2 ? 1.05 : .95; b.pipe(c, [[s * .03, .002, z, r], [s * .034, -.026 * k, z, r * 1.06], [s * .012, -.043 * k, z, r], [-s * .018, -.036 * k, z, r * .98], [-s * .029, -.012, z, r * .9], [-s * .02, .005, z, r * .72]], { n: 9, sub: 4, vary: 0 }); if (plate) b.ico(plate, .014 + g, 2, 0, s * .034, -.006, z); }
  b.pipe(c, [[s * .008, .048, -.03, .0165 + g * .6], [-s * .016, .034, -.05, .0155 + g * .6], [-s * .031, .012, -.051, .013 + g * .6], [-s * .034, -.012, -.04, .0105 + g * .6]], { n: 9, sub: 4, vary: 0 });
}

// ---------------------------------------------------------------- clothes. Sets: [main, dark, light] and their surface
const SETC = { leather: [0x8a5a33, 0x65401f, 0xb48756], woodplate: [0xab7b43, 0x7c552c, 0xc99c5e], chain: [0x8f999f, 0x59636a, 0xa6b0b6], iron: [0x6c7881, 0x48535a, 0x93a0a8], brig: [0x5b3a22, 0x3d2716, 0x41484d] }, KIND = { leather: HIDE, woodplate: WOOD, chain: MAIL, iron: IRON, brig: HIDE };
const around = (b, n, f) => { for (let i = 0; i < n; i++) f(i / n * 6.28319, i); }, strap = (b, c, y, w, d, h = .035, z = 0) => b.as(HIDE).tube(c, [[0, y - h / 2, z, w - .006, d - .006], [0, y - h / 2, z, w, d], [0, y + h / 2, z, w, d], [0, y + h / 2, z, w - .006, d - .006]], { n: 24, sub: 1, pw: 2.3 });
const limb = (b, c, R, g, a, z) => worn ? b : b.tube(c, fat(R, g, a, z), { n: 18, sub: 4 });
// Iron-and-leather armour is small iron plates and rivets on curved leather. These find a place on a surface: [point, the way out, the way up along it]
const IRD = 0x32383c, RIV = 0x7d868c, DEG = 57.29578, _m4 = new THREE.Matrix4(), _eu = new THREE.Euler(), _q4 = new THREE.Quaternion(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
const facing = (N, U) => { _Z.set(...N).normalize(); _Y.set(...U); _Y.addScaledVector(_Z, -_Y.dot(_Z)).normalize(); _X.crossVectors(_Y, _Z); _eu.setFromRotationMatrix(_m4.makeBasis(_X, _Y, _Z)); return [_eu.x * DEG, _eu.y * DEG, _eu.z * DEG]; };
const onTube = (rings, pw, y, q, out = 0) => { // rings [x, y, z, a, b], taken as straight between them; q as in Build.tube
  const R = [...rings].sort((p, r) => p[1] - r[1]), f = v => Math.sign(v) * Math.abs(v) ** (2 / pw), at = (y, q) => { let i = 0; while (i < R.length - 2 && R[i + 1][1] < y) i++; const A = R[i], B = R[i + 1], t = (y - A[1]) / (B[1] - A[1]), L = k => A[k] + (B[k] - A[k]) * t; return [L(0) + f(Math.cos(q)) * L(3), y, L(2) + f(Math.sin(q)) * L(4), L(0), L(2)]; };
  const P = at(y, q), a = at(y, q - .01), b = at(y, q + .01), c = at(y - .004, q), d = at(y + .004, q), T = [b[0] - a[0], 0, b[2] - a[2]], U = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
  let N = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]]; const l = Math.hypot(...N) * (Math.sign(N[0] * (P[0] - P[3]) + N[2] * (P[2] - P[4])) || 1); N = N.map(v => v / l);
  return [[P[0] + N[0] * out, P[1] + N[1] * out, P[2] + N[2] * out], N, U];
};
const arc = (R, pw, y, q0, s) => { let q = q0, d = 0, p = onTube(R, pw, y, q)[0]; while (d < Math.abs(s)) { q += Math.sign(s) * .004; const n = onTube(R, pw, y, q)[0]; d += Math.hypot(n[0] - p[0], n[2] - p[2]); p = n; } return q; }; // the angle a length s along the skin from q0
const onBlob = (S, C, e, a, out = 0) => { // an egg with half sizes S round C; e: up from its middle, a: round from the front
  const d = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)], N = d.map((v, i) => v / S[i]), l = Math.hypot(...N);
  return [d.map((v, i) => C[i] + v * S[i] + N[i] / l * out), N.map(v => v / l), [-Math.sin(e) * Math.sin(a) * S[0], Math.cos(e) * S[1], Math.sin(e) * Math.cos(a) * S[2]]];
};
const HEMI = new THREE.SphereGeometry(1, 6, 2, 0, 6.2832, 0, 1.5708), len = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), sub3 = (A, B) => [A[0] - B[0], A[1] - B[1], A[2] - B[2]];
const stud = (b, c, r, [P, N]) => { _eu.setFromQuaternion(_q4.setFromUnitVectors(_UP, _Z.set(...N).normalize())); return b.put(HEMI, c, ...P, _eu.x * DEG, _eu.y * DEG, _eu.z * DEG, r, r * .6, r, .02); }; // a rivet head
const plate = (b, c, w, h, t, [P, N, U]) => b.box(c, w, h, t, ...P, ...facing(N, U));
const WEAR = {
  head: { head(b, s, [a, d, l]) {
    if (s === 'woodplate') { b.tube(a, [[0, .15, 0, .136, .152], [0, .24, 0, .136, .15], [0, .31, 0, .115, .125], [0, .36, 0, .05, .055], [0, .375, 0, .01, .01]], { n: 28, sub: 4 }); around(b, 9, t => b.box(l, .022, .22, .012, Math.sin(t) * .137, .24, Math.cos(t) * .152, 0, t * 57.3, 0)); strap(b, ROPE, .175, .143, .158, .022); strap(b, ROPE, .29, .13, .143, .02); b.as(WOOD).box(d, .03, .12, .02, 0, .15, -.156); }
    if (s === 'chain') { shell(b, a, .014, (x, y, z) => !(z < -.35 && y < .52 && y > -.82 && Math.abs(x) < .72), .003, 9); b.tube(a, [[0, .1, .01, .085, .09], [0, .04, .01, .11, .105], [0, -.02, .01, .16, .125], [0, -.05, .01, .185, .135]], { n: 26, sub: 4 }); strap(b, d, .238, .121, .137, .016); }
    if (s === 'iron') { b.tube(a, [[0, .2, 0, .132, .15], [0, .26, 0, .128, .145], [0, .32, 0, .095, .106], [0, .352, 0, .04, .045], [0, .358, 0, .004, .004]], { n: 30, sub: 5 }); b.tube(d, [[0, .185, 0, .134, .152], [0, .19, 0, .146, .164], [0, .215, 0, .143, .161], [0, .22, 0, .13, .148]], { n: 30, sub: 1 }); b.pipe(l, [[0, .355, .02, .01], [0, .33, -.09, .011], [0, .22, -.162, .012], [0, .13, -.162, .009]], { n: 7, sub: 4 }); for (const q of [-1, 1]) b.tube(a, [[q * .116, .19, -.03, .008, .055], [q * .115, .1, -.045, .008, .045], [q * .098, .045, -.06, .006, .026]], { n: 10, sub: 3 }); around(b, 12, t => b.ico(l, .009, 1, 0, Math.sin(t) * .147, .203, Math.cos(t) * .165)); }
    if (s === 'brig') { // a leather hood, and riveted over it an iron cap with a brim, a ridge and a nose guard
      const cape = [[0, .1, .01, .088, .093], [0, .045, .01, .113, .108], [0, -.015, .01, .158, .126], [0, -.045, .01, .18, .134]], brim = [[0, .184, 0, .143, .161], [0, .188, 0, .156, .174], [0, .21, 0, .153, .171], [0, .216, 0, .141, .159]];
      shell(b, a, .012, (x, y, z) => y < .4 && !(z < -.35 && y < .52 && y > -.82 && Math.abs(x) < .72), .004, 8); b.tube(d, cape, { n: 26, sub: 4 });
      b.as(IRON); around(b, 18, t => stud(b, RIV, .0055, onTube(cape, 2, -.034, t, .0008)));
      b.tube(l, [[0, .198, 0, .143, .161], [0, .26, 0, .137, .155], [0, .318, 0, .104, .116], [0, .35, 0, .054, .06], [0, .359, 0, .004, .004]], { n: 30, sub: 5 }); b.tube(IRD, brim, { n: 30, sub: 1 }); around(b, 16, t => stud(b, RIV, .0068, onTube(brim, 2, .199, t, .0008)));
      b.pipe(IRD, [[0, .359, .03, .009], [0, .337, -.08, .011], [0, .25, -.158, .012], [0, .2, -.176, .012], [0, .13, -.173, .009]], { n: 7, sub: 4 }); b.pipe(IRD, [[0, .359, .03, .009], [0, .33, .1, .01], [0, .25, .156, .011], [0, .2, .177, .01]], { n: 7, sub: 4 });
    }
  } },
  chest: {
    torso(b, s, [a, d, l]) {
      const base = (g, z = 8) => b.tube(a, fat(TORSO, g, 0, z), { n: 30, sub: 5, pw: 2.35 });
      if (s === 'leather') { if (!worn) { base(.016); b.tube(d, [[0, -.08, 0, .176, .132], [0, -.03, 0, .18, .135]], { n: 26, sub: 1, pw: 2.3 }); } for (const q of [-1, 1]) b.pipe(d, [[q * .012, .53, -.095, .006], [q * .012, .36, -.153, .006], [q * .012, .12, -.126, .006]], { n: 5, sub: 4 }); for (let i = 0; i < 5; i++) b.pipe(l, [[-.02, .5 - i * .05, -.135 - i * .004, .004], [.02, .48 - i * .05, -.137 - i * .004, .004]], { n: 4, sub: 1 }); b.round(d, .1, .085, .02, .01, .09, .4, -.15, -8, -14); strap(b, 0x4c3018, .1, .177, .133, .035); b.as(IRON).round(BRASS, .045, .045, .015, .006, 0, .1, -.137); }
      if (s === 'woodplate') { b.as(WEAVE); if (!worn) b.tube(0x7a5a36, fat(TORSO, .012, 0, 8), { n: 24, sub: 4, pw: 2.3 }); b.as(WOOD); for (const [z, n] of [[-1, 6], [1, 6]]) for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) / n, x = u * .4; b.round([a, l, d, a][(i * 3) % 4], .062, .44 - Math.abs(u) * .12, .03, .012, x, .29, z * (.152 - u * u * .16), 0, -z * u * 70); } for (const y of [.43, .17]) strap(b, ROPE, y, .196 + (y > .3 ? .012 : 0), y > .3 ? .172 : .165, .022); }
      if (s === 'chain') { if (!worn) { base(.015); b.tube(a, [[0, .0, 0, .185, .138], [0, -.12, 0, .2, .155], [0, -.22, 0, .205, .165]], { n: 28, sub: 3, pw: 2.3 }); } strap(b, 0x5b3a20, .07, .19, .142, .04); b.as(IRON).round(BRASS, .05, .05, .016, .006, 0, .07, -.146); }
      if (s === 'iron') { b.as(HIDE); if (!worn) b.tube(0x4b3a2c, fat(TORSO, .012, 0, 8), { n: 26, sub: 4, pw: 2.3 }); b.as(IRON).tube(a, fat(TORSO, .024, 2, 7).map((r, i) => i === 0 ? [0, .17, 0, .175, .13] : r), { n: 30, sub: 5, pw: 2.4 }); if (!worn) for (const q of [-1, 1]) b.ico(l, .1, 3, 0, q * .08, .4, -.09, 6, 0, q * 8, 1, .78, .62, 0); for (let i = 0; i < 3; i++) b.tube(i % 2 ? a : d, [[0, .1 - i * .07, 0, .176 + i * .012, .132 + i * .01], [0, .15 - i * .07, 0, .179 + i * .008, .136 + i * .008]], { n: 28, sub: 1, pw: 2.3 }); around(b, 14, t => b.ico(l, .008, 1, 0, Math.sin(t) * .177, .165, Math.cos(t) * .136)); }
      if (s === 'brig') { // a coat of plates: brown leather with rows of small iron plates riveted onto it, a belt and an iron collar
        const R = [[0, -.12, 0, .192, .152], [0, -.05, 0, .178, .136], ...fat(TORSO, .018, 1, 7)], pw = 2.35, neck = [[0, .5, 0, .17, .118], [0, .54, .002, .135, .098], [0, .58, .006, .102, .086], [0, .615, .006, .084, .08], [0, .628, .006, .09, .086]];
        b.tube(a, R, { n: 32, sub: 5, pw }); b.as(IRON);
        for (const q0 of [-1.5708, 1.5708]) { for (let r = 0; r < 4; r++) { const y = .105 + r * .098; for (let c = -3; c <= 3; c++) { const q = arc(R, pw, y, q0, c * .05); plate(b, l, .043, .084, .005, onTube(R, pw, y, q, .0034)); for (const k of [-1, 1]) stud(b, RIV, .0042, onTube(R, pw, y + .03, arc(R, pw, y + .03, q, k * .014), .0058)); } } for (let c = -4; c <= 4; c++) stud(b, RIV, .004, onTube(R, pw, .47, arc(R, pw, .47, q0, c * .03), .001)); }
        b.as(HIDE); strap(b, d, .02, .19, .146, .034); b.as(IRON).round(IRD, .046, .042, .008, .003, 0, .02, -.149).box(d, .026, .022, .006, 0, .02, -.151);
        b.tube(l, neck, { n: 28, sub: 4 }); around(b, 12, t => stud(b, RIV, .0045, onTube(neck, 2, .56, t, .0008)));
      }
    },
    arm(b, s, [a, d, l], q) {
      if (s === 'leather' && !worn) { b.ico(a, .078, 3, 0, 0, -.016, 0, 0, 0, 0, .98, 1.2, 1.06, 0); limb(b, a, ARM, .013, 1, 5); b.tube(d, [[0, -.2, 0, .068, .073], [0, -.175, 0, .07, .074]], { n: 18, sub: 1 }); }
      if (s === 'iron') { b.as(HIDE); limb(b, 0x4b3a2c, ARM, .01, 1, 7); }
      if (s === 'brig') { const R = [[0, -.135, 0, .066, .071], [0, -.145, 0, .071, .076], [0, -.205, 0, .065, .07], [0, -.215, 0, .059, .064]]; b.as(IRON).tube(l, R, { n: 20, sub: 2 }); for (let k = 0; k < 4; k++) stud(b, RIV, .0045, onTube(R, 2, -.175, k * 1.5708 + .785, .001)); }
    },
    sho(b, s, [a, d, l], q) { // shoulder plates turn half as far as the arm
      if (s === 'woodplate') for (let i = 0; i < 2; i++) b.tube(i ? d : a, [[q * .01, .06 - i * .07, 0, .07, .078], [q * .012, .02 - i * .07, 0, .1 - i * .008, .108 - i * .008], [q * .012, -.03 - i * .07, 0, .1 - i * .008, .108 - i * .008]], { n: 12, sub: 1 });
      if (s === 'chain' && !worn) { b.ico(a, .078, 3, 0, 0, -.016, 0, 0, 0, 0, .98, 1.2, 1.06, 0); limb(b, a, ARM, .013, 1, 7); }
      if (s === 'iron') { b.as(IRON).blob(a, 5, (x, y, z, f) => !f && y < -.35 ? null : [x * .1 + q * .012, y * .088 + .012, z * .106], 70); b.ring(l, .098, .008, q * .012, -.018, 0, 90); }
      if (s === 'brig') { b.as(IRON); for (let i = 0; i < 3; i++) { const r = .114 - i * .012, S = [r * .92, .08, r], C = [q * .014, .016 - i * .042, 0]; b.blob(i === 1 ? IRD : l, 5, (x, y, z, f) => !f && y < -.28 ? null : [x * S[0] + C[0], y * S[1] + C[1], z * S[2] + C[2]], 70); for (const t of [-.8, 0, .8]) stud(b, RIV, .0045, onBlob(S, C, -.17, q * (1.5708 + t), .001)); } }
    },
    fore(b, s, [a, d, l]) { if (s === 'chain') limb(b, a, FORE, .01, 0, 3); if (s === 'iron') b.tube(a, [[0, -.05, 0, .056, .06], [0, -.12, 0, .056, .06], [0, -.2, 0, .042, .046]], { n: 18, sub: 4 });
      if (s === 'brig') { // a leather bracer with three iron splints along the back of the arm
        const R = [[0, -.025, 0, .052, .055], [0, -.06, 0, .056, .059], [0, -.14, 0, .05, .053], [0, -.2, 0, .043, .046], [0, -.212, 0, .041, .044]]; b.as(HIDE).tube(d, R, { n: 22, sub: 3 }); b.as(IRON);
        for (const k of [-1, 0, 1]) { const q0 = -1.5708 + k * .62, A = onTube(R, 2, -.07, q0)[0], B = onTube(R, 2, -.19, q0)[0], m = onTube(R, 2, -.13, q0, .003); plate(b, l, .017, len(A, B), .0045, [m[0], m[1], sub3(A, B)]); for (const y of [-.08, -.18]) stud(b, RIV, .0038, onTube(R, 2, y, q0, .0052)); }
      } },
  },
  hands: {
    fist(b, s, [a, d, l], q) { fist(b, a, q, s === 'brig' ? .006 : .005, s === 'brig' ? l : 0); },
    fore(b, s, [a, d, l]) { if (s === 'brig') { const R = [[0, -.14, 0, .055, .058], [0, -.15, 0, .056, .059], [0, -.235, 0, .04, .044]]; b.tube(a, R, { n: 18, sub: 3 }); b.pipe(d, [[0, -.16, -.058, .004], [0, -.22, -.047, .004]], { n: 5, sub: 1 }); b.as(IRON); for (let k = 0; k < 6; k++) stud(b, RIV, .004, onTube(R, 2, -.172, k * 1.0472 + .52, .001)); } else { b.tube(d, [[0, -.14, 0, .054, .057], [0, -.15, 0, .055, .058], [0, -.235, 0, .039, .043]], { n: 18, sub: 3 }); b.pipe(l, [[0, -.16, -.056, .004], [0, -.22, -.045, .004]], { n: 5, sub: 1 }); } },
  },
  legs: {
    torso(b, s, [a, d]) { if (worn) return; if (s === 'brig' || s === 'iron') b.as(HIDE); b.tube(s === 'iron' ? 0x4b3a2c : s === 'brig' ? d : a, [[0, -.09, 0, .145, .115], [0, -.04, 0, .172, .132], [0, .05, 0, .182, .135], [0, .13, 0, .17, .124]], { n: 26, sub: 4, pw: 2.3 }); strap(b, 0x4c3018, .115, .178, .131, .03); },
    leg(b, s, [a, d, l], q) {
      b.as(s === 'chain' ? MAIL : s === 'woodplate' ? WEAVE : HIDE); limb(b, { leather: a, woodplate: 0x7a5a36, chain: a, iron: 0x4b3a2c, brig: d }[s], LEG, .02); b.as(KIND[s]);
      if (s === 'leather' && !worn) b.pipe(d, [[q * .108, .03, 0, .006], [q * .112, -.15, 0, .006], [q * .078, -.4, 0, .005]], { n: 5, sub: 4 });
      if (s === 'woodplate') { for (let i = -1; i < 2; i++) b.round([l, a, d][i + 1], .052, .34, .025, .01, i * .054, -.18, -.118 + Math.abs(i) * .02, 4, -i * 24); strap(b, ROPE, -.08, .122, .142, .02); strap(b, ROPE, -.28, .1, .125, .02); }
      if (s === 'iron') { b.blob(a, 6, (x, y, z, f) => !f && z > .25 ? null : [x * .12, y * .2 - .17, z * .13], 70); b.pipe(l, [[0, 0, -.124, .006], [0, -.16, -.134, .009], [0, -.34, -.11, .006]], { n: 7, sub: 4 }); }
      if (s === 'brig') { // leather over the thigh, three columns of iron splints on it
        const S = [.12, .2, .13], C = [0, -.17, 0]; b.blob(d, 6, (x, y, z, f) => !f && z > .25 ? null : [x * S[0], y * S[1] + C[1], z * S[2]], 70); b.as(IRON);
        for (const k of [-1, 0, 1]) for (const e of [.44, .08, -.28]) { const A = onBlob(S, C, e + .16, k * .5)[0], B = onBlob(S, C, e - .16, k * .5)[0], m = onBlob(S, C, e, k * .5, .0032); plate(b, l, .034, len(A, B), .0045, [m[0], m[1], sub3(A, B)]); stud(b, RIV, .0042, onBlob(S, C, e + .11, k * .5, .0055)); }
      }
    },
    shin(b, s, [a, d, l], q) { b.as(s === 'chain' ? MAIL : HIDE); limb(b, { leather: a, woodplate: 0x7a5a36, chain: a, iron: 0x4b3a2c, brig: d }[s], SHIN, .014, 0, 4); b.as(KIND[s]); if (s === 'iron') b.ico(l, .075, 3, 0, 0, 0, -.026, 0, 0, 0, .95, .95, .8, 0); if (s === 'brig') { const S = [.0684, .0684, .0569], C = [0, 0, -.028]; b.as(IRON).ico(l, .072, 3, 0, ...C, 0, 0, 0, .95, .95, .79, 0); for (const [e, k] of [[.8, 0], [-.8, 0], [0, .85], [0, -.85]]) stud(b, RIV, .0045, onBlob(S, C, e, k, .0008)); } },
  },
  feet: { foot(b, s, [a, d, l]) { if (!worn || (s !== 'iron' && s !== 'brig')) return; if (s === 'brig') { b.as(IRON); for (let i = 1; i < 4; i++) { b.tube(i % 2 ? l : IRD, [[0, -.018 - i * .009, -.03 - i * .034, .055, .052 - i * .0055], [0, -.024 - i * .009, -.068 - i * .034, .056, .046 - i * .0055]], { axis: 'z', n: 16, sub: 1 }); for (const k of [-1, 1]) stud(b, RIV, .0038, [[k * .0565, -.021 - i * .009, -.049 - i * .034], [k, 0, 0]]); } return; } for (let i = 0; i < 4; i++) b.tube(i % 2 ? d : l, [[0, -.018 - i * .009, -.03 - i * .034, .053, .05 - i * .0055], [0, -.024 - i * .009, -.068 - i * .034, .054, .044 - i * .0055]], { axis: 'z', n: 16, sub: 1 }); }, shin(b, s, [a, d, l]) {
    if (worn) { if (s === 'leather') for (let i = 0; i < 4; i++) b.pipe(0xd9c39a, [[-.025, -.2 - i * .045, -.066, .003], [.025, -.215 - i * .045, -.066, .003]], { n: 4, sub: 1 }); if (s === 'brig') { b.as(IRON); for (const k of [-1, 1]) { b.box(l, .015, .17, .004, k * .012, -.265, -.069); for (const y of [-.195, -.335]) stud(b, RIV, .0036, [[k * .012, y, -.071], [0, 0, -1]]); } } return; }
    const metal = s === 'iron', boot = s === 'woodplate' ? 0x6b4a2a : s === 'chain' ? 0x5b3a20 : a; b.as(metal ? IRON : HIDE); b.tube(boot, [[0, -.115, .01, .074, .08], [0, -.13, .01, .075, .082], [0, -.25, .005, .06, .064], [0, -.35, .002, .052, .058], [0, -.4, 0, .05, .058]], { n: 20, sub: 4 });
    b.tube(boot, [[0, -.395, .07, .034, .038], [0, -.39, .03, .047, .05], [0, -.398, -.05, .052, .043], [0, -.41, -.125, .055, .032], [0, -.418, -.185, .042, .02]], { axis: 'z', n: 18, sub: 4 }); b.as(HIDE).tube(0x2b2019, [[0, -.43, .078, .032, .009], [0, -.43, .02, .05, .011], [0, -.43, -.12, .058, .011], [0, -.43, -.2, .036, .009]], { axis: 'z', n: 14, sub: 3 }); b.as(KIND[s]);
    if (s === 'leather') { b.tube(l, [[0, -.12, .01, .08, .086], [0, -.15, .01, .079, .085]], { n: 18, sub: 1 }); for (let i = 0; i < 4; i++) b.pipe(0xd9c39a, [[-.025, -.2 - i * .045, -.062, .0035], [.025, -.215 - i * .045, -.062, .0035]], { n: 4, sub: 1 }); }
    if (s === 'chain') b.tube(a, [[0, -.11, .01, .08, .086], [0, -.24, .006, .068, .072]], { n: 20, sub: 2 }); if (s === 'woodplate') for (let i = -1; i < 2; i++) b.round([l, a, d][i + 1], .038, .22, .02, .008, i * .042, -.24, -.074 + Math.abs(i) * .014, 3, -i * 28);
    if (metal) { b.pipe(l, [[0, -.12, -.074, .006], [0, -.24, -.064, .008], [0, -.36, -.058, .006]], { n: 7, sub: 3 }); for (let i = 0; i < 4; i++) b.tube(i % 2 ? d : l, [[0, -.4, -.05 - i * .034, .056 - i * .002, .047 - i * .006], [0, -.404, -.088 - i * .034, .056 - i * .004, .042 - i * .006]], { axis: 'z', n: 16, sub: 1 }); }
  } },
};
const isMetal = s => s === 'chain' || s === 'iron' || s === 'brig'; // brig is leather too, but only IRON and MAIL surfaces shine
// What is worn is soft cloth, cut to the body and bending with it (see flesh.js), and stiff pieces, each fixed to one joint. `worn` leaves the soft part out of the pieces below
let worn = false;
const wearBuild = (id, part, side) => { const it = ITEMS[id], f = WEAR[it.slot]?.[part]; if (!f) return null; const b = new Build(9); b.as(KIND[it.set]); f(b, it.set, SETC[it.set], side); return b.p.length ? b : null; };
const FIT = { torso: [1, 1, 1.05], leather: [1, 1, .97], leg: [1.04, 1, 1.05], arm: [.95, 1, .95], sho: [.93, 1, .95], fore: [.92, 1, .92], shin: [1.02, 1, 1.04] };
const wearGeo = (id, part, side) => once(`w${id}${part}${side}`, () => { worn = true; const g = wearBuild(id, part, side)?.geo() ?? null; worn = false; const fit = part === 'torso' && ITEMS[id].set === 'leather' ? FIT.leather : FIT[part]; if (g && fit) g.scale(...fit); return g; });
const hairMade = (kind, n, sk, h) => { const b = new Build(4.5, 1.6); b.grain = 1; b.as(FUR); (kind ? BEARD : HAIR)[n](b, h, sk); return b.geo(); }, hairBase = (kind, n) => once(`hb${kind}${n}`, () => hairMade(kind, n, 0, 0xff0000));
const hairGeo = (kind, n, sk, h) => once(`h${kind}${n},${sk},${h}`, () => { // made once in pure red, then only coloured. What is not pure red is a ribbon or a ring. Stubble mixes with the skin and is made each time
  if (!n || (kind && n === 1)) return hairMade(kind, n, sk, h); const g = hairBase(kind, n), A = g.attributes, a = A.color.array, C = new Float32Array(a), c = new THREE.Color(h), o = new THREE.BufferGeometry(); for (let i = 0; i < C.length; i += 3) if (a[i + 1] < 1e-4 && a[i + 2] < 1e-4) { C[i + 1] = a[i] * c.g; C[i + 2] = a[i] * c.b; C[i] = a[i] * c.r; }
  for (const k in A) o.setAttribute(k, A[k]); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setIndex(g.index); g.computeBoundingSphere(); o.boundingSphere = g.boundingSphere; return o;
});
// eyeballs with iris, pupil and a small light in them, and the eyebrows
const eyeGeo = h => once(`eyes${h}`, () => {
  const b = new Build(3, 1.6), [x, y, z] = F.EYES, r = .0124; b.as(SKIN);
  for (const s of [-1, 1]) {
    b.blob(0xffffff, 5, (u, v, w) => [s * x + u * r, y + v * r, z + w * r], 80); const P = b.p, C = b.c, n = P.length; for (let i = n - 5 * 5 * 4 * 0 - 3; i >= 0 && Math.hypot(P[i] - s * x, P[i + 1] - y, P[i + 2] - z) < r * 1.05; i -= 3) { const q = Math.hypot(P[i] - s * (x - .0006), P[i + 1] - y + .0004), f = P[i + 2] < z, c = f && q < .0028 ? [.006, .005, .005] : f && q < .0046 ? [.1, .052, .026] : f && q < .006 ? [.062, .031, .016] : f && q < .0071 ? [.018, .012, .01] : [.36 - Math.max(0, q - .008) * 14, .32 - Math.max(0, q - .008) * 17, .295 - Math.max(0, q - .008) * 17]; C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; }
    b.ico(0xffffff, .0008, 1, 0, s * x + .0024, y + .0021, z - r + .0005);
    b.as(FUR); for (let i = 0; i < 46; i++) { const t = i / 45, X = s * (.0095 + t * .0425), row = i % 2 * .0026, Y = .1635 + Math.sin(t * 2.4) * .0055 - t * .001 + row, Z = -.0996 + t * t * .0172, l = .0095 - t * .004; b.pipe(h, [[X, Y - .002, Z, .0019], [X + s * l * .5, Y + .0012 - t * .001, Z - .0006 + t * .001, .0022], [X + s * l, Y + .001 - t * .003, Z + l * t * .6, .0005]], { n: 4, sub: 1 }); } b.as(SKIN);
  }
  return b.geo();
});
// the soft part of what people wear: [name in flesh.js, colour, surface, bits of the body it hides]. Places: 0 hips, 1 trunk, 2 neck, 3 shoulder, 4 upper arm, 5 elbow, 6 forearm, 7 wrist, 8 knee above, 9 knee below, 10 shin, 11 ankle
const bits = (...l) => l.reduce((a, i) => a | 1 << i, 0), LEGS = bits(0, 8, 9, 10), SOFT = {
  chest: { leather: ['shirt', 0x8a5a33, HIDE, bits(1, 3)], woodplate: ['under', 0x7a5a36, WEAVE, bits(1, 3, 4)], chain: ['mail', 0x8f999f, MAIL, bits(1, 3, 4, 5)], iron: ['under', 0x4b3a2c, HIDE, bits(1, 3, 4)], brig: ['under', 0x4a3020, HIDE, bits(1, 3, 4)] },
  legs: { leather: ['pants', 0x7d5230, HIDE, LEGS], woodplate: ['pants', 0x7a5a36, WEAVE, LEGS], chain: ['pants', 0x8f999f, MAIL, LEGS], iron: ['pants', 0x4b3a2c, HIDE, LEGS], brig: ['pants', 0x4a3020, HIDE, LEGS] },
}, BOOTS = { leather: [0x8a5a33, HIDE], woodplate: [0x6b4a2a, HIDE], chain: [0x5b3a20, HIDE], iron: [0x6c7881, IRON], brig: [0x4a3020, HIDE] }, skinMat = k => k === MAIL || k === IRON ? METAL : MAT;
// a piece of clothing on its own, for the pictures and for lying on the ground: just what somebody who wears only this has on
export const outfitGeo = id => once('o' + id, () => {
  const p = new Person([0, 0, 0, 0], 0), slot = ITEMS[id].slot, J = p.j, hands = slot === 'hands'; p.wear([id]); for (const [s, k] of [['L', -1], ['R', 1]]) { J['arm' + s].rotation.z = hands ? 0 : k * F.REST.arm; J['leg' + s].rotation.z = k * F.REST.leg; } halves(p); p.g.updateMatrixWorld(true);
  const l = [...p.extra, ...(slot === 'legs' ? [p.shorts] : slot === 'feet' ? p.feet : hands ? p.hands : [])], out = { position: [], normal: [], color: [], dk: [] }, I = []; let n = 0;
  for (const m of l) { const g = new THREE.BufferGeometry(), A = m.geometry.attributes; for (const k of ['position', 'normal']) g.setAttribute(k, A[k].clone()); if (!m.isSkinnedMesh) { g.applyMatrix4(m.matrixWorld); if (hands) g.translate(m.matrixWorld.elements[12] < 0 ? .085 : -.085, 0, 0); } for (const k in out) { const a = (g.attributes[k] ?? A[k]).array; for (let i = 0; i < a.length; i++) out[k].push(a[i]); } const c = A.position.count, x = m.geometry.index?.array; for (let i = 0; i < (x?.length ?? c); i++) I.push(n + (x ? x[i] : i)); n += c; }
  p.free(); const g = new THREE.BufferGeometry(); for (const k in out) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], k === 'dk' ? 4 : 3)); g.setIndex(I); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); return g;
});

const { HIPY, KNEE, ANKLE, SOLE, HIP, WAIST, SHY, SHOULDER, ELBOW, GRIP, NECK } = F;
const JOINTS = [['torso', 0, WAIST, 0, 0], ['head', 0, NECK, 0, 0], ['armL', -SHOULDER, SHY, 0, -1], ['armR', SHOULDER, SHY, 0, 1], ['legL', -HIP, HIPY, 0, -1], ['legR', HIP, HIPY, 0, 1]], CHILD = { armL: ['foreL', -ELBOW], armR: ['foreR', -ELBOW], legL: ['shinL', -KNEE], legR: ['shinR', -KNEE], shinL: ['footL', -ANKLE], shinR: ['footR', -ANKLE], foreL: ['fistL', -GRIP], foreR: ['fistR', -GRIP] };
// Joints that turn half as far as the joint they sit in: [name, joint, what it hangs on (null: turned half between trunk and limb)]
const HALF = ['L', 'R'].flatMap(s => [['sho' + s, 'arm' + s, 'torso'], ['hip' + s, 'leg' + s, null], ['elb' + s, 'fore' + s, 'arm'], ['kne' + s, 'shin' + s, 'leg']]), UNTURNED = new THREE.Quaternion(), BALL = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.5);
// Sitting. hip: height of the hip joint. tilt: how far the pelvis leans back. legs: thigh from hanging straight down, knee, foot, spread. arms: the same, then the hand [x, twist]
// 1: both knees up, a hand on each. 2: leaning back on both hands, the legs stretched out. For these two, feet: where the ankles go [aside, ahead, over the ground, farthest from the hip], see settle(). 3 and 4: on the bench of a boat, with and without a paddle
const BENCH = { hip: .36, tilt: -.04, trunk: -.1, head: 0, legL: [1.72, 1.25, -.47, .15], legR: [1.76, 1.3, -.46, .15], armL: [-.1, 1.3, .1], armR: [-.1, 1.3, .1], hand: [.25, 1.3] };
const SITS = [null,
  { hip: .108, tilt: .1, trunk: -.04, head: -.04, feet: { L: [.15, -.57, .078, .74], R: [.16, -.5, .078, .74] }, palms: 'knee' },
  { hip: .126, tilt: .42, trunk: .34, head: -.2, feet: { L: [.17, -.805, .074, .815], R: [.15, -.765, .074, .79] }, palms: 'floor' }, BENCH, BENCH,
  { hip: .1, tilt: -.04, trunk: -.06, head: 0, legL: [1.13, 1.12, .02, .56], legR: [1.13, 1.12, .02, .56], armL: [.4, .98, .08], armR: [.4, .98, .08], hand: [.2, 1.2] }]; // 5: on a horse, the reins in both hands
export const PALM = { knee: .078, floor: .038 }; // how high the middle of the hand lies over the knee joint, and over the ground
const WRIST = .07, PADDLE = [.46, .5, 1.28]; // from the top of the paddle: its origin, the lower hand, the middle of the blade
const LEVEL = () => 0, qH = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vD = new THREE.Vector3(), vT = new THREE.Vector3(), vP = new THREE.Vector3(), mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), RIGHT = new THREE.Vector3(1, 0, 0);
const halves = P => { const J = P.j; for (const [n, j, base] of HALF) { const h = J[n]; if (base === 'torso' || base === null) h.position.copy(J[j].position); h.quaternion.copy(base === 'torso' ? J.torso.quaternion : UNTURNED).slerp(J[j].quaternion, .5); } };
// The soft dark under a body that sits on the ground: [x, z, width, length] of each patch
const DARK = [null, [[0, .02, .62, .56], [-.15, -.6, .26, .44], [.16, -.53, .26, .44]], [[0, .02, .64, .6], [-.14, -.46, .3, .95], [.13, -.44, .3, .92], [-.3, .42, .28, .32], [.3, .42, .28, .32]]];
let blot = null; const darkGeo = k => once('dark' + k, () => { const P = [], U = [], I = []; DARK[k].forEach(([x, z, w, l], i) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + a * w / 2, 0, z + b * l / 2); U.push((a + 1) / 2, (b + 1) / 2); } I.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; });
const darkMat = () => { if (!blot) { const D = new Uint8Array(32 * 32 * 4); for (let i = 0; i < 1024; i++) { const r = Math.min(1, Math.hypot(i % 32 - 15.5, (i >> 5) - 15.5) / 15.5); D[i * 4 + 3] = 255 * (1 - r * r * (3 - 2 * r)); } blot = new THREE.DataTexture(D, 32, 32); blot.magFilter = blot.minFilter = THREE.LinearFilter; blot.needsUpdate = true; } return new THREE.MeshBasicMaterial({ map: blot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); };
let makeItem = () => new THREE.Object3D(), inverse = null; export const setItemMaker = f => { makeItem = f; };

// Everything people can wear and be, in small portions: made before it is needed, so that nobody's arrival stops the picture
export const ahead = (first, then) => { // first: the outfits in the menu; then() is called when those two can be drawn in full detail
  const l = [], dress = (eq, far) => l.push(() => { const p = new Person([0, 0, 0, 0], far); p.wear(eq); p.free(); }), c = SKINS[0]; l.push(() => F.headSkin(c, 0), () => F.bodySkin(c, 0, 0), () => F.hand(c, 0, 1, 0), () => F.hand(c, 1, 1, 0), () => F.foot(c, 1, 0)); for (const eq of first) { eq.forEach(id => dress([id])); dress(eq); } l.push(then); dress([]); dress([], true); for (let i = 1; i < HAIR.length; i++) l.push(() => hairBase(0, i)); for (let i = 2; i < BEARD.length; i++) l.push(() => hairBase(1, i)); for (const id in ITEMS) if (ITEMS[id].slot) { dress([id]); dress([id], true); } return l; };
// How each kind hangs on the back: the long axis leans to one shoulder; flip turns it end over end, roll about its length
const SLING = { gun: { x: 0, y: .3, z: .15, lean: .62, flip: true, roll: 0 }, spear: { x: 0, y: .34, z: .14, lean: .5, flip: false, roll: 0 }, bow: { x: 0, y: .3, z: .16, lean: .75, flip: false, roll: Math.PI / 2 } };
export class Person {
  constructor(look, far) {
    this.g = new THREE.Group(); this.g.rotation.order = 'YXZ'; this.hips = new THREE.Group(); this.g.add(this.hips); this.j = { hips: this.hips };
    const joint = (n, parent, x, y, z, side) => { const j = new THREE.Group(); j.position.set(x, y, z); j.userData = { part: n.replace(/[LR]$/, ''), side }; parent.add(j); this.j[n] = j; const c = CHILD[n]; if (c) joint(c[0], j, 0, c[1], 0, side); };
    for (const [n, x, y, z, s] of JOINTS) joint(n, this.hips, x, y, z, s);
    for (const [n, j, base] of HALF) { const h = this.j[n] = new THREE.Group(); h.userData = { part: n.slice(0, 3), side: n.endsWith('L') ? -1 : 1 }; h.position.copy(this.j[j].position); (base === 'torso' || base === null ? this.hips : this.j[j].parent).add(h); }
    if (!inverse) { const J = this.j; for (const s of ['L', 'R']) { const k = s === 'L' ? -1 : 1; J['arm' + s].rotation.z = k * F.REST.arm; J['leg' + s].rotation.z = k * F.REST.leg; } halves(this); this.g.updateMatrixWorld(true); inverse = F.BONES.map(n => J[n].matrixWorld.clone().invert()); for (const s of ['L', 'R']) J['arm' + s].rotation.z = J['leg' + s].rotation.z = 0; }
    this.bones = new THREE.Skeleton(F.BONES.map(n => this.j[n]), inverse);
    const part = p => { const m = new THREE.Mesh(undefined, MAT); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
    this.body = this.soft(); this.shorts = this.soft(); this.face = part(this.j.head); this.eyes = part(this.j.head); this.eyes.castShadow = false; this.hands = [part(this.j.fistL), part(this.j.fistR)]; this.feet = [part(this.j.footL), part(this.j.footR)];
    this.cap = new THREE.Group(); this.cap.scale.set(...CAP.slice(0, 3)); this.cap.position.set(0, CAP[3], CAP[4]); this.j.head.add(this.cap); this.hair = part(this.cap); this.beard = part(this.cap); this.extra = []; this.eq = []; this.eqKey = ''; this.far = far ? 1 : 0;
    this.hand = new THREE.Group(); this.j.fistR.add(this.hand); this.step = this.stroke = this.rung = this.off = this.drop = 0; this.lead = 1; this.s = { v: 0, acc: 0, go: 0, run: 0, fast: 0, side: 0, turn: 0, fly: 0, climb: 0, bend: 0, push: 0, y: 0, sit: 0 }; this.j.legL.rotation.order = this.j.legR.rotation.order = 'YXZ'; this.sw = 1; this.heldId = 0; this.fall = 0; this.setLook(look);
  }
  soft(g, mat = MAT) { const m = new THREE.SkinnedMesh(g, mat); m.boundingSphere = BALL; m.castShadow = m.receiveShadow = true; m.bind(this.bones, new THREE.Matrix4()); this.g.add(m); return m; } // a skin that follows the bones
  free() { this.bones.dispose(); this.dark?.material.dispose(); }
  setLook(l) { const key = (l = cleanLook(l)).join(); if (key === this.lKey) return; this.lKey = key; this.look = l; this.skin(); } // [skin, hair, hair colour, beard]
  wear(eq) { const key = eq.join(); if (key === this.eqKey) return; this.eqKey = key; this.eq = eq.filter(id => ITEMS[id]); this.skin(); }
  lod(far) { if ((far = +far) !== this.far) { this.far = far; this.skin(); } } // people far away are drawn with fewer points
  skin() {
    const [a, hair, hc, beard] = this.look, sk = SKINS[a], h = HAIR_COLORS[hc], far = this.far, set = s => ITEMS[this.eq.find(id => ITEMS[id].slot === s)]?.set, chest = set('chest'), legs = set('legs'), feet = set('feet'), hat = set('head'), glove = set('hands'), top = chest && SOFT.chest[chest], low = legs ? SOFT.legs[legs] : ['shorts', CLOTH, WEAVE, 1], sides = [-1, 1], it = ITEMS[this.heldId], plate = isMetal, two = it && (it.kind === 'bow' || it.long || it.row);
    this.body.geometry = F.bodySkin(sk, low[3] | (top?.[3] ?? 0) | (feet ? bits(10, 11) : 0), far); this.shorts.geometry = F.cloth(legs && feet ? 'tucked' : low[0], low[1], far, low[2]); this.shorts.material = skinMat(low[2]);
    this.thick = (plate(legs) ? .03 : legs ? .008 : 0) + (plate(glove) ? .02 : glove ? .004 : 0); /* plates on knees and wrists: sitting, the arms lie higher */ for (const m of this.extra) m.parent?.remove(m); this.extra = []; if (top) this.extra.push(this.soft(F.cloth(top[0], top[1], far, top[2]), skinMat(top[2])));
    const put = (g, mat, j) => { if (!g) return; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; j.add(m); this.extra.push(m); };
    this.hands.forEach((m, i) => { const open = i ? !it || it.kind === 'live' ? 1 : it.id === 'rock' ? 2 : 0 : two ? 0 : 1; m.geometry = glove ? F.hand(SETC[glove][0], open, sides[i], far, glove === 'brig' ? .0048 : .004) : F.hand(sk, open, sides[i], far); m.material = glove && isMetal(glove) ? METAL : MAT; });
    this.feet.forEach((m, i) => { m.geometry = feet ? F.boot(BOOTS[feet][0], sides[i], far, BOOTS[feet][1]) : F.foot(sk, sides[i], far); m.material = feet ? skinMat(BOOTS[feet][1]) : MAT; if (feet) put(F.shaft(BOOTS[feet][0], far, BOOTS[feet][1]), skinMat(BOOTS[feet][1]), this.j[i ? 'shinR' : 'shinL']); });
    for (const id of this.eq) for (const j of Object.values(this.j)) { const { part, side } = j.userData, slot = ITEMS[id].slot, p = part === 'kne' ? slot === 'legs' ? 'shin' : 0 : part === 'shin' && slot === 'legs' ? 0 : part === 'fist' ? 0 : part; if (p && WEAR[slot][p]) put(wearGeo(id, p, side), isMetal(ITEMS[id].set) ? METAL : MAT, p === 'head' ? this.cap : j); }
    this.face.geometry = F.headSkin(sk, far); this.eyes.geometry = eyeGeo(h); this.hair.geometry = hairGeo(0, hair, sk, h); this.beard.geometry = hairGeo(1, beard, sk, h); this.hair.visible = !hat; this.beard.visible = hat !== 'brig' && hat !== 'chain'; this.face.visible = this.eyes.visible = true;
  }
  back(ids) { // weapons tied across the back, crossing each other
    const key = ids.join(); if (key === this.backKey) return; this.backKey = key; if (this.slung) { this.slung.removeFromParent(); this.slung = null; } if (!ids.length) return;
    const g = this.slung = new THREE.Group(); ids.forEach((id, i) => { const it = ITEMS[id]; if (!it) return; const m = makeItem(id), box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), w = new THREE.Group();
      m.traverse(o => { o.castShadow = !o.material?.isShaderMaterial; }); m.position.sub(c); const ax = s.x >= s.y && s.x >= s.z ? 'x' : s.y >= s.z ? 'y' : 'z', o = SLING[it.long ? 'gun' : it.kind === 'bow' ? 'bow' : 'spear'], from = new THREE.Vector3(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0).multiplyScalar(o.flip ? -1 : 1), side = i ? -1 : 1, to = new THREE.Vector3(o.lean * side, 1, 0).normalize();
      w.quaternion.setFromUnitVectors(from, to); w.rotateOnAxis(from, o.roll); w.add(m); const h = new THREE.Group(); h.position.set(o.x * side, o.y, o.z + i * .035); h.add(w); g.add(h); });
    this.j.torso.add(g);
  }
  hold(id) {
    if (id === this.heldId) return; this.heldId = id; this.hand.clear(); if (this.tool) this.tool.removeFromParent(); this.tool = null; if (this.load) this.j.torso.remove(this.load); this.load = null; this.skin(); if (!id) return; const m = makeItem(id), it = ITEMS[id]; m.traverse(o => { o.castShadow = !o.material?.isShaderMaterial; });
    if (it.kind === 'live') { m.position.set(-.02, -.06, -.275); m.rotation.set(0, -Math.PI / 2 + .12, 0); this.j.torso.add(this.load = m); } else { pose3(m, it); this.hand.add(m); if (it.row) this.tool = m; } // a hen lies across the chest in both arms
  }
  // Puts a hand on a point (seen from the hips), the elbow hanging out and down; the fist closes around a shaft that runs along `way`
  bendArm(s, at, B, Z, px = .55, pz = .25) { // B: from the elbow to the point. Afterwards qA tells how the forearm lies
    const L = s < 0 ? 'L' : 'R', J = this.j, A = ELBOW, sh = vA.set(s * SHOULDER, SHY - WAIST, 0).applyEuler(J.torso.rotation); sh.y += WAIST; const to = vB.copy(at).sub(sh), l = clamp(to.length(), .2, A + B - .004); to.normalize();
    const c = clamp((A * A + l * l - B * B) / (2 * A * l), -1, 1), pole = vC.set(s * px, -1, pz); pole.addScaledVector(to, -pole.dot(to)).normalize(); const up = vD.copy(to).multiplyScalar(c).addScaledVector(pole, Math.sqrt(1 - c * c)), bend = Math.PI - Math.acos(clamp((A * A + B * B - l * l) / (2 * A * B), -1, 1));
    const z = to.multiplyScalar(-1).addScaledVector(up, to.dot(up) * -1).normalize(), y = up.multiplyScalar(-1), x = pole.crossVectors(y, z); qA.setFromRotationMatrix(mB.makeBasis(x, y, z)); J['arm' + L].quaternion.slerp(qA, Z); J['fore' + L].quaternion.slerp(qB.setFromAxisAngle(RIGHT, bend), Z);
    qA.multiply(qB.setFromAxisAngle(RIGHT, bend));
  }
  // Puts an ankle on a point (seen from the hips) with the knee towards `pole`. Afterwards this.knee[L] is where the knee is, and qA tells how the shin lies
  bendLeg(L, at, pole, Z) {
    const J = this.j, A = KNEE, B = ANKLE, hip = J['leg' + L].position, to = vB.copy(at).sub(hip), l = clamp(to.length(), .2, A + B - .004); to.normalize();
    const c = clamp((A * A + l * l - B * B) / (2 * A * l), -1, 1), p = vC.copy(pole).addScaledVector(to, -pole.dot(to)).normalize(), down = vD.copy(to).multiplyScalar(c).addScaledVector(p, Math.sqrt(1 - c * c)), bend = Math.PI - Math.acos(clamp((A * A + B * B - l * l) / (2 * A * B), -1, 1));
    ((this.knee ??= { L: new THREE.Vector3(), R: new THREE.Vector3() })[L]).copy(down).multiplyScalar(A).add(hip); const z = to.addScaledVector(down, -to.dot(down)).normalize(), y = down.multiplyScalar(-1), x = p.crossVectors(y, z);
    qA.setFromRotationMatrix(mB.makeBasis(x, y, z)); J['leg' + L].quaternion.slerp(qA, Z); J['shin' + L].quaternion.slerp(qB.setFromAxisAngle(RIGHT, -bend), Z); qA.multiply(qB);
  }
  // Sitting on the ground: the feet and the hands are put exactly on it, however it slopes. floor(x, z): its height seen from where the person sits, x to the right, z to the back
  settle(L, P, floor, Z, eats) {
    const J = this.j, h = this.hips, s = L === 'L' ? -1 : 1, knees = P.palms === 'knee', [fx, fz, up, far] = P.feet[L], at = this.pA ??= new THREE.Vector3(), n = this.pN ??= new THREE.Vector3(), w = this.pW ??= new THREE.Vector3(), q = this.pH ??= new THREE.Vector3(), e = .09; qH.copy(h.quaternion).invert();
    const flat = (o, x, z) => o.set((floor(x - e, z) - floor(x + e, z)) / 2 / e, 1, (floor(x, z - e) - floor(x, z + e)) / 2 / e).normalize(), inHips = o => o.sub(h.position).applyQuaternion(qH);
    q.copy(J['leg' + L].position).applyQuaternion(h.quaternion).add(h.position); let x = s * fx, z = fz; for (let i = 0; i < 6; i++) { at.set(x, floor(x, z) + up, z); const d = at.distanceTo(q); if (d <= far) break; z *= far / d; } // as far as the leg reaches
    flat(n, x, z); inHips(at); w.set(s * (knees ? .22 : .1), 1, knees ? -.3 : 0).applyQuaternion(qH); this.bendLeg(L, at, w, Z); const knee = this.knee[L], foot = J['foot' + L];
    if (knees) w.set(-s * .2, 0, 1); else { w.copy(at).sub(knee).applyQuaternion(h.quaternion).normalize(); n.copy(w).multiplyScalar(-1).addScaledVector(UP, .25).normalize(); w.set(-s * .34, -.9, .35); } // flat on the ground, or on the heel with the toes up. w: from the toes to the heel
    n.applyQuaternion(qH); w.applyQuaternion(qH).addScaledVector(n, -w.dot(n)).normalize(); qC.setFromRotationMatrix(mB.makeBasis(vC.crossVectors(n, w), n, w)); foot.quaternion.slerp(qA.invert().multiply(qC), Z); if (eats) return;
    if (knees) { // the palm on the kneecap, the fingers over it
      const leg = J['leg' + L].position; n.copy(leg).add(at).multiplyScalar(-.5).add(knee).normalize(); w.copy(at).sub(knee).normalize().multiplyScalar(-1).addScaledVector(q.copy(knee).sub(leg).normalize(), -1.1).normalize(); at.copy(knee).addScaledVector(n, PALM.knee + this.thick).addScaledVector(w, .012); this.palm(s, at, n, w, Z, .95, .35); return;
    }
    q.set(s * SHOULDER, SHY - WAIST, 0).applyEuler(J.torso.rotation); q.y += WAIST; q.applyQuaternion(h.quaternion).add(h.position); x = s * .29; z = q.z + .1; for (let i = 0; i < 8; i++) { at.set(x, floor(x, z) + PALM.floor, z); if (Math.hypot(at.x - s * .04 - q.x, at.y - q.y, at.z - .055 - q.z) < .512) break; x += (q.x - x) * .3; z += (q.z + .02 - z) * .3; }
    flat(n, x, z).applyQuaternion(qH); inHips(at); w.set(-s * .5, 0, -.8).applyQuaternion(qH); this.palm(s, at, n, w, Z, .5, 1.6);
  }
  // Lays the flat hand on something. at: the middle of the hand, n: away from the surface, back: from the fingers to the wrist (all seen from the hips)
  palm(s, at, n, back, Z, px, pz) {
    const L = s < 0 ? 'L' : 'R', x = (this.pX ??= new THREE.Vector3()).copy(n).multiplyScalar(s), y = (this.pY ??= new THREE.Vector3()).copy(back).addScaledVector(n, -back.dot(n)).normalize(); qC.setFromRotationMatrix(mB.makeBasis(x, y, vD.crossVectors(x, y))); const Q = (this.pQ ??= new THREE.Quaternion()).copy(qC);
    vT.copy(at).addScaledVector(y, WRIST); this.bendArm(s, vT, GRIP - WRIST, Z, px, pz); const f = this.j['fist' + L]; qC.copy(qA).invert().multiply(Q); f.quaternion.copy(UNTURNED).slerp(qC, Z); f.position.set(0, -WRIST, 0).applyQuaternion(f.quaternion); f.position.y -= GRIP - WRIST;
  }
  reach(s, at, way, Z) {
    this.bendArm(s, at, GRIP, Z); const L = s < 0 ? 'L' : 'R', J = this.j, x = vC, y = vD, z = vB; y.set(0, 1, 0).applyQuaternion(qA); z.set(0, 0, 1).applyQuaternion(qA); const k = z.dot(way) < 0 ? -1 : 1; z.copy(way).multiplyScalar(k); y.addScaledVector(z, -y.dot(z)).normalize(); x.crossVectors(y, z); qC.setFromRotationMatrix(mB.makeBasis(x, y, z)); J['fist' + L].quaternion.copy(qA.invert().multiply(qC)).slerp(UNTURNED, 1 - Z);
  }
  // Rowing: the blade goes in far ahead, is drawn back beside the hull and swings forward through the air. side: 1 right, -1 left
  row(dt, v, Z) {
    const S = this.s, J = this.j, soft = (k, to, r) => S[k] = (S[k] ?? 0) + (to - (S[k] ?? 0)) * (1 - Math.exp(-dt * r)); if (v.row) this.oar = (this.oar ?? 0) + dt * .78; if (v.stroke !== undefined) this.oar = v.stroke; const n = this.oar ?? 0, beat = Math.floor(n);
    const turn = v.turn ?? 0, up = n - beat > .55; if (Math.abs(turn) > .14) this.side = Math.sign(turn); else if (up && v.row && beat !== this.beat && beat % 4 === 3) { this.side = -(this.side ?? 1); this.beat = beat; } soft('oar', this.side ?? 1, 7); soft('go3', v.row ? 1 : 0, 5);
    const k = S.go3, s = S.oar, flip = 1 - Math.abs(s), w = n * 6.28319, c = Math.cos(w), d = Math.sin(w), mix = (a, b) => a + (b - a) * k, e = Math.sign(s) || 1;
    J.torso.rotation.x += (-.1 - .17 * c) * k * Z; J.torso.rotation.y += s * (.12 + .3 * c) * k * Z; J.torso.rotation.z += -s * .1 * k * Z;
    const own = v.own ? 1 : 0; vT.set(mix(-.34 * s, (.27 - .05 * own) * s), HIPY + mix(.17, .63 - .23 * own - .07 * d) + flip * .1, mix(-.38, -.33 - .1 * own - .1 * Math.cos(w + .5))); /* own: seen through your own eyes the upper hand stays below the view */ vP.set(mix(.85 * s, .98 * s), HIPY + mix(.2, -.2 - .34 * d) + flip * .55, mix(-.42, -.3 - .5 * c) - flip * .3); const way = vP.sub(vT).normalize(), low = this.low ??= new THREE.Vector3(), keep = this.keep ??= new THREE.Vector3(), q = (s + 1) / 2; keep.copy(way); low.copy(vT).addScaledVector(way, mix(.58, PADDLE[1])); const top = this.topAt ??= new THREE.Vector3(); top.copy(vT);
    const t = this.tool; if (t) { if (t.parent !== this.hips) { this.hips.add(t); t.scale.setScalar(1); } t.position.copy(top).addScaledVector(keep, PADDLE[0]); const z = vA.set(0, 0, 1).addScaledVector(keep, -keep.z).normalize(), x = vB.crossVectors(keep, z); t.quaternion.setFromRotationMatrix(mB.makeBasis(x, keep, z)); (this.blade ??= new THREE.Vector3()).copy(top).addScaledVector(keep, PADDLE[2]); }
    const a = (this.hA ??= new THREE.Vector3()).lerpVectors(top, low, q), b = (this.hB ??= new THREE.Vector3()).lerpVectors(low, top, q); this.reach(1, a, keep, Z); this.reach(-1, b, keep, Z); J.head.rotation.x += .06 * k;
  }
  // v: {speed, dir, vy, pitch, dead, swim, reload, eat, air, climb, phase, sit, look, floor, row, turn, stroke}. dir: where the body goes, seen from where it looks, + is left
  // sit: 0 to 4, see SITS. look: the head turned against the body, in a boat. floor: the ground around somebody who sits, see settle(). row, turn, stroke: the paddle
  update(dt, v) {
    const it = ITEMS[this.heldId], J = this.j, S = this.s, t = performance.now() / 1000, gun = it?.kind === 'gun', bow = it?.kind === 'bow', still = v.dead || v.swim, vy = v.vy ?? 0, speed = v.speed ?? 0;
    const soft = (k, to, r) => S[k] += (to - S[k]) * (1 - Math.exp(-dt * r)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), was = S.v;
    soft('v', speed, 11); soft('acc', clamp((S.v - was) / Math.max(dt, .004), -14, 14), 7); soft('go', clamp(speed / 1.3), 12); soft('run', clamp((speed - 2.2) / 2), 9); soft('fast', clamp((speed - 4.7) / 2), 7); soft('climb', v.climb && !still ? 1 : 0, 14);
    // which way the legs go: sideways they turn under the body, backwards they walk in reverse
    const to = speed > .5 ? wrap(v.dir ?? 0) : 0; if (speed > .5) this.back = Math.abs(to) > (this.back ? 1.45 : 1.85); else this.back = false;
    soft('side', clamp(this.back ? wrap(to - Math.PI) : to, -1.5, 1.5) * .9, 10); const yaw = this.g.rotation.y; soft('turn', clamp(wrap(yaw - (this.yaw ?? yaw)) / Math.max(dt, .004) * S.v * .011, -.17, .17), 6); this.yaw = yaw;
    this.step += dt * S.v / (.8 + .5 * S.v) * (this.back ? -1 : 1); if (v.phase !== undefined) this.step = this.back ? -v.phase : v.phase;
    const c = this.step, go = S.go, run = S.run, fast = S.fast, swing = at => Math.cos((c - at) * 6.28319), br = Math.sin(t * 1.7 + this.g.id) * .012;

    // off the ground: pushed off, at the top, reaching for the ground. A step down or a bump is not a jump
    this.off = v.air && !still ? this.off + dt : 0; const fly = this.off > .09 || (this.off > 0 && vy > 2.5);
    if (fly) { if (!this.up) this.lead = J.legL.rotation.x > J.legR.rotation.x ? 1 : -1; this.drop = Math.max(this.up ? this.drop : 0, -vy); } else if (this.up && !still) S.push += Math.min(1.5, this.drop / 7) * 19 * (1 - run * .5); /* the landing goes into the knees, the leading foot first */ if (!fly && this.was && v.phase === undefined && go > .5) this.step = this.lead > 0 ? 0 : .5; this.was = fly;
    this.up = fly; soft('fly', fly ? 1 : 0, fly ? 17 : 24); for (let i = 0; i < 3; i++) { const h = Math.min(dt, .06) / 3; S.push += (-190 * S.bend - 20 * S.push) * h; S.bend += S.push * h; } const bend = clamp(S.bend, 0, 1.1), air = S.fly;
    const u = clamp(.5 - vy / 13), key = (a, b, d) => u < .5 ? mix(a, b, ease(u * 2)) : mix(b, d, ease(u * 2 - 1)), panic = clamp((-vy - 8.5) / 4) * air, leap = go * run;

    // legs
    const long = .8 + .5 * S.v, H = ride(c, long, run, fast), hipY = swing(.05) * (.09 + .06 * run) * go * (1 - air) * Math.cos(S.side), ahead = (this.back ? -.3 : Math.cos(S.side)) * (gun || bow ? .6 : 1), tip = -(.015 * run + .05 * fast) * ahead * (1 - air); let sunk = 0, deep = 0;
    for (const s of [1, -1]) {
      const q = s > 0 ? c : c + .5, L = s > 0 ? 'L' : 'R', way = go > .002 ? legTo(tread(ANK, q, long, run, fast, this.back ? .6 : 1), H) : [.04, .09, .05], k = [0, 1, 2].map(i => mix([.04, .09, .05][i], way[i], go)), first = s === this.lead; deep += under(way);
      const a = first ? [mix(key(.12, .66, .34), key(.75, 1.12, .6), leap), mix(key(.15, 1.08, .44), key(.95, 1.3, .34), leap), mix(key(-.6, -.45, .06), key(-.1, -.2, .1), leap)] : [mix(key(0, .42, .22), key(-.5, -.34, .2), leap), mix(key(.08, .9, .42), key(.3, 1, .62), leap), mix(key(-.65, -.5, .04), key(-.75, -.55, -.05), leap)];
      a[0] += Math.sin(t * 8 + s) * .3 * panic; a[1] += (.3 + Math.sin(t * 8 + s + 1) * .3) * panic; const w = Math.sin(this.rung + (s > 0 ? 0 : Math.PI)), d = [.78 + w * .42, 1.3 + w * .42, .3];
      for (let i = 0; i < 3; i++) k[i] = mix(mix(k[i] + bend * [.8, 1.6, .8][i], a[i], air), d[i], S.climb);
      sunk += under(k); // the weight goes over from one leg to the other without a jerk
      const leg = J['leg' + L], y = S.side + hipY + s * .1 * (1 - go * .6); leg.rotation.set(k[0] - tip, y, -s * (mix(.035, -.035 - .03 * run, go * (1 - air)) + .05 * air + bend * .06)); /* at a run the feet land almost in one line */ leg.position.set(-s * HIP * Math.cos(S.side), HIPY, s * HIP * Math.sin(S.side)); J['shin' + L].rotation.x = -k[1]; J['foot' + L].rotation.x = k[2];
    }
    // standing, the body is as high as the lower leg lets it be; walking and running, it rides at its own height, and whatever the knees bend more brings it down
    soft('y', Math.log(sunk) * .014 + .894 - HIPY - go * (Math.log(deep) * .014 + .894 - HIPY), 34); this.hips.position.set(-swing(.15) * (.026 - .012 * run) * go * (1 - air), mix(S.y + go * (H - HIPY), 0, Math.max(air, S.climb)), 0);
    this.hips.rotation.set(tip, -hipY, S.turn * (1 - air) + swing(.15) * (.045 - .01 * run) * go * (1 - air)); // the hips swing with the legs and drop a little on the side that is in the air

    // trunk and head: bent forward from the hips, the shoulders turn against the legs, the eyes stay level
    const idle = 1 - go, lean = -(.03 + (.02 * go + .115 * run + .125 * fast) * ahead + clamp(S.acc * .014, -.13, .13) * ahead) - bend * .5 - air * mix(key(.0, .16, .12), key(.1, .22, .16), leap) + S.climb * .02;
    J.torso.rotation.set(lean + br + Math.sin(c * 12.56637) * .018 * run * go, swing(.9) * (.1 + .1 * run) * go * (1 - air) + hipY + S.side * .35, Math.sin(t * .55 + this.g.id) * .012 * idle - swing(.15) * (.05 - .015 * run) * go * (1 - air)); if (v.gaze) J.torso.rotation.y += v.gaze * .24; J.head.rotation.set(clamp(v.pitch * .7 + lean * .3, -1, 1), S.side * .1 + hipY + (v.gaze ?? 0) * .68, -S.turn * .6 - swing(.15) * .035 * go);

    // arms: opposite to the legs, elbows bent when running
    const arm = at => { const w = swing(at), e = swing(at + .06); return [w * mix(.4, .66 + .26 * fast, run) * go + (w > 0 ? -.2 : .04) * w * w * run * go - .04 - .15 * run * go, mix(.26, mix(.3 + (e * .5 + .5) ** 2 * .4, 1.36 + e * .3 + (e > 0 ? .2 : .1) * e * e, run), go)]; }, l = arm(.4), r = arm(.9), out = .125 + .075 * run * go + br, cross = at => run * go * (1 - air) * (.16 + .2 * (swing(at) * .5 + .5) ** 2); // the elbow stays bent, opens a little behind and closes in front of the chest, where the hand comes inwards
    const flap = Math.sin(t * 10) * panic, wing = s => { const q = s === this.lead ? -1 : 1; return [mix(key(.5, 1.25, .5), key(.35, .6, .3) + q * key(.55, .6, .3), leap) + flap * s * .9, key(1.05, .85, .6), key(.22, .5, .72) + panic * .5]; }, al = wing(1), aw = wing(-1);
    const hands = (a, w, k) => [mix(a[0] - bend * .25, w[0], k), mix(a[1] + bend * .3, w[1], k), mix(out + bend * .3, w[2], k)], AL = hands(l, al, air), AR = hands(r, aw, it ? 0 : air), cl = Math.sin(this.rung); if (v.climb) this.rung += dt * Math.abs(vy) * 3.1;
    J.armL.rotation.set(mix(AL[0], 2.4 - cl * .45, S.climb), -cross(.4), -mix(AL[2], .06, S.climb)); J.foreL.rotation.set(mix(AL[1], .75 + cl * .4, S.climb), 0, 0);
    let ar = mix(AR[0], 2.4 + cl * .45, S.climb), fr = mix(AR[1], .75 - cl * .4, S.climb), rz = mix(AR[2], .06, S.climb), ry = cross(.9);
    if (it) { ar = r[0] * .55 + .12 + air * key(.1, .35, .1); fr = .75 + run * go * .35 + swing(.85) * .12 * go; rz = out + air * .25; ry *= .5; }
    if (it?.id === 'torch') { ar = .62 + swing(.85) * .1 * go + v.pitch * .25; fr = 1.28 + swing(.8) * .06 * go; rz = .2; ry = -.1; } // held up and a little aside
    if (gun && it.long) { ar = .55 + v.pitch; fr = Math.PI / 2 - .55; rz = .02; ry = 0; J.armL.rotation.set(1.25 + v.pitch, 0, .62); J.foreL.rotation.set(.35, 0, 0); if (v.reload) { ar -= .35; J.armL.rotation.x = .9 + Math.sin(t * 5) * .2; } }
    else if (gun) { ar = 1.25 + v.pitch - (v.reload ? .6 : 0); fr = Math.PI / 2 - 1.25; rz = -.05; ry = 0; }
    else if (bow) { ar = 1.45 + v.pitch; fr = Math.PI / 2 - 1.45; rz = -.1; ry = 0; J.armL.rotation.set(1.05 + v.pitch, 0, .55); J.foreL.rotation.set(.9, 0, 0); }
    if (it?.thrust) { ar = .35 + swing(.85) * .14 * go; fr = 1.15; }
    if (v.eat) { ar = .95; fr = 1.95 + Math.sin(t * 16) * .1; rz = -.3; ry = 0; }
    if (this.sw < 1) {
      this.sw = Math.min(1, this.sw + dt / .62); const q = this.sw; ry = 0;
      if (it?.thrust) { const k = q < .3 ? -(q / .3) * .5 : q < .45 ? -.5 + (q - .3) / .15 * 1.5 : 1 - ease((q - .45) / .55); ar += k * .75; fr -= k * .85; J.torso.rotation.y += k * .3; }
      else { // raised over the shoulder, down with the whole body, back
        const u = q < .3 ? ease(q / .3) : q < .42 ? 1 - ((q - .3) / .12) ** 2 : 0, h = q < .3 ? 0 : q < .42 ? ((q - .3) / .12) ** 2 : q < .55 ? 1 - (q - .42) * .8 : .9 * (1 - ease((q - .55) / .45)), m = 1 - Math.max(u, h);
        ar = ar * m + 2.2 * u + 1.05 * h; fr = fr * m + 1.35 * u + .25 * h; rz = rz * m + .15 * u - .35 * h; J.torso.rotation.y += -.35 * u + .4 * h; J.torso.rotation.x += .08 * u - .2 * h; J.head.rotation.x -= .1 * h;
      }
    }
    J.armR.rotation.set(ar, ry, rz); J.foreR.rotation.set(fr, 0, 0);
    if (it?.kind === 'live') { J.armR.rotation.set(.5, .62, .12); J.foreR.rotation.set(1.22, 0, 0); J.armL.rotation.set(.36, -.72, -.14); J.foreL.rotation.set(1.3, 0, 0); this.load.position.y = -.06 + br * .6; this.load.rotation.x = Math.sin(t * .8) * .04; }
    // sitting down, sitting, getting up
    const seat = v.dead || v.swim ? 0 : v.sit ?? 0; if (seat) this.pose = seat; soft('sit', seat ? 1 : 0, seat ? 6.5 : 10); if (!seat && S.sit < .004) S.sit = 0; const Z = this.seated = ease(clamp(S.sit * 1.02));
    for (const L of ['L', 'R']) { const f = J['fist' + L]; f.rotation.set(0, 0, 0); f.position.set(0, -GRIP, 0); }
    if (this.dark) this.dark.visible = false;
    if (Z) {
      const P = SITS[this.pose], low = P.feet ? v.floor ?? LEVEL : LEVEL, rise = clamp((low(0, -.7) - low(0, .35)) / 1.05, -.6, .6), tip = clamp((low(.3, -.1) - low(-.3, -.1)) / .6, -.6, .6), up = Math.atan(rise), roll = Math.atan(tip), a = P.tilt + up * (up > 0 ? .85 : .6), set = (n, x, y, z) => { const r = J[n].rotation; r.set(mix(r.x, x, Z), mix(r.y, y, Z), mix(r.z, z, Z)); }, h = this.hips, aims = it && !it.row && it.kind !== 'food', most = aims ? 2.1 : 1.5, look = clamp(v.look ?? 0, -most, most), free = this.pose > 2 ? !it : true;
      h.rotation.set(mix(h.rotation.x, a, Z), mix(h.rotation.y, 0, Z), mix(h.rotation.z, roll * .75, Z)); vA.set(0, HIPY, 0).applyEuler(h.rotation); h.position.set(mix(h.position.x, -vA.x, Z), mix(h.position.y, low(0, .03) + P.hip * Math.hypot(1, rise, tip) - vA.y, Z), mix(0, -vA.z, Z)); set('torso', P.trunk + br * 1.6, look * (aims ? .72 : .22), -roll * .6); set('head', clamp(v.pitch * .7 + P.head - a * .5, -1, 1), look * (aims ? .28 : .62), -roll * .12);
      if (P.feet) { const m = this.dark ??= (o => { o.matrixAutoUpdate = false; o.renderOrder = 1; this.g.add(o); return o; })(new THREE.Mesh(darkGeo(this.pose), darkMat())); m.geometry = darkGeo(this.pose); m.visible = true; m.material.opacity = .62 * Z * Z; m.matrix.set(1, 0, 0, 0, tip, 1, -rise, low(0, 0) + .014, 0, 0, 1, 0, 0, 0, 0, 1); }
      for (const [s, L] of [[1, 'L'], [-1, 'R']]) {
        if (P.feet) { this.settle(L, P, low, Z, v.eat && L === 'R'); continue; } const l = P['leg' + L], q = P['arm' + L]; set('leg' + L, l[0] - a, s * l[3], 0); set('shin' + L, -l[1], 0, 0); set('foot' + L, l[2], 0, 0);
        if (free && !(v.eat && L === 'R')) { set('arm' + L, q[0] - a + br, 0, -s * q[2]); set('fore' + L, q[1], 0, 0); const f = J['fist' + L]; f.rotation.set(P.hand[0] * Z, -s * P.hand[1] * Z, 0); vA.set(0, -WRIST, 0).applyQuaternion(f.quaternion); f.position.copy(vA); f.position.y -= GRIP - WRIST; }
      }
      if (this.pose === 3 && it?.row && Z > .35) this.row(dt, v, ease(clamp((Z - .35) / .65)));
    }
    if (this.tool && this.tool.parent === this.hips && !(this.pose === 3 && Z > .35)) { pose3(this.tool, it); this.hand.add(this.tool); }
    const prone = clamp(speed / 5); this.stroke += dt * (3 + speed * 1.14);
    if (v.swim) { const q = this.stroke; J.armL.rotation.set(1.7 + Math.sin(q) * 1.25, 0, -.2); J.armR.rotation.set(1.7 - Math.sin(q) * 1.25, 0, .2); J.foreL.rotation.x = J.foreR.rotation.x = .35; J.legL.rotation.set(Math.sin(q * 2) * .35, 0, -.04); J.legR.rotation.set(-Math.sin(q * 2) * .35, 0, .04); J.shinL.rotation.x = J.shinR.rotation.x = -.2; J.footL.rotation.x = J.footR.rotation.x = -.75; J.torso.rotation.set(.04, Math.sin(q) * .16, 0); J.head.rotation.set(v.pitch * .7 + prone * .7, 0, 0); this.hips.position.set(0, 0, 0); this.hips.rotation.set(0, 0, 0); }
    // death: the knees give way, then the body tips over backwards and the limbs go loose
    if (this.fall === 0 && v.dead && !this.seen) this.fall = 1; this.seen = true; this.fall = clamp(this.fall + (v.dead ? dt / 1.05 : -dt * 4)); const f = this.fall, k = ease(clamp(f / .42)), d = clamp((f - .3) / .52), b = d * d, bump = f > .82 && f < 1 ? Math.sin((f - .82) / .18 * Math.PI) * .05 : 0;
    this.g.rotation.x = v.swim && !v.dead ? -1.15 * prone : b * 1.54 - bump; this.lift = b * .13 + bump * .3;
    if (f > 0) { const mix = (j, x, y, z) => { const r = J[j].rotation; r.set(r.x + (x - r.x) * k, r.y + (y - r.y) * k, r.z + (z - r.z) * k); }, l = 1 - b; mix('legL', .75 * l + .22 * b, 0, -.16 * b); mix('legR', .6 * l - .02 * b, 0, .24 * b); mix('shinL', -1.35 * l - .55 * b, 0, 0); mix('shinR', -1.25 * l - .06 * b, 0, 0); mix('footL', .5 * l - .4 * b, 0, 0); mix('footR', .5 * l - .4 * b, 0, 0); mix('armL', -.5 * l - .12 * b, 0, -.35 * l - 1.15 * b); mix('armR', -.6 * l - .1 * b, 0, .35 * l + .75 * b); mix('foreL', .3 + .5 * b, 0, 0); mix('foreR', .35 + .15 * b, 0, 0); mix('head', -.35 * l + .1 * b, .5 * b, .1 * b); mix('torso', -.22 * l, 0, 0); this.hips.position.multiplyScalar(1 - k); this.hips.position.y -= .3 * k * l; this.hips.rotation.x *= 1 - k; this.hips.rotation.z *= 1 - k; }
    for (const [n, x, y] of JOINTS) if (n === 'head' || n === 'armL' || n === 'armR') { const q = J[n].position.set(x, y - WAIST, 0).applyEuler(J.torso.rotation); q.y += WAIST; } // neck and shoulders go where the trunk goes
    halves(this);
  }
  swing(now) { if (this.sw > .35) this.sw = now ? .2 : 0; } // a blow that has already landed skips most of the lift
}
function pose3(m, it) { // how another person holds an item; the grip points along -z
  if (it.kind === 'gun') { m.rotation.set(-Math.PI / 2, 0, 0); m.position.set(0, .01, .0); }
  else if (it.kind === 'bow') m.rotation.set(-Math.PI / 2, 0, 0);
  else if (it.thrust) m.rotation.set(-Math.PI / 2, 0, 0);
  else if (it.id === 'torch') m.rotation.set(-Math.PI / 2 + .25, 0, 0);
  else if (it.kind === 'place') { m.scale.setScalar(.3); m.position.set(-.05, -.08, 0); } else if (it.kind === 'armor') { m.scale.setScalar(.55); m.position.set(-.04, -.12, 0); }
  else if (it.id === 'rock') return; // it is made to lie in the hand just so
  else if (it.kind === 'tool') m.rotation.set(-Math.PI / 2 - .1, Math.PI / 2, 0);
  else m.position.set(-.02, -.05, -.02);
}

// The arm seen in first person, as [geometry, material, part]. The origin is the middle of the grip. 'fist' turns with the hand, 'fore' and 'arm' with the arm, 'skin' bends between them
export function armParts(sk, eq, open = 0) { // open: 1 a loose hand instead of a fist, 2 a hand around a stone
  const glove = ITEMS[eq.find(id => ITEMS[id]?.slot === 'hands')]?.set, chest = ITEMS[eq.find(id => ITEMS[id]?.slot === 'chest')]?.set, l = [[F.viewArm(sk, 0, glove ? SETC[glove][0] : 0), MAT, 'skin'], [glove ? F.hand(SETC[glove][0], open, 1, 0, glove === 'brig' ? .0048 : .004) : F.hand(sk, open, 1, 0), glove && isMetal(glove) ? METAL : MAT, 'fist']]; if (chest === 'chain') l.push([F.viewArm(0x8f999f, 1), METAL, 'skin']);
  for (const id of eq) { const it = ITEMS[id]; if (it && (it.slot === 'chest' || it.slot === 'hands')) for (const part of ['fore', 'arm']) { const g = WEAR[it.slot][part] && wearGeo(id, part, 1); if (g) l.push([g, isMetal(it.set) ? METAL : MAT, part]); } }
  return l;
}
export { isMetal, GRIP, ELBOW, rad, weld };
