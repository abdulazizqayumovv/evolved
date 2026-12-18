// Horse, bear and boar, each one piece of flesh: bones and muscles are simple shapes that melt into each other, a fine net is
// laid over them, and every point of it knows which bones it follows. Animals look towards -z; only the half at x > 0 is described.
import * as THREE from 'three';
import { FUR, SKIN, SLEEK, MAT, n3, once } from './build.js';
import { ell, rod, loft, lump, after, lines, finish, twin, bind, carve, clamp, step } from './flesh.js';
import { net } from './mesh.js';
import { shells } from './fur.js';

// ---------------------------------------------------------------- helpers
const bound = (s, c, r) => Object.assign(s, { c, r });
// slices from the head to the tail: [z, half width, up, down, height of the middle]
export const along = (R, k, pw = 2) => { const l = loft(R.map(([z, w, u, d, y]) => [-z, w, u, d, -y]), k, pw), f = l.f, a = R[0][0], b = R.at(-1)[0]; l.f = (x, y, z) => f(x, -z, -y); return bound(l, [0, R[R.length >> 1][4], (a + b) / 2], (b - a) / 2 + .5); };
// a leg, from the top down: [height, half width, front, back, middle in depth]
const limb = (x0, R, k = .04) => bound(loft(R, k, 2, x0), [x0, (R[0][0] + R.at(-1)[0]) / 2, R[R.length >> 1][4]], (R[0][0] - R.at(-1)[0]) / 2 + .25);
// shapes in a space of their own, that is turned around the x axis
const tilt = (l, [py, pz], a) => { const c = Math.cos(a), s = Math.sin(a); return l.map(q => ({ ...q, c: [q.c[0], py + q.c[1] * c - q.c[2] * s, pz + q.c[1] * s + q.c[2] * c], f: (x, y, z) => { y -= py; z -= pz; return q.f(x, y * c + z * s, z * c - y * s); } })); };
const local = ([py, pz], a) => { const c = Math.cos(a), s = Math.sin(a); return (y, z) => [(y - py) * c + (z - pz) * s, (z - pz) * c - (y - py) * s]; };
export const mixc = (a, b, t) => { t = clamp(t); a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; return a; }, rgb = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
const alone = (l, x, y, z) => { const F = lump(l), q = F.pick(x, y, z, .4); return Math.min(.5, F.at(q, x, y, z)); };
// bones: 0 trunk, 1 neck, 2 head, then upper and lower fore leg, upper and lower hind leg; the right side has numbers higher by 9, see twin()
const FU = 12, FL = 13, HU = 14, HL = 15;

// ---------------------------------------------------------------- the horse
export const HORSE = { neck: [1.28, -.5], lean: -.607, poll: [2, -1], nod: -.42, hips: [[.16, 1.02, -.42], [.17, 1.02, .62]], knee: [.56, .56], kneeZ: [-.42, .72] };
const inNeck = local(HORSE.neck, HORSE.lean), inHead = local(HORSE.poll, HORSE.nod);
const horseLegs = [
  limb(.16, [[1.14, .06, .09, .1, -.42], [1.02, .076, .09, .1, -.42], [.92, .07, .078, .09, -.42], [.82, .059, .064, .072, -.42], [.72, .047, .05, .054, -.42], [.645, .0445, .046, .046, -.421], [.595, .05, .055, .044, -.423], [.55, .0505, .054, .05, -.42], [.49, .04, .041, .047, -.42], [.42, .031, .03, .041, -.417], [.3, .0295, .029, .041, -.416], [.22, .032, .032, .043, -.418], [.17, .042, .041, .048, -.42], [.13, .039, .036, .045, -.432], [.095, .0355, .034, .036, -.448], [.074, .046, .05, .045, -.458], [.04, .0525, .062, .053, -.464], [-.02, .061, .077, .061, -.473]]),
  limb(.17, [[1.22, .08, .16, .18, .66], [1.08, .092, .17, .19, .63], [.98, .085, .15, .16, .62], [.88, .07, .115, .12, .638], [.78, .054, .078, .085, .665], [.68, .0425, .056, .058, .695], [.6, .0415, .05, .06, .715], [.55, .0425, .05, .056, .72], [.48, .036, .038, .046, .718], [.4, .032, .031, .042, .72], [.28, .0305, .03, .042, .72], [.2, .034, .033, .044, .718], [.155, .0425, .041, .048, .714], [.12, .04, .036, .042, .702], [.088, .036, .035, .036, .686], [.068, .0455, .05, .045, .677], [.035, .052, .062, .055, .67], [-.02, .06, .077, .062, .662]]),
];
const horseTrunk = [
  along([[-.885, .02, .03, .04, 1.1], [-.85, .085, .11, .12, 1.115], [-.77, .155, .2, .215, 1.14], [-.62, .21, .31, .32, 1.165], [-.42, .232, .365, .355, 1.155], [-.2, .26, .345, .365, 1.15], [0, .295, .322, .355, 1.148], [.25, .298, .32, .325, 1.16], [.45, .272, .332, .285, 1.18], [.65, .25, .32, .26, 1.195], [.84, .19, .262, .24, 1.19], [.96, .09, .15, .17, 1.2]], .03, 2.12),
  rod([0, 1.478, -.52], .032, [0, 1.458, -.1], .034, .06), // withers
  rod([.1, 1.42, -.3], .045, [.17, 1.12, -.6], .07, .05), ell([.17, 1.13, -.38], [.07, .18, .115], .04), ell([.178, .955, -.345], [.034, .05, .042], .03), ell([.085, 1.06, -.71], [.078, .135, .095], .03), // shoulder blade, triceps, elbow, breast
  ell([.2, 1.405, .42], [.033, .033, .055], .05), ell([.125, 1.33, .62], [.12, .172, .24], .045), ell([.1, 1.28, .875], [.06, .08, .055], .05), ell([.165, 1.1, .79], [.082, .26, .12], .04), ell([.172, 1.1, .5], [.085, .24, .13], .07), ell([.176, .93, .47], [.06, .1, .07], .07), // hip bone, rump, buttock, back and front of the thigh, knee cap
  rod([0, 1.4, .88], .05, [0, 1.33, .95], .035, .04), // root of the tail
  ell([.315, 1.2, .34], [.035, .13, .06], .06, 0, true), rod([0, 1.545, .45], .01, [0, 1.475, .88], .012, .035, true), rod([0, 1.2, -.893], .012, [0, .97, -.83], .012, .04, true), // hollow of the flank, groove of the back, groove of the breast
  rod([.284, 1.27, .66], .006, [.268, .93, .655], .006, .035, true), rod([.272, 1.32, -.3], .006, [.272, 1.04, -.5], .006, .035, true), rod([.275, 1.3, -.205], .005, [.275, .95, -.27], .005, .05, true), // lines between the muscles
  ...[0, 1, 2, 3, 4].map(i => rod([.312 + i * .004, 1.28, -.08 + i * .075], .003, [.31 + i * .004, 1.0 + i * .012, -.1 + i * .09], .003, .03, true)), // a hint of the ribs
];
const horseNeck = tilt([
  loft([[1.02, .045, .07, .08, .025], [.93, .07, .12, .108, .01], [.8, .08, .142, .125, 0], [.6, .087, .165, .152, 0], [.4, .102, .188, .182, 0], [.2, .126, .212, .205, 0], [0, .155, .25, .222, 0], [-.15, .165, .26, .2, .02], [-.3, .11, .17, .11, .05]], .05),
  rod([0, .08, .2], .028, [0, .86, .1], .022, .05), rod([.052, .82, -.01], .03, [.145, .05, -.05], .045, .045), rod([0, .84, -.1], .028, [0, .2, -.2], .032, .04), rod([.083, .78, -.07], .008, [.15, .08, -.15], .012, .035, true), // crest, muscle, windpipe, groove between them
].map(q => q.r > 9 ? bound(q, [0, .36, 0], .95) : q), HORSE.neck, HORSE.lean);
const horseHead = tilt([
  ell([0, .0, -.035], [.074, .088, .105], .03), rod([.012, .012, -.08], .062, [.006, -.055, -.28], .05, .04), rod([.017, -.07, -.24], .034, [.014, -.183, -.55], .028, .035), // brain case, forehead, nose bone
  ell([0, -.13, -.29], [.042, .1, .2], .04), ell([0, -.195, -.47], [.036, .066, .14], .04), ell([.04, -.112, -.1], [.034, .108, .115], .02), rod([.034, -.185, -.16], .026, [.02, -.262, -.5], .021, .03), // middle of the face, the round cheek, the lower jaw
  rod([.082, -.03, -.17], .012, [.054, -.118, -.37], .008, .018), ell([.07, .004, -.155], [.024, .022, .036], .014), // edge of the cheekbone, rim of the eye
  ell([0, -.222, -.575], [.051, .052, .072], .035), ell([0, -.258, -.625], [.042, .032, .037], .02), ell([0, -.291, -.578], [.032, .022, .044], .016), // muzzle, upper lip, chin
  ell([.038, -.215, -.618], [.021, .031, .027], .012), ell([.0495, -.219, -.63], [.0125, .0215, .0155], .006, .15, true), // nostril
  ell([0, -.262, -.2], [.0165, .05, .15], .02, 0, true), ell([.066, -.135, -.42], [.016, .028, .1], .025, 0, true), ell([.063, .037, -.115], [.016, .014, .02], .012, 0, true), // between the jaws, beside the nose, above the eye
  rod([.047, -.271, -.535], .0028, [.03, -.279, -.61], .0028, .007, true), rod([.03, -.279, -.61], .0028, [0, -.283, -.67], .0028, .007, true), // the mouth
  ell([.0865, -.026, -.17], [.0185, .0175, .0225], .008, 0, true), rod([.086, -.004, -.146], .006, [.084, -.008, -.195], .005, .008), // hollow of the eye, upper lid
  rod([.044, .07, -.005], .03, [.052, .13, -.008], .03, .025), rod([.052, .13, -.008], .03, [.05, .225, -.018], .0045, .012), rod([.053, .105, -.05], .017, [.051, .205, -.035], .004, .01, true), // ear
], HORSE.poll, HORSE.nod);
const horseExtra = [
  rod([.17, .835, .757], .02, [.17, .63, .786], .013, .02), rod([.17, .632, .787], .018, [.17, .53, .768], .02, .025), ell([.212, .7, .752], [.016, .075, .014], .015, 0, true), ell([.128, .7, .752], [.016, .075, .014], .015, 0, true), // Achilles tendon, hock
  ...[[.16, -.402], [.17, .737]].flatMap(([x, z]) => [-1, 1].map(s => rod([x + s * .036, .44, z], .006, [x + s * .036, .23, z], .006, .014, true))), // between the bone and the tendon
];
const horseAll = [...horseTrunk, ...horseNeck, ...horseLegs, ...horseExtra, ...horseHead], onHead = (y, z) => { const [a, b] = inHead(y, z); return b * .8 - (a + .22) * .6; };
const HF = after(lump(horseAll, true), (d, x, y) => carve(d, y, .006));
const horseWeigh = (x, y, z) => {
  const W = [], hind = z > .15, [u] = inNeck(y, z), [hy, hz] = inHead(y, z); let L = 0; if (y < 1.24) L = step(1.22, .86, y) * (y < .77 ? 1 : step(-.07, .05, alone(horseTrunk.slice(0, 1), x, y, z) - alone([horseLegs[+hind]], x, y, z)));
  if (L) { const t = step(.625, .5, y); W.push([hind ? HU : FU, L * (1 - t)], [hind ? HL : FL, L * t]); } const N = u > .02 && z < -.2 ? step(.04, .5, u) : 0, H = N > .5 && y > 1.4 ? step(-.05, .05, alone(horseNeck, x, y, z) - alone(horseHead, x, y, z)) * step(.1, -.02, hz) : 0; W.push([0, (1 - L) * (1 - N)], [1, (1 - L) * N * (1 - H)], [2, (1 - L) * N * H]); return W;
};

// ---------------------------------------------------------------- the bear
const bearHead = [
  ell([0, 1.4, -1.1], [.185, .165, .19], .08), ell([.12, 1.335, -1.08], [.085, .12, .13], .05), ell([.06, 1.462, -1.235], [.07, .032, .055], .03), // brain case, cheek, brow
  rod([0, 1.335, -1.24], .09, [0, 1.287, -1.5], .057, .045), rod([.02, 1.372, -1.27], .04, [.012, 1.318, -1.5], .032, .03), rod([0, 1.24, -1.2], .068, [0, 1.212, -1.455], .036, .025), ell([.03, 1.262, -1.47], [.036, .034, .07], .015), // muzzle, bridge of the nose, jaw, upper lip
  rod([.085, 1.243, -1.28], .004, [.052, 1.234, -1.46], .0035, .008, true), rod([.052, 1.234, -1.46], .0035, [0, 1.242, -1.6], .0035, .008, true), // the mouth
  ell([.098, 1.415, -1.295], [.022, .02, .034], .015, 0, true), rod([.07, 1.434, -1.318], .009, [.118, 1.428, -1.285], .009, .012), // eye
  ell([.165, 1.555, -1.0], [.06, .066, .03], .02), ell([.172, 1.552, -1.034], [.038, .042, .02], .01, 0, true), // ear
];
const bearTrunk = [
  along([[-.98, .2, .2, .24, 1.22], [-.86, .28, .28, .32, 1.2], [-.65, .35, .4, .42, 1.15], [-.4, .39, .47, .47, 1.12], [-.1, .405, .43, .48, 1.1], [.25, .42, .42, .48, 1.09], [.6, .42, .45, .42, 1.1], [.85, .37, .41, .38, 1.08], [1.05, .25, .29, .3, 1.06], [1.17, .1, .15, .17, 1.05]], .06, 2.1),
  ell([0, 1.5, -.43], [.19, .19, .3], .12), ell([.27, 1.2, -.48], [.15, .33, .2], .08), ell([.31, .95, -.4], [.12, .26, .17], .06), ell([.24, 1.18, .7], [.19, .3, .28], .08), ell([.31, .92, .62], [.14, .3, .23], .07), rod([0, 1.28, -.82], .26, [0, 1.36, -1.02], .205, .12), ell([0, 1.2, 1.17], [.06, .075, .07], .03),
  ell([.42, 1.2, -.14], [.03, .28, .06], .08, 0, true), ell([.44, 1.1, .36], [.03, .22, .07], .08, 0, true),
];
const bearLegs = [
  limb(.3, [[1.1, .12, .2, .2, -.47], [.95, .142, .19, .19, -.47], [.8, .132, .165, .175, -.47], [.65, .112, .138, .145, -.48], [.5, .098, .112, .12, -.49], [.35, .09, .098, .108, -.5], [.2, .088, .094, .108, -.5], [.1, .096, .11, .108, -.51], [-.02, .098, .12, .1, -.52]], .06),
  limb(.3, [[1.05, .12, .21, .21, .66], [.9, .142, .2, .2, .64], [.75, .13, .165, .172, .62], [.6, .112, .13, .145, .63], [.45, .096, .106, .12, .66], [.3, .087, .092, .108, .69], [.18, .084, .095, .108, .69], [.08, .088, .11, .115, .68], [-.02, .09, .12, .115, .67]], .06),
];
const bearPaws = [ell([.3, .058, -.6], [.112, .07, .15], .04), rod([.3, .062, .7], .078, [.3, .05, .44], .082, .04), ...[-2, -1, 0, 1, 2].flatMap(i => [ell([.3 + i * .043, .047, -.725 + Math.abs(i) * .014], [.0245, .04, .05], .01), ell([.3 + i * .037, .043, .352 + Math.abs(i) * .012], [.0215, .036, .045], .01)])];
const BF = after(lump([...bearTrunk, ...bearLegs, ...bearPaws, ...bearHead], true), (d, x, y) => carve(d, y, .01));
const quad = (trunk, legs, top, low, z0, split) => (x, y, z) => { // weights of an animal without a long neck
  const W = [], hind = z > split; let L = 0; if (y < top) L = step(top, low, y) * (y < low - .06 ? 1 : step(-.07, .05, alone([trunk[0]], x, y, z) - alone([legs[+hind]], x, y, z))); const k = KNEES[z0.kind][+hind]; if (L) { const t = step(k + z0.soft, k - z0.soft, y); W.push([hind ? HU : FU, L * (1 - t)], [hind ? HL : FL, L * t]); }
  const H = step(z0.back, z0.front, z) * (y > z0.over ? 1 : 0); W.push([0, (1 - L) * (1 - H)], [2, (1 - L) * H]); return W;
};
const KNEES = { bear: [.56, .5], boar: [.31, .31] };

// ---------------------------------------------------------------- the boar
const boarHead = [
  rod([0, .73, -.7], .165, [0, .65, -.9], .1, .07), rod([.012, .7, -.86], .07, [.01, .592, -1.08], .046, .04), rod([0, .585, -.92], .07, [0, .545, -1.12], .05, .04), ell([.085, .63, -.8], [.055, .1, .1], .035), rod([.02, .55, -.82], .055, [.008, .492, -1.06], .026, .025), // skull, long bridge of the nose, snout, cheek, jaw
  ell([0, .545, -1.143], [.06, .056, .018], .008), ell([.0225, .546, -1.16], [.0105, .015, .014], .005, 0, true), ell([.052, .535, -1.0], [.026, .022, .05], .012), // disc of the nose, nostril, lip over the tusk
  rod([.074, .517, -.95], .0035, [.036, .51, -1.09], .003, .007, true), rod([.036, .51, -1.09], .003, [0, .512, -1.14], .003, .007, true),
  ell([.104, .722, -.862], [.016, .014, .022], .012, 0, true), rod([.084, .752, -.86], .015, [.104, .738, -.83], .012, .015),
  rod([.115, .84, -.69], .036, [.15, .92, -.7], .03, .025), rod([.15, .92, -.7], .03, [.172, 1.01, -.735], .004, .012), rod([.142, .875, -.735], .018, [.17, .985, -.748], .004, .01, true), // ear
];
const boarTrunk = [
  along([[-.74, .14, .2, .2, .71], [-.55, .19, .27, .28, .695], [-.35, .222, .32, .33, .675], [-.1, .236, .305, .32, .665], [.15, .228, .285, .28, .67], [.4, .205, .255, .23, .685], [.58, .165, .215, .22, .69], [.7, .08, .12, .15, .7]], .04, 2.1),
  rod([0, .93, -.55], .045, [0, .91, .0], .04, .08), ell([.145, .74, -.38], [.085, .22, .14], .045), ell([.15, .56, -.36], [.055, .11, .085], .035), ell([.13, .7, .49], [.09, .2, .17], .045), ell([.15, .58, .44], [.065, .15, .13], .035),
  ell([.24, .72, -.17], [.02, .18, .045], .05, 0, true), ell([.245, .68, .24], [.02, .14, .06], .05, 0, true),
];
const boarLegs = [
  limb(.16, [[.7, .06, .1, .11, -.4], [.56, .066, .088, .098, -.4], [.45, .053, .064, .072, -.4], [.36, .04, .044, .048, -.4], [.31, .0375, .042, .04, -.4], [.24, .032, .032, .036, -.396], [.13, .029, .029, .033, -.395], [.09, .035, .037, .036, -.399], [.055, .036, .045, .034, -.408], [-.02, .037, .056, .036, -.42]]),
  limb(.16, [[.7, .07, .13, .14, .46], [.56, .071, .108, .115, .45], [.45, .056, .076, .082, .452], [.36, .041, .048, .054, .473], [.3, .0365, .04, .042, .492], [.24, .032, .031, .036, .498], [.13, .029, .029, .033, .495], [.09, .035, .037, .036, .487], [.055, .036, .045, .034, .478], [-.02, .037, .056, .036, .466]]),
];
const boarExtra = [rod([.16, .42, .535], .012, [.16, .315, .548], .009, .015), rod([.16, .318, .548], .012, [.16, .255, .532], .013, .016), ...[-.4, .48].flatMap(z => [rod([.16, .0, z - .075], .004, [.16, .055, z - .052], .003, .006, true), ell([.142, .088, z + .04], [.011, .016, .011], .008), ell([.178, .088, z + .04], [.011, .016, .011], .008)])];
const PF = after(lump([...boarTrunk, ...boarLegs, ...boarExtra, ...boarHead], true), (d, x, y) => carve(d, y, .005));

// ---------------------------------------------------------------- how they are covered: [lines in x, y, z, what is cut away]
export const half = (h, to) => lines(-h / 2, h, h / 2, h, to);
const SORT = {
  horse: { F: HF, weigh: horseWeigh, dark: .07, nets: f => [
    [half(.021 * f, .34), lines(.74, .021 * f, 2.0), lines(-1.14, .021 * f, 1.02), (d, x, y, z) => Math.max(d, .765 - y, -onHead(y, z))],
    [half(.0105 * f, .15), lines(1.4, .0105 * f, 2.25), lines(-1.56, .0105 * f, -.74), (d, x, y, z) => Math.max(d, onHead(y, z) - .012)],
    ...[[-.58, -.27], [.5, .85]].map(([a, b]) => [lines(.08, .0115 * f, .26), lines(-.02, .0125 * f, .8), lines(a, .0115 * f, b), (d, x, y) => Math.max(d, y - .785)])], kind: (x, y) => y < .073 ? SKIN : SLEEK },
  bear: { F: BF, dark: .12, weigh: quad(bearTrunk, bearLegs, 1.15, .78, { kind: 'bear', soft: .11, back: -.72, front: -1.02, over: .9 }, .1), nets: f => [
    [half(.03 * f, .5), lines(.46, .03 * f, 1.76), lines(-1.02, .03 * f, 1.26), (d, x, y, z) => Math.max(d, .5 - y, -.99 - z)], [half(.0155 * f, .3), lines(1.04, .0155 * f, 1.66), lines(-1.6, .0155 * f, -.93), (d, x, y, z) => Math.max(d, z + .97)],
    ...[[-.8, -.3], [.28, .86]].map(([a, b]) => [lines(.14, .017 * f, .46), lines(-.02, .017 * f, .54), lines(a, .017 * f, b), (d, x, y) => Math.max(d, y - .52)])], kind: (x, y, z, n) => y < .02 && n[1] < -.5 ? SKIN : FUR },
  boar: { F: PF, dark: .07, weigh: quad(boarTrunk, boarLegs, .68, .42, { kind: 'boar', soft: .05, back: -.58, front: -.78, over: .4 }, .05), nets: f => [
    [half(.018 * f, .27), lines(.36, .018 * f, 1.02), lines(-.78, .018 * f, .74), (d, x, y, z) => Math.max(d, .385 - y, -.75 - z)], [half(.009 * f, .2), lines(.44, .009 * f, 1.03), lines(-1.18, .009 * f, -.69), (d, x, y, z) => Math.max(d, z + .735)],
    ...[[-.5, -.28], [.38, .58]].map(([a, b]) => [lines(.1, .0095 * f, .25), lines(-.02, .0105 * f, .42), lines(a, .0095 * f, b), (d, x, y) => Math.max(d, y - .4)])], kind: (x, y) => y < .05 ? SKIN : FUR },
};
const merge = L => { const o = { P: [], N: [], I: [] }; for (const m of L) { const n = o.P.length / 3; for (const v of m.P) o.P.push(v); for (const v of m.N) o.N.push(v); for (const i of m.I) o.I.push(i + n); } return o; };
const base = (name, far) => once(`beast${name}${far}`, () => { const S = SORT[name]; return twin(bind(finish(merge(S.nets(far ? 2 : 1.2).map(([X, Y, Z, cut]) => net(after(S.F, cut), X, Y, Z))), S.F, FUR, (x, y, z, n) => [1, 1, 1, S.kind(x, y, z, n)], S.dark), (x, y, z) => { const W = S.weigh(x, y, z).filter(w => w[1] > .003).sort((a, b) => b[1] - a[1]).slice(0, 4), t = W.reduce((p, w) => p + w[1], 0) || 1; return W.length ? W.map(w => [w[0], w[1] / t]) : [[0, 1]]; })); });

// ---------------------------------------------------------------- colours
const shaky = (c, x, y, z, f = 7, a = .2) => { const k = 1 - a / 2 + a * (n3(x * f, y * f, z * f * .7) * .6 + n3(x * f * 3, y * f * 3, z * f * 2) * .4); c[0] *= k; c[1] *= k; c[2] *= k; return c; };
const horseTone = C => { const [c0, c1, c2, c3] = C.slice(0, 4).map(rgb), grey = C[0] === 0xaeaba3, dark = rgb(grey ? 0x57534e : 0x1f1714), white = rgb(0xe9e2d6), horn = rgb(C[3] > 0x808080 ? 0x77695a : 0x2b2521), pink = rgb(0xb08a7c); return (x, y, z, n) => {
  const ax = Math.abs(x), [hy, hz] = inHead(y, z), head = onHead(y, z) < .01 && y > 1.4; if (y < .073) { const k = .8 + .3 * n3(x * 14, y * 90, z * 14); return horn.map(v => v * k); } const c = [...c0]; if (!head && n[1] < 0 && y > .8 && y < 1.3) mixc(c, c1, -n[1] * .75); mixc(c, c1, step(.1, .04, Math.hypot(ax - .26, y - 1.02, z - .35)) * .5);
  if (grey && !head) { const d = n3(x * 17 + 4, y * 17, z * 17); mixc(c, rgb(0xd4d2cb), step(.52, .7, d) * .5 * step(.9, 1.1, y)); } // dapples
  mixc(c, c3, step(.74, .5, y)); if (head) { mixc(c, dark, step(-.47, -.6, hz) * .85); mixc(c, dark, step(.045, .02, Math.hypot(ax - .085, hy + .024, hz + .17)) * .8); if (ax > .03 && hy > .1) mixc(c, dark, step(.16, .22, hy) * .7); if (C[4]) mixc(c, white, step(.034, .022, ax + .012 * Math.sin(hz * 21)) * step(-.6, -.5, hz) * step(.0, -.06, hz) * step(-.1, .35, n[1])); } return shaky(c, x, y, z, 6, .24); }; };
const bearTone = () => { const c0 = rgb(0x5d442e), c1 = rgb(0x3a291d), muz = rgb(0x8d6d4e), pad = rgb(0x1b1512); return (x, y, z, n) => { const c = [...c0]; if (y < .02 && n[1] < -.5) return [...pad]; mixc(c, c1, step(.75, .25, y) * .75); mixc(c, muz, step(-1.27, -1.4, z) * .9); mixc(c, pad, step(.04, .02, Math.hypot(Math.abs(x) - .098, y - 1.412, z + 1.32)) * .8); mixc(c, c1, step(1.5, 1.56, y) * step(.1, .14, Math.abs(x)) * .5); return shaky(c, x, y, z, 5, .26); }; };
const boarTone = () => { const c0 = rgb(0x57402f), c1 = rgb(0x2f231b), c2 = rgb(0x7d6650), nose = rgb(0x7a5650), horn = rgb(0x241c17); return (x, y, z, n) => { if (y < .05) return shaky([...horn], x, y, z, 20, .3); const c = [...c0]; mixc(c, c1, step(.45, .2, y)); mixc(c, c2, step(.1, -.7, n[1]) * .5 * step(.35, .5, y)); mixc(c, c1, step(.8, .98, y) * step(.1, .03, Math.abs(x)) * .8); mixc(c, c2, step(.1, .03, Math.hypot(Math.abs(x) - .1, y - .6, z + .85)) * .5); mixc(c, nose, step(-1.115, -1.135, z)); mixc(c, c1, step(.032, .016, Math.hypot(Math.abs(x) - .1, y - .722, z + .87)) * .8); return shaky(c, x, y, z, 8, .28); }; };
const TONE = { horse: horseTone, bear: bearTone, boar: boarTone };
const painted = (name, far, key, C) => once(`beast${name}${far},${key}`, () => { const g = base(name, far), A = g.attributes, P = A.position.array, N = A.normal.array, E = A.color.array, f = TONE[name](C), K = new Float32Array(E.length), o = new THREE.BufferGeometry(); for (let i = 0; i < P.length; i += 3) { const c = f(P[i], P[i + 1], P[i + 2], [N[i], N[i + 1], N[i + 2]]); for (let j = 0; j < 3; j++) K[i + j] = c[j] * E[i + j]; } for (const k in A) o.setAttribute(k, A[k]); o.setAttribute('color', new THREE.BufferAttribute(K, 3)); o.setIndex(g.index); o.boundingSphere = g.boundingSphere; return o; });

// ---------------------------------------------------------------- length of the hair
const gap = (x, y, z, e, r) => step(r, r * 2.6, Math.hypot(Math.abs(x) - e[0], y - e[1], z - e[2]));
export const EYE = { bear: [.101, 1.413, -1.303], boar: [.102, .722, -.868] };
const COAT = {
  horse: { cells: 300, few: [], len: () => 0 }, // a short, shining coat
  bear: { cells: 170, few: [12, 6, 3], len: (x, y, z, nx, ny) => y < .03 ? 0 : (y > 1.5 && Math.abs(x) > .11 && z < -.94 ? .016 : z < -.97 ? (.009 + .046 * step(-1.33, -.97, z)) * gap(x, y, z, EYE.bear, .019) * step(-1.555, -1.5, z) : .022 + .042 * step(.12, .85, y)) * (1 + .35 * step(-.2, -.9, ny)) },
  boar: { cells: 135, few: [10, 5, 3], len: (x, y, z, nx, ny) => y < .055 ? 0 : (.006 + .018 * step(-.95, -.55, z) * step(.3, .5, y) + .1 * step(.085, .02, Math.abs(x)) * step(.45, .85, ny) * step(-.88, -.62, z) * step(.6, .0, z)) * gap(x, y, z, EYE.boar, .018) * step(-1.13, -1.1, z) },
};

// ---------------------------------------------------------------- one animal. joints: the groups it moves with, in the order of the bones
const INV = {}, BALL = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.1);
export function beast(name, joints, root, key = 0, C) {
  INV[name] ??= (root.updateMatrixWorld(true), joints.map(j => j.matrixWorld.clone().invert()));
  const bones = new THREE.Skeleton(joints, INV[name]), soft = (g, m) => { const s = new THREE.SkinnedMesh(g, m); s.boundingSphere = BALL; s.receiveShadow = true; s.bind(bones, new THREE.Matrix4()); root.add(s); return s; };
  const c = COAT[name], skin = soft(painted(name, 1, key, C), MAT), hair = shells(soft, name + key, () => painted(name, 1, key, C), c.len, c.cells, c.few); skin.castShadow = true; let was = -1;
  return { skin, lod(k) { if (k === was) return; was = k; skin.geometry = painted(name, k > 1 ? 1 : 0, key, C); hair(k); }, off() { skin.removeFromParent(); hair(-1); bones.dispose(); } };
}
export const makings = () => ['horse', 'bear', 'boar'].flatMap(n => [() => base(n, 1), () => base(n, 0)]);
