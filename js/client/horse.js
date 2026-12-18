// Horses: legs of two parts with a walk, a trot and a gallop, a neck that reaches down to graze, a saddle for those somebody has ridden.
import * as THREE from 'three';
import { LOCKS, locks } from './fur.js';
import { beast, HORSE } from './beast.js';
import { Build, once, n3, MAT, SKIN, FUR, HIDE, IRON } from './build.js';

const col = new THREE.Color(), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
// body, lighter belly, mane and tail, lower legs, white face
const COATS = [[0x6e3f22, 0x86552f, 0x17110d, 0x1d1511, 0], [0x8f4d24, 0xa8693a, 0x9c5c2b, 0xd9cfc0, 1], [0xaeaba3, 0xc9c6bd, 0x67645f, 0x75726c, 0], [0x2b2523, 0x3a322e, 0x14110f, 0x1a1614, 1], [0xc39552, 0xd9b377, 0xe9dcc0, 0xe6dccb, 0]];
const NECK = [0, ...HORSE.neck], POLL = [0, .72, -.5], TAIL = [0, 1.385, .915], HIPS = [[-.16, 1.02, -.42], [.16, 1.02, -.42], [-.17, 1.02, .62], [.17, 1.02, .62]], KNEE = [[0, -.46, 0], [0, -.46, .1]];
const mane = Array.from({ length: 124 }, (_, i) => i / 123), wild = (i, k = 1) => Math.abs(Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1, crest = u => [.224, .2, .178, .148, .118, .112][Math.min(5, Math.round(u * 5))];
const PART = {
  eyes: b => { b.as(SKIN); for (const s of [-1, 1]) b.ico(0x160c07, .0195, 2, 0, s * .0795, -.026, -.17).ico(0xffffff, .0035, 1, 0, s * .0955, -.016, -.1775); },
  mane: C => locks(mane.map(u0 => { // falls to one side of the neck
    const i = Math.round(u0 * 123), u = .04 + u0 * .93, v = crest(u), y = u * .821 + v * .57, z = -u * .57 + v * .821, s = wild(i) > .13 ? 1 : -1, l = (.2 + .13 * Math.sin(u0 * 2.9 + .2) + wild(i, 2) * .08) * (s > 0 ? 1 : .6), w = .096 + .085 * (1 - u) ** 1.2, o = (wild(i, 3) - .5) * .05;
    return [[[-s * .012, y - .006, z, .02], [s * (.036 + wild(i, 4) * .014), y + .026, z - .004, .027], [s * (w * .88 + .014), y - l * .34, z - .02 + o * .4, .029], [s * (w + .026), y - l * .72, z - .035 + o, .024], [s * (w + .024), y - l, z - .05 + o * 1.5, .008]], p => [s * .9 * Math.min(1, Math.abs(p[0]) / .05), Math.max(.15, 1 - Math.abs(p[0]) / .06), 0], C[2], wild(i, 5)]; }), 2),
  fore: C => locks(Array.from({ length: 13 }, (_, i) => { const x = (i - 6) * .0065, j = wild(i, 6); return [[[x * .8, .088, .0, .011], [x * 1.2, .104, -.05, .013], [x * 1.7, .075 + j * .01, -.13, .013], [x * 2 + (j - .5) * .02, .018 - j * .02, -.215, .011], [x * 2 + (j - .5) * .03, -.03 - j * .05, -.285 - j * .03, .003]], [0, 1, -.5], C[2], j]; }), 2),
  tail: C => locks(Array.from({ length: 62 }, (_, i) => { const a = i * 2.4, r = .35 + wild(i, 7) * .65, x = Math.cos(a) * r, z = Math.sin(a) * r, l = .72 + wild(i, 8) * .26; return [[[x * .016, .0 + z * .012, .03, .014], [x * .034, -.04 + z * .014, .085 + z * .02, .022], [x * .06, -l * .42, .125 + z * .05, .03], [x * .068, -l * .75, .115 + z * .058, .026], [x * .05, -l, .09 + z * .045, .007]], [x, .12, z + .25], C[2], wild(i, 9)]; }), 3),
  saddle: b => {
    b.as(FUR).tint = (p, n, q) => { if (Math.abs(Math.abs(p.z - .03) - .27) < .028) q.set(0xd9b45a); }; b.put(new THREE.CylinderGeometry(1, 1, .64, 36, 10, true, Math.PI / 2 - .12, Math.PI + .24), 0x9b3327, 0, 1.145, .03, 90, 0, 0, .327, 1, .352); b.tint = null;
    b.as(HIDE).tube(0x6a3f22, [[0, 1.545, -.27, .045, .05], [0, 1.515, -.2, .1, .045], [0, 1.48, -.06, .15, .04], [0, 1.485, .1, .17, .042], [0, 1.53, .22, .165, .05], [0, 1.575, .29, .11, .035]], { axis: 'z', n: 18, sub: 4 }); b.pipe(0x4b2b17, [[0, 1.56, -.24, .022], [0, 1.64, -.275, .018], [0, 1.66, -.285, .03]], { n: 10, sub: 3 });
    for (const s of [-1, 1]) { b.round(0x6a3f22, .02, .34, .3, .008, s * .316, 1.26, -.04, 0, 0, s * 4); b.pipe(0x4b2b17, [[s * .3, 1.36, -.08, .016], [s * .335, 1.15, -.2, .013], [s * .33, 1.0, -.29, .013]], { n: 7, sub: 3 }); b.as(IRON).ring(0x8c969d, .062, .009, s * .33, .94, -.3, 0, 0, 0, 1, 1.05, 1); b.round(0x8c969d, .13, .012, .05, .004, s * .33, .878, -.3).as(HIDE); }
    b.put(new THREE.CylinderGeometry(1, 1, .07, 36, 1, true), 0x4b2b17, 0, 1.14, -.2, 90, 0, 0, .309, 1, .362); b.as(null);
  },
  bridle: b => { b.as(HIDE); const c = 0x4b2b17; b.put(new THREE.TorusGeometry(1, .09, 6, 26), c, 0, -.15, -.39, -22, 0, 0, .07, .098, .09); for (const s of [-1, 1]) { b.pipe(c, [[s * .06, -.19, -.5, .008], [s * .09, -.1, -.28, .008], [s * .1, -.02, -.06, .008], [s * .07, .1, .0, .008], [0, .135, .01, .008]], { n: 6, sub: 4 }); b.as(IRON).ring(0xaab3b8, .022, .005, s * .066, -.205, -.52, 0, 90).as(HIDE); } b.pipe(c, [[-.085, .06, -.06, .008], [0, .115, -.1, .008], [.085, .06, -.06, .008]], { n: 6, sub: 4 }); b.as(null); },
  reins: b => { b.as(HIDE); for (const s of [-1, 1]) b.pipe(0x4b2b17, [[s * .068, .33, -.9, .007], [s * .13, .27, -.6, .007], [s * .185, .24, -.15, .007], [s * .1, .34, .15, .007], [0, .36, .22, .007]], { n: 5, sub: 4 }); b.as(null); },
};
// [walk, trot, gallop]: when each leg touches down, how long it stays there, how high it is pulled up
const LEGS = [[.25, 0, .42], [.75, .5, .54], [0, .5, 0], [.5, 1, .12]], STAY = [.6, .38, .25], FOLD = [.75, 1.15, 1.55], BEATS = [4, 2, 3];

export class Horse {
  constructor() {
    const g = (p, at) => { const o = new THREE.Group(); if (at) o.position.set(...at); p.add(o); return o; }; this.kind = 'horse'; this.ride = true; this.g = new THREE.Group(); this.in = g(this.g); this.trunk = g(this.in); this.neck = g(this.trunk, NECK); this.head = g(this.neck, POLL); this.tail = g(this.trunk, TAIL); this.legs = HIPS.map((p, i) => { const u = g(this.in, p); return [u, g(u, KNEE[i >> 1])]; }); this.head.rotation.x = HORSE.nod; const [a, b, c, e] = this.legs, T = this.trunk; this.joints = [T, this.neck, this.head, ...a, ...c, T, T, T, T, T, ...b, ...e];
    this.p = Math.random(); this.beat = 0; this.trot = this.run = this.graze = this.fall = this.up = this.rise = this.bank = this.v = this.low = 0; this.next = performance.now() / 1000 + Math.random() * 12; this.coat(1);
  }
  coat(k) { // 1 to 5; 8 more: it has a saddle; 16 more: somebody sits on it
    if (k === this.key) return; this.key = k; const c = ((k & 7) || 1) - 1, C = COATS[c] ?? COATS[0], put = (o, n, only) => { const m = new THREE.Mesh(once('horse' + n, () => { const b = new Build(21, 1.2); PART[n](b); return b.geo(); }), MAT); m.castShadow = m.receiveShadow = true; o.add(m); this.parts.push(m); }, hair = (o, n) => { const m = new THREE.Mesh(once('horse' + n + c, () => PART[n](C)), LOCKS); m.castShadow = m.receiveShadow = true; o.add(m); this.parts.push(m); };
    for (const m of this.parts ?? []) m.parent.remove(m); this.parts = []; if (c !== this.hue) { this.hue = c; this.skin?.off(); const J = this.joints, was = J.map(j => j.rotation.clone()); if (!this.skin) this.g.updateMatrixWorld(true); this.skin = beast('horse', J, this.in, c, C); this.skin.lod(this.near ?? 1); J.forEach((j, i) => j.rotation.copy(was[i])); }
    put(this.head, 'eyes'); hair(this.neck, 'mane'); hair(this.head, 'fore'); hair(this.tail, 'tail'); if (k & 8) { put(this.trunk, 'saddle'); put(this.head, 'bridle'); } if (k & 16) put(this.neck, 'reins');
  }
  lod(far, d) { this.skin.lod(this.near = d < 8 ? 0 : d < 22 ? 1 : 2); }
  free() { this.skin.off(); }
  swing() {} hold() {}
  // v: { speed, air, vy, dead, tilt: the slope ahead, turn: how fast it turns }
  update(dt, v) {
    const soft = (n, to, r) => { this[n] += (to - this[n]) * (1 - Math.exp(-dt * r)); return this[n]; }, s = soft('v', v.dead ? 0 : v.speed, 9), t = performance.now() / 1000 + this.g.id, T = soft('trot', s > 2.3 ? 1 : 0, 5), G = soft('run', s > 7.6 ? 1 : 0, 5), of = l => mix(mix(l[0], l[1], T), l[2], G), go = clamp(s / .9), air = soft('up', v.air && !v.dead ? 1 : 0, 11);
    const long = 1.2 + .42 * s; if (!v.air) this.p += dt * s / long; const stay = of(STAY), A = Math.min(.66, long * stay / 2 + .02) * go, fold = of(FOLD) * go; let low = 9;
    const kind = G > .5 ? 2 : T > .5 ? 1 : 0, b = Math.floor(this.p * BEATS[kind] + .3); if (b !== this.last) { this.last = b; if (s > .5 && !v.air) this.beat++; }
    this.legs.forEach(([u, l], i) => {
      const q = ((this.p + 1 - of(LEGS[i])) % 1 + 1) % 1, w = q < stay ? 0 : (q - stay) / (1 - stay), hind = i > 1; let a = q < stay ? A * (1 - 2 * q / stay) : -A + 2 * A * ease(w), f = -fold * Math.sin(Math.PI * Math.min(1, w * 1.12)) ** 1.3 * (hind ? .75 : 1) * (w > 0 ? 1 : 0); if (hind) a += .05 * G * go;
      if (w > 0 && w * 1.12 > 1) f = 0; const rise = clamp((v.vy ?? 0) / 6, -1, 1); a = mix(a, hind ? -.55 + .75 * clamp(-rise) : .95 - .55 * clamp(-rise), air); f = mix(f, hind ? -.5 : -1.5 + 1.1 * clamp(-rise), air); if (!go) a += Math.sin(t * .3 + i) * .01; u.rotation.x = a; l.rotation.x = f; low = Math.min(low, 1.02 - .46 * Math.cos(a) - .56 * Math.cos(a + f));
    });
    const w2 = Math.sin(this.p * 6.28319), w4 = Math.sin(this.p * 12.5664); soft('rise', (air > .5 ? 0 : -Math.min(.14, low)) + (T * (1 - G) * .035 * w4 + G * .06 * w2) * go, 26);
    const rock = (G * .075 * Math.sin(this.p * 6.28319 + 1.1) + .008 * w4) * go; this.trunk.position.y = this.rise; this.trunk.rotation.x = rock * (1 - air); this.legs.forEach(([u], i) => u.position.y = HIPS[i][1] + this.rise + (i < 2 ? .42 : -.62) * Math.sin(this.trunk.rotation.x));
    if (t > this.next) { this.eat = !this.eat && !(this.key & 16); this.next = t + (this.eat ? 6 + Math.random() * 9 : 5 + Math.random() * 12); } const food = soft('graze', this.eat && s < .4 && !v.dead && !(this.key & 16) ? 1 : 0, 2), n = ease(food);
    this.neck.rotation.x = -1.75 * n - (this.key & 16 ? .17 : 0) - soft('low', v.mine ? .62 : 0, 4) /* the horse you sit on keeps its head out of your sights */ - .1 * T * go - .24 * G * go + (w4 * .045 * (1 - G) + Math.sin(this.p * 6.28319 + .4) * .12 * G) * go + Math.sin(t * .7) * .015; this.neck.rotation.y = Math.sin(t * .23) * .12 * (1 - go) * (1 - n) + clamp(v.turn ?? 0, -1, 1) * .16; this.head.rotation.x = HORSE.nod + .95 * n + (n > .9 ? Math.sin(t * 5) * .05 : 0) + .16 * G * go - w4 * .03 * go; this.head.rotation.y = this.neck.rotation.y * .6;
    this.tail.rotation.x = -(.1 + .42 * T * go + .4 * G * go + w4 * .07 * go + air * .3); /* it streams out behind, never into the body */ this.tail.rotation.z = Math.sin(t * 1.7) * (.1 + .2 * Math.max(0, Math.sin(t * .4))) * (1 - .6 * go);
    soft('fall', v.dead ? 1 : 0, 6); soft('bank', clamp(v.turn ?? 0, -1.6, 1.6) * s * .008, 5); this.in.rotation.z = this.fall * 1.5 + this.bank; this.in.position.y = this.fall * .26; this.in.rotation.x = soft('lie', v.dead ? 0 : (v.tilt ?? 0) + air * clamp((v.vy ?? 0) * .045, -.28, .3), 9); /* along the slope, nose up in a jump */ this.neck.rotation.x += this.fall * -.35;
  }
}
Horse.prototype.lie = 0;
