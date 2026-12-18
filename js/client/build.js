// The workshop for all models: smooth bodies, rounded boxes, rocks, leaves, and materials whose surface
// (bark, stone, fur, metal…) is drawn by the shader from one generated texture. No image or model files.
import * as THREE from 'three';
import { rng } from '../shared/world.js';
import { SURF, SOIL, SOILN, STEEP, LAYER as Y } from './surf.js';
import { SKY, SEE } from './sky.js';

export const rad = d => d * Math.PI / 180;
// ---------------------------------------------------------------- noise
const hash3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 1103515245) + Math.imul(z, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export function n3(x, y, z) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z); let u = x - a, v = y - b, w = z - c; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const L = (p, q, k) => p + (q - p) * k, e = (i, j, k) => hash3(a + i, b + j, c + k);
  return L(L(L(e(0, 0, 0), e(1, 0, 0), u), L(e(0, 1, 0), e(1, 1, 0), u), v), L(L(e(0, 0, 1), e(1, 0, 1), u), L(e(0, 1, 1), e(1, 1, 1), u), v), w);
}
// One tile of 256 x 256: red = rock, green = wood grain (runs along v), blue = leaves and hair, alpha = fine grit
function detailTexture() {
  const S = 256, D = new Uint8Array(S * S * 4), ch = [];
  const n2 = (x, y, px, py, s) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const e = (i, j) => hash3((a + i) % px, (b + j) % py, s), p = e(0, 0), q = e(1, 0), r = e(0, 1), t = e(1, 1); return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v; };
  const fb = (x, y, px, py, o, s, f = v => v, g = .55) => { let t = 0, a = 1, k = 0; for (let i = 0; i < o; i++) { t += a * f(n2(x * px, y * py, px, py, s + i)); k += a; a *= g; px *= 2; py *= 2; } return t / k; };
  const ridge = v => 1 - Math.abs(v * 2 - 1);
  const make = [(x, y) => fb(x, y, 5, 5, 5, 3, ridge, .6) * .75 + fb(x, y, 9, 9, 4, 21) * .5 - (fb(x, y, 4, 4, 3, 41, ridge) > .86 ? .22 : 0), (x, y) => fb(x, y, 18, 2, 4, 61, undefined, .7) + .35 * ridge(fb(x, y, 9, 1, 3, 71)), (x, y) => fb(x, y, 34, 7, 3, 81, undefined, .7), (x, y) => fb(x, y, 8, 8, 5, 91, undefined, .72)];
  make.forEach((f, c) => { const v = new Float32Array(S * S); let lo = 9, hi = -9, m = 0; for (let i = 0; i < S * S; i++) { v[i] = f((i % S) / S, Math.floor(i / S) / S); lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); m += v[i]; } m /= S * S; const k = .5 / Math.max(hi - m, m - lo); for (let i = 0; i < S * S; i++) D[i * 4 + c] = Math.max(0, Math.min(255, (.5 + (v[i] - m) * k * 1.35) * 255)); });
  const t = new THREE.DataTexture(D, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// Twigs full of leaves, drawn once, four of them side by side: lobed leaves of a big tree, a branch of needles, the small
// leaves of bushes, and a palm frond. Red = light and shade, green = from bluish to yellowish, blue = which way a leaf leans, alpha = where there is one
const by = v => Math.max(0, Math.min(255, v | 0)), dot3 = (l, h, t) => `rgb(${by(l)},${by(h)},${by(t)})`, HUSH = 'rgba(18,128,128,.34)';
const bytes = (x, w, h) => { const D = x.getImageData(0, 0, w, h).data; for (let i = 0; i < D.length; i += 4) if (D[i + 3] < 24) { D[i] = 105; D[i + 1] = D[i + 2] = 128; } const t = new THREE.DataTexture(new Uint8Array(D.buffer), w, h, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
function leafTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = S * 4; c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), r = rng(77); x.lineCap = 'round';
  const leaf = (X, Y, a, L, w, l, hue, lobes) => { // one leaf from its stem at X, Y, with a shadow on what lies under it
    x.save(); x.translate(X, Y); x.rotate(a); const ca = Math.cos(a), sa = Math.sin(a), lean = (r() - .5) * 110, half = (s, W) => { x.beginPath(); x.moveTo(0, 0); if (!lobes) x.bezierCurveTo(L * .22, s * W * 1.3, L * .68, s * W * 1.1, L, 0); else { let p = 0; for (let i = 0; i < lobes; i++) { const k = (i + 1) / lobes, m = (i + .55) / lobes, o = W * 1.28 * Math.sin(Math.PI * (m ** .75) * .93) + 1, n = i === lobes - 1 ? 0 : W * .52 * Math.sin(Math.PI * k ** .8); x.quadraticCurveTo(L * (p + .02), s * o, L * m, s * o); x.quadraticCurveTo(L * k, s * o, L * k, s * n); p = k; } } x.lineTo(L, 0); x.closePath(); x.fill(); };
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = HUSH; x.translate(-3, 5); half(1, w * 1.12); half(-1, w * 1.12); x.translate(3, -5); x.globalCompositeOperation = 'source-over';
    for (const s of [-1, 1]) { x.fillStyle = dot3(l * (s > 0 ? .86 : 1.06), hue, 128 - sa * s * 62 + lean); half(s, w); } x.strokeStyle = dot3(l * 1.22, hue + 12, 128 + lean); x.lineWidth = Math.max(1, L * .022); x.beginPath(); x.moveTo(0, 0); x.lineTo(L * .94, 0); x.stroke(); x.restore();
  };
  const spray = (ox, twigs, L, w, lobes, per, R) => { // twigs in all directions, leaves on both sides, the light ones on top
    for (let p = 0; p < 3; p++) for (let i = 0; i < twigs; i++) { const a = (i + p * .37) / twigs * 6.283 + (r() - .5) * .5, l = R * (.66 + .34 * r()) * (1 - p * .13), b = (r() - .5) * 1.1, X = k => ox + S / 2 + Math.cos(a + b * k) * l * k, Y = k => S / 2 + Math.sin(a + b * k) * l * k; x.strokeStyle = dot3(52 + p * 14, 168, 128); x.lineWidth = 5 - p; x.beginPath(); x.moveTo(X(0), Y(0)); for (let e = 1; e <= 8; e++) x.lineTo(X(e / 8), Y(e / 8)); x.stroke();
      for (let e = 0; e < per; e++) { const k = .16 + .86 * (e + r() * .6) / per, d = a + b * k * 1.5, side = e % 2 ? 1 : -1, z = L * (.7 + r() * .5) * (k > .95 ? .85 : 1); leaf(X(Math.min(1, k)), Y(Math.min(1, k)), k > .94 ? d + (r() - .5) * .4 : d + side * (.55 + r() * .75), z, w * z * (.85 + r() * .3), [58, 96, 132][p] + r() * [40, 48, 70][p], 96 + r() * 60 + (r() < .04 ? 60 : 0), lobes); } }
  };
  spray(0, 11, 92, .27, 4, 13, 420); spray(S * 2, 15, 50, .3, 0, 20, 440);
  x.save(); x.beginPath(); x.rect(S, 0, S, S); x.clip(); // needles
  const needles = (x0, y0, x1, y1, len, lo, hi) => { const a = Math.atan2(y1 - y0, x1 - x0), n = Math.hypot(x1 - x0, y1 - y0) / 2.5; for (let i = 0; i < n; i++) { const k = i / n, X = x0 + (x1 - x0) * k, Y = y0 + (y1 - y0) * k, s = i % 2 ? 1 : -1, b = a + s * (.35 + r() * .75), l = len * (.7 + r() * .5) * (1 - k * .3), v = lo + (hi - lo) * r(); x.strokeStyle = dot3(v, 108 + r() * 44, 128 + s * 46 * Math.cos(a)); x.lineWidth = 2 + r() * 1.2; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(b) * l, Y + Math.sin(b) * l); x.stroke(); } };
  const twig = (X, Y, X1, Y1, w) => { x.strokeStyle = dot3(64, 190, 128); x.lineWidth = w; x.beginPath(); x.moveTo(X, Y); x.lineTo(X1, Y1); x.stroke(); };
  for (let p = 0; p < 2; p++) for (let i = 0; i < 15; i++) for (const s of [-1, 1]) { const k = (i + .2 + r() * .6) / 15, X = S + 8 + k * (S - 130), l = (470 * (1 - k) ** .8 + 46) * (.66 + r() * .4) * (k < .08 ? .6 : 1) * (p ? .86 : 1), a = .72 + r() * .34, X1 = Math.min(S * 2 - 26, X + Math.cos(a) * l), Y1 = S / 2 + s * Math.sin(a) * l; twig(X, S / 2, X1, Y1, 5);
    for (let e = 0; e < 5; e++) { const q = .2 + e * .17; if (l < 90) continue; const A = a * s + (e % 2 ? -1 : 1) * (.5 + r() * .3), L = l * (.36 - q * .2) * (.8 + r() * .5), P = X + (X1 - X) * q, Q = S / 2 + (Y1 - S / 2) * q, E = Math.min(S * 2 - 18, P + Math.cos(A) * L), F = Math.max(16, Math.min(S - 16, Q + Math.sin(A) * L)); twig(P, Q, E, F, 2.5); needles(P, Q, E, F, 21, p ? 84 : 46, p ? 170 : 110); } needles(X, S / 2, X1, Y1, 24, p ? 96 : 56, p ? 205 : 130); }
  twig(S, S / 2, S * 2 - 60, S / 2, 9); needles(S + 4, S / 2, S * 2 - 34, S / 2, 28, 90, 195); x.restore();
  for (let p = 0; p < 2; p++) for (let i = 0; i < 74; i++) for (const s of [-1, 1]) { // a palm frond
    const k = (i + r() * .5) / 74, X = S * 3 + 14 + k * (S - 130), l = S * .5 * (Math.sin(Math.PI * Math.min(1, k * .86 + .13)) ** .62) * (.86 + r() * .14) * (p ? 1 : .94), a = mixA(1.18, .42, k) + (r() - .5) * .16, X1 = Math.min(S * 4 - 8, X + Math.cos(a) * l), Y1 = S / 2 + s * Math.min(S * .485, Math.sin(a) * l), dx = X1 - X, dy = Y1 - S / 2, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, w = 5.6 + r() * 2.4, v = (p ? 112 : 58) + r() * (p ? 84 : 48), h = 104 + r() * 50, bx = X + dx * .55 + nx * s * 9, by2 = S / 2 + dy * .55 + ny * s * 9;
    if (p) { x.globalCompositeOperation = 'source-atop'; x.strokeStyle = HUSH; x.lineWidth = w * 2.2; x.beginPath(); x.moveTo(X, S / 2 + 4); x.quadraticCurveTo(bx - 4, by2 + 5, X1 - 4, Y1 + 5); x.stroke(); x.globalCompositeOperation = 'source-over'; }
    for (const e of [-1, 1]) { x.fillStyle = dot3(v * (e > 0 ? 1.08 : .8), h, 128 + e * 50); x.beginPath(); x.moveTo(X, S / 2); x.quadraticCurveTo(bx + nx * w * e, by2 + ny * w * e, X1, Y1); x.quadraticCurveTo(bx, by2, X, S / 2); x.fill(); } }
  x.strokeStyle = dot3(150, 190, 128); x.lineWidth = 10; x.beginPath(); x.moveTo(S * 3, S / 2); x.lineTo(S * 4 - 110, S / 2); x.stroke();
  return bytes(x, S * 4, S);
}
const mixA = (a, b, k) => a + (b - a) * k;
// A strip of grass: fine blades from the lower edge upwards
function bladeTexture() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }), r = rng(19);
  for (let p = 0; p < 3; p++) for (let i = 0; i < 46; i++) { const X = (i + r()) / 46 * W, h = H * (.42 + .54 * r() ** .8) * (1 - p * .12), b = (r() - .5) * 190, w = 4.2 + r() * 3.6, dry = r() < .14, v = [64, 98, 128][p] + r() * 62, hue = dry ? 225 : 92 + r() * 58; for (const o of [-W, 0, W]) for (const e of [-1, 1]) { const g = x.createLinearGradient(0, H, 0, H - h); g.addColorStop(0, dot3(v * .5, hue + 10, 128 + e * 40)); g.addColorStop(.5, dot3(v * (e > 0 ? 1 : .84), hue, 128 + e * 40)); g.addColorStop(1, dot3(v * 1.3, hue + 26, 128 + e * 40)); x.fillStyle = g; x.beginPath(); x.moveTo(X + o, H + 2); x.lineTo(X + o + w * e, H + 2); x.quadraticCurveTo(X + o + b * .22 + w * e * .9, H - h * .55, X + o + b, H - h); x.quadraticCurveTo(X + o + b * .22, H - h * .55, X + o, H + 2); x.fill(); } if (p === 2 && i % 9 === 0) for (let e = 0; e < 11; e++) { const k = .8 + e * .02, Z = X + b * k * k, y = H - h * k; x.fillStyle = dot3(150 + r() * 40, 230, 128); x.beginPath(); x.ellipse(Z + (e % 2 ? 4 : -4), y, 2.6, 7, (e % 2 ? 1 : -1) * .5, 0, 6.3); x.fill(); } }
  const t = bytes(x, W, H); t.wrapS = THREE.RepeatWrapping; return t;
}
export const LEAVES = { value: leafTexture() }, BLADES = { value: bladeTexture() };
export const DET = { value: detailTexture() }, TIME = { value: 0 }, SPIN = { value: -1 }, WET = { value: 0 }, FADE = { value: 52 }, EYE_AT = { value: new THREE.Vector4(1e6, 0, 0, 0) }; // where the eye was when the near plants were last chosen, how near trees and small things are drawn finely

// ---------------------------------------------------------------- materials
// kinds of surface: 0 skin and plain, 1 rock, 2 wood, 3 leaf (sways in the wind), 4 hair, fur and cloth, 5 metal, 6 plaster and sand, 7 chain mail
export const SKIN = 0, ROCK = 1, WOOD = 2, LEAF = 3, FUR = 4, IRON = 5, GRIT = 6, MAIL = 7, CARD = 8, BARK = 9, HIDE = 10, WEAVE = 11, SLEEK = 12, SCALY = 13; // SCALY: fish. HIDE: leather. SLEEK: a short coat that shines. CARD: a twig with many leaves on one flat piece, only for the tree materials
const CUTOUT = `vec4 lf = texture2D(uLeaf, luv); vec2 lq = luv * vec2(textureSize(uLeaf, 0)); lf.a *= 1. + .3 * max(0., .5 * log2(max(dot(dFdx(lq), dFdx(lq)), dot(dFdy(lq), dFdy(lq))) + 1e-6));`;
export const SCALE = [3, .42, .9, 1.1, 2.2, 1.3, 1.1, 8, 1, .85, 4, 8, 4.5, 6.5];
// The colour of a meadow: the ground and the grass on it take it from the same place
export const MEADOW = `vec3 meadow(vec2 p) { vec4 a = textureLod(uDet, p.yx * .0117 + .6, 1.5), b = textureLod(uDet, p.yx * .041 + .3, 1.5); float n = textureLod(uDet, p * .0057 + .1, 1.).a; vec3 g = mix(vec3(.062, .098, .026), vec3(.135, .163, .046), smoothstep(.3, .72, b.a * .55 + n * .5)); g = mix(g, vec3(.215, .178, .078), clamp(smoothstep(.56, .86, b.r) * .35 + smoothstep(.52, .72, a.a) * .5, 0., .72)); return g * (.86 + .28 * a.r); }\n`;
export const BUMPXY = `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition), r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); normal = normalize(abs(det) * normal - sign(det) * (dHxy.x * r1 + dHxy.y * r2)); }`;
export const BUMP = `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(dH), hy = dFdy(dH); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); vec3 gr = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - gr); }`;
function rich(m) {
  m.defines = { ...m.defines, RICH: 1 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uDet: DET, uT: TIME, uFade: FADE, uEye: EYE_AT, uLeaf: m.defines.LAWN ? BLADES : LEAVES, uSurf: SURF, uSoil: SOIL, uSoilN: SOILN, uSpin: SPIN, uWetM: WET }); if (m.defines.STEEL) Object.assign(s.uniforms, SKY); s.vertexShader = 'attribute vec4 dk; varying vec4 vDk; varying vec3 vTint; uniform float uT, uFade; uniform vec4 uEye; uniform sampler2D uDet;\n' + MEADOW + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTint = vec3(0.); float ph = 0.; vDk = dk; bool leafV = abs(dk.w - 3.) < .5 || abs(dk.w - 8.) < .5;
      #ifdef USE_INSTANCING
        vec2 at = instanceMatrix[3].xz; ph = at.x * .3 + at.y * .23; vTint.x = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      #endif
      #if defined(TUFT) && defined(USE_INSTANCING)
        { float fd = distance(at, cameraPosition.xz), fr = fract(dot(at, vec2(1.37, 2.11))) < .5 ? uFade : uFade * .5; transformed *= smoothstep(fr, fr * .65, fd); } // grows up out of the ground as you come closer
      #endif
      #if defined(CUT) && defined(USE_INSTANCING)
        if (distance(at, uEye.xy) < (CUT > 1.5 ? uEye.w : uEye.z)) transformed *= 0.; // this near the fine version stands here
      #endif
      #ifdef LAWN
        vTint = meadow(at) * 1.3; { float y = position.y * position.y * 5., g = .5 + .5 * sin(dot(at, vec2(.13, .07)) - uT * 1.15 + sin(at.y * .05 + uT * .3) * 2.); transformed.x += y * (.05 + .22 * g * g + .05 * sin(uT * 3.1 + ph * 9.)); transformed.z += y * (.1 * g + .05 * cos(uT * 2.6 + ph * 7.)); }
      #else
        #ifdef CARDS
          { float y = max(0., position.y); y = y * y * .0007; transformed.x += y * (1. + sin(uT * .9 + ph) + .4 * sin(uT * 2.3 + ph * 2.)); transformed.z += y * cos(uT * .8 + ph * 1.3); } // the whole tree gives way to the wind
        #endif
        if (leafV) { float q = min(1., length(position.xz) * .5) * .045; transformed.x += sin(uT * 1.5 + ph + position.y * .6) * q + sin(uT * 5.3 + position.z * 4. + position.y * 3.) * q * .22; transformed.z += cos(uT * 1.15 + ph + position.x * .7) * q; transformed.y += sin(uT * 2.1 + ph + position.x + position.z) * q * .7 + sin(uT * 6.1 + position.x * 5.) * q * .2; }
      #endif`);
    s.fragmentShader = `uniform sampler2D uDet, uLeaf; uniform highp sampler2DArray uSurf; uniform float uSpin, uWetM; varying vec4 vDk; varying vec3 vTint;
      ivec2 plane(int a) { return a == 0 ? ivec2(2, 1) : a == 1 ? ivec2(0, 2) : ivec2(0, 1); }
      #ifdef CRAG
        uniform highp sampler2DArray uSoil, uSoilN;
      #endif
      #ifdef STEEL
        uniform float uT;
        ${SEE}
      #endif\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 dHxy = vec2(0.); float gls = .0, rgh = .6, tilt = 0.; bool card = false, leafy = abs(vDk.w - 3.) < .5;
      #ifdef CARDS
        card = abs(vDk.w - 8.) < .5; if (card) { vec2 luv = vDk.xy;
          #ifdef LAWN
            luv.x *= 4.;
          #endif
          ${CUTOUT} float la = clamp((lf.a - .5) / max(fwidth(lf.a), .001) + .5, 0., 1.); if (la < (uSpin < 0. ? .5 : .1 + .8 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSpin * 5.588238, vec2(.06711056, .00583715)))))) discard; tilt = lf.b - .5; leafy = true;
          float hu = clamp(lf.g + (lf.r - .4) * .25, 0., 1.);
          #ifndef LAWN
            hu = clamp(hu + vTint.x * .42, 0., 1.);
          #endif
          diffuseColor.rgb *= (.22 + 1.75 * lf.r) * mix(vec3(.72, 1., 1.12), vec3(1.34, 1.04, .62), hu); gls = .8; rgh = .5; }
      #endif
      #ifdef LAWN
        if (leafy) { diffuseColor.rgb *= vTint; gls = .35; rgh = .55; }
      #elif defined(RICH)
      if (!card) { float k = vDk.w; vec3 p = vDk.xyz, gx = dFdx(p), gy = dFdy(p); if (leafy) { float v = textureGrad(uDet, p.xz, gx.xz, gy.xz).b - .5; diffuseColor.rgb *= 1. + v * .45; gls = .5; rgh = .5; }

        #ifdef CRAG
        else if (k > .5 && k < 1.5) { // large faces of rock: the stone of the cliffs, seen twice: in pieces of five metres and of twenty
          vec3 c = abs(cross(gx, gy)), P = p / .42, X = gx / .42, Y = gy / .42, g = vec3(0.), s1 = vec3(0.), s2 = vec3(0.); c = pow(c / (length(c) + 1e-12), vec3(4.)); c = max(c - .02, 0.); c /= c.x + c.y + c.z; float hi = 0., dt = 0., ld = max(length(X), length(Y));
          for (int i = 0; i < 3; i++) if (c[i] > 0.) { ivec2 a = plane(i); vec2 u = vec2(P[a.x], P[a.y]), ux = vec2(X[a.x], X[a.y]), uy = vec2(Y[a.x], Y[a.y]), n; float w = c[i];
            vec4 q = textureGrad(uSoil, vec3(u / 5.2, 3.), ux / 6.9, uy / 6.9); s1 += q.rgb * q.rgb * w; hi += q.a * w; n = (textureGrad(uSoilN, vec3(u / 5.2, 3.), ux / 6.9, uy / 6.9).rg - .5) * ${(.3 * STEEP * 2 / 5.2).toFixed(3)} * w;
            u = u.yx * vec2(1., -1.) + 7.; q = textureGrad(uSoil, vec3(vec2(P[a.x], P[a.y]) / 21. + .37, 3.), ux / 24., uy / 24.); s2 += q.rgb * q.rgb * w; n += (textureGrad(uSoilN, vec3(vec2(P[a.x], P[a.y]) / 21. + .37, 3.), ux / 24., uy / 24.).rg - .5) * ${(.85 * STEEP * 2 / 21).toFixed(3)} * w;
            if (ld < .022) { vec4 f = textureGrad(uSurf, vec3(u * .9, 1.), ux.yx * .8, uy.yx * .8); float nf = smoothstep(.022, .006, ld) * w; dt += (f.b - .5) * nf; n += (vec2(-f.g, f.r) + vec2(.5, -.5)) * nf * ${(.016 * STEEP * 2 * .9).toFixed(3)}; }
            g[a.x] += n.x; g[a.y] += n.y; }
          diffuseColor.rgb *= mix(vec3(1.), s1 / .34, .85) * mix(vec3(1.), s2 / .34, .6) * (.55 + .7 * smoothstep(.1, .6, hi)) * (1. + dt * 1.1); dHxy = vec2(dot(g, X), dot(g, Y)); gls = .25; rgh = .62; }
        #endif
        else { vec3 c = abs(cross(gx, gy)); c /= length(c) + 1e-12; int ma = c.x > c.y ? (c.x > c.z ? 0 : 2) : (c.y > c.z ? 1 : 2), mi = c.x < c.y ? (c.x < c.z ? 0 : 2) : (c.y < c.z ? 1 : 2); if (ma == mi) mi = (ma + 1) % 3; int me = 3 - ma - mi; ivec2 a = plane(ma), b = plane(me);
          float L, am, bu; if (k < .5) { L = ${Y.skin}.; am = .42; bu = .0011; gls = .5; rgh = .5; } else if (k > 9.5 && k < 10.5) { L = ${Y.hide}.; am = .75; bu = .0019; gls = .6; rgh = .44; } else if (k > 12.5) { L = ${Y.scale}.; am = .55; bu = .0022; gls = .9; rgh = .36; } else if (k > 11.5) { L = ${Y.fibre}.; am = .42; bu = .0017; gls = .5; rgh = .5; } else if (k > 10.5) { L = ${Y.weave}.; am = .7; bu = .0016; gls = .05; rgh = .8; } else if (k > 6.5 && k < 7.5) { L = ${Y.mail}.; am = 1.; bu = .0045; gls = 1.; rgh = .4; } else if (k < 1.5) { L = 1.; am = 1.; bu = .06; gls = .25; rgh = .62; } else if (k < 2.5) { L = 2.; am = .95; bu = .007; gls = .3; rgh = .55; } else if (k < 4.5) { L = 4.; am = .55; bu = .0045; gls = .12; rgh = .7; } else if (k < 5.5) { L = 5.; am = .3; bu = .0012; gls = 1.; rgh = .34; } else if (k < 6.5) { L = 0.; am = .5; bu = .007; gls = .16; rgh = .6; } else { L = 3.; am = 1.15; bu = .05; gls = .1; rgh = .75; }
          float wa = clamp((c[ma] - .5773) / .4227, 0., 1.) + .001, wb = clamp((c[me] - .5773) / .4227, 0., 1.); vec3 g = vec3(0.); vec4 t = textureGrad(uSurf, vec3(p[a.x], p[a.y], L), vec2(gx[a.x], gx[a.y]) * .75, vec2(gy[a.x], gy[a.y]) * .75) * wa; g[a.x] += t.r - .5 * wa; g[a.y] += t.g - .5 * wa;
          if (wb > .02) { vec4 q = textureGrad(uSurf, vec3(p[b.x], p[b.y], L), vec2(gx[b.x], gx[b.y]), vec2(gy[b.x], gy[b.y])) * wb; g[b.x] += q.r - .5 * wb; g[b.y] += q.g - .5 * wb; t += q; } else wb = 0.; t /= wa + wb; g /= wa + wb;
          float ld = max(length(gx), length(gy)); if (ld < .004 && k < 10.5 && L != 5. && L != ${Y.mail}.) { float n = smoothstep(.004, .0015, ld) * (k < .5 ? .7 : k < 1.5 || k > 8.5 ? .5 : .35); vec4 q = textureGrad(uSurf, vec3(vec2(p[a.x], p[a.y]) * 4.7 + .37, L), vec2(gx[a.x], gx[a.y]) * 3.5, vec2(gy[a.x], gy[a.y]) * 3.5); g[a.x] += (q.r - .5) * n; g[a.y] += (q.g - .5) * n; t.b += (q.b - .5) * n * .8; } // finer detail for when you stand close
          diffuseColor.rgb *= max(.06, 1. + (t.b - .5) * 2. * am); if (k < .5) diffuseColor.rgb *= mix(vec3(1.05, .95, .91), vec3(.96, 1.03, 1.06), clamp(t.b * 2. - .5, 0., 1.)); if (k > .5 && k < 1.5 || k > 8.5 && k < 9.5) diffuseColor.rgb *= .62 + .6 * smoothstep(.05, .55, t.a); else if (k > 6.5) rgh = clamp(rgh + (.5 - t.b) * .4, .2, .9); dHxy = vec2(dot(g, gx), dot(g, gy)) * ${STEEP * 2}. * bu; if (L == 5.) rgh = clamp(rgh + (t.b - .5) * .5, .16, .7); } }
      #endif
      #if defined(RICH) || defined(CARDS)
        if (uWetM > 0. && !leafy) { diffuseColor.rgb *= 1. - .34 * uWetM; gls = mix(gls, 1., uWetM * .6); rgh = mix(rgh, .25, uWetM * .6); }
      #endif`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef DOUBLE_SIDED
        if (leafy) normal *= faceDirection; // both sides of a leaf catch the same light
      #endif
      #ifdef CARDS
        if (card) { vec2 ua = dFdx(vDk.xy), ub = dFdy(vDk.xy); vec3 T = dFdx(-vViewPosition) * ub.y - dFdy(-vViewPosition) * ua.y; normal = normalize(normal + T / (length(T) + 1e-9) * tilt * 1.5); }
      #endif
      #ifdef RICH
        ${BUMPXY}
      #endif`).replace('#include <opaque_fragment>', `
      #if (defined(RICH) || defined(TUFT) || defined(CARDS)) && NUM_DIR_LIGHTS > 0
      { vec3 V = normalize(vViewPosition), S = directionalLights[0].direction, Q = directLight.color; float nl = dot(normal, S), nv = clamp(dot(normal, V), .05, 1.); // directLight still holds the light of the sun after the shadows
        if (leafy) outgoingLight += diffuseColor.rgb * vec3(1.05, 1.22, .42) * Q * .3183 * (.5 * max(0., -nl) + .3 * max(0., 1. - abs(nl)) + 1.5 * pow(max(0., dot(-V, S)), 4.)); // leaves glow when the sun is behind them
        else outgoingLight += diffuseColor.rgb * Q * .3183 * vec3(.3, .07, .03) * smoothstep(.02, .14, diffuseColor.r - diffuseColor.b) * step(vDk.w, .5) * max(0., min(nl + .45, .45) - max(0., nl) * .5); // light goes a little way into skin
        vec3 Hh = normalize(S + V); float nh = max(0., dot(normal, Hh)), lh = max(.1, dot(S, Hh)), al = rgh * rgh, dd = nh * nh * (al * al - 1.) + 1., D = al * al / (3.1416 * dd * dd), F = .04 + .96 * pow(1. - lh, 5.), fr = pow(1. - nv, 5.);
        vec3 refl = inverseTransformDirection(reflect(-V, normal), viewMatrix), sky = vec3(0.);
        #ifdef USE_LIGHT_PROBES
          sky = max(vec3(0.), shGetIrradianceAt(refl, lightProbe)) * .3183 * mix(.55, 1.2, smoothstep(-.25, .3, refl.y));
        #else
          sky = vec3(.75) * mix(.35, 1.1, smoothstep(-.3, .5, refl.y));
        #endif
        #ifdef STEEL
        if (abs(vDk.w - 5.) < .5 || abs(vDk.w - 7.) < .5) { vec3 f0 = clamp(diffuseColor.rgb * 1.9 + .03, 0., .95);
          #ifdef USE_LIGHT_PROBES
            { vec3 low = max(vec3(0.), shGetIrradianceAt(vec3(0., -1., 0.), lightProbe)) * .7; float hz = smoothstep(-.06 - rgh * .4, .03 + rgh * .4, refl.y); vec3 mir = mix(low, see(normalize(vec3(refl.x, max(refl.y, .03), refl.z))), hz) * (1. - .5 * exp(-refl.y * refl.y * 60.) * (1. - rgh)); sky = mix(mir, sky, clamp(rgh * 1.5 - .35, 0., .8)); f0 = clamp(diffuseColor.rgb * 1.35 + .02, 0., .9); }
          #endif
          outgoingLight = outgoingLight * .16 + sky * mix(f0, vec3(1.), fr * .6) * 1.1 + Q * max(0., nl) * min(D, 18.) * f0 / (4. * lh * lh) * .5; } else
        #endif
        { if (abs(vDk.w - 11.) < .5 || abs(vDk.w - 4.) < .5) outgoingLight += diffuseColor.rgb * (sky + Q * .3183 * max(0., nl + .2)) * .55 * pow(1. - nv, 3.); // the fine hairs of cloth and fur catch light at the rim
          outgoingLight += .45 * gls * (Q * max(0., nl) * min(D, 9.) * F / (4. * lh * lh) + sky * (.02 + .5 * (1. - rgh) * fr)); } }
      #endif
      #include <opaque_fragment>`);
  };
  return m;
}
export const MAT = rich(new THREE.MeshLambertMaterial({ vertexColors: true }));
export const PLANT = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
export const METAL = rich(new THREE.MeshLambertMaterial({ vertexColors: true })); METAL.defines.STEEL = 1;
export const METAL2 = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); METAL2.defines.STEEL = 1; // clothes that nobody wears are hollow
export const CRAG = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); CRAG.defines.CRAG = 1; // the caves
export const GROUND = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); GROUND.defines.TUFT = 1; // pebbles
export const GRASS = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); delete GRASS.defines.RICH; Object.assign(GRASS.defines, { TUFT: 1, CARDS: 1, LAWN: 1 }); // thin things and far things need no fine surface
export const [AFAR, ASMALL] = ['1.', '2.'].map(k => { const m = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); delete m.defines.RICH; m.defines.CUT = k; return m; });
// trees and bushes: their leaves are cut out of a picture, with soft edges
const leafy = cut => { const m = rich(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.defines.CARDS = 1; if (cut) { delete m.defines.RICH; m.defines.CUT = cut; } return m; };
export const TREE = leafy(), [TFAR, TSMALL] = ['1.', '2.'].map(leafy);
export const LEAFSHADE = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); // so the sun shines through between the leaves
LEAFSHADE.onBeforeCompile = s => { s.uniforms.uLeaf = LEAVES; s.vertexShader = 'attribute vec4 dk; varying vec4 vDk;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDk = dk;'); s.fragmentShader = 'uniform sampler2D uLeaf; varying vec4 vDk;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if (abs(vDk.w - 8.) < .5) { vec2 luv = vDk.xy; ${CUTOUT} if (lf.a < .5) discard; }`); };
export const setRich = on => { for (const m of [MAT, PLANT, CRAG, METAL, METAL2, GROUND, TREE]) { if (on) m.defines.RICH = 1; else delete m.defines.RICH; m.needsUpdate = true; } };

// ---------------------------------------------------------------- shapes
const m4 = new THREE.Matrix4(), m3 = new THREE.Matrix3(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), hsl = {};
// Fire: a flat picture that always turns to you and flickers, drawn by the shader. The place it stands on is the foot of the flame
export const FIRE = { value: 1 }; // how bright it is drawn: the eye adapts
export const FLAME = new THREE.ShaderMaterial({ uniforms: { uT: TIME, uK: FIRE }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vU; varying float vS; void main() { vU = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[1].xyz); vS = fract(dot(vec2(modelMatrix[3].x + modelMatrix[3].z, s), vec2(3.17, 1.7))) * 20.; vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), r = normalize(cross(up, -c.xyz)); c.xyz += (r * position.x * -.62 + up * (position.y * 1.15 - .06)) * s - normalize(c.xyz) * .22 * s; gl_Position = projectionMatrix * c; }`,
  fragmentShader: `uniform float uT, uK; varying vec2 vU; varying float vS;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1.)), f.x), f.y); }
    void main() { float t = uT + vS, y = vU.y, q = n(vec2(vU.x * 1.5 + vS, y * 2.2 - t * 2.4)) * .65 + n(vec2(vU.x * 3.4 - vS, y * 4.6 - t * 4.1)) * .35, x = vU.x + (q - .5) * 1.5 * y + sin(t * 5.) * .06 * y;
      float w = .62 * smoothstep(-.12, .2, y) * pow(max(0., 1. - y * (.88 + .5 * (q - .5))), .72), d = 1. - abs(x) / max(w, .001), a = smoothstep(0., .42, d); if (a < .01) discard;
      float hot = smoothstep(.1, .95, d) * (1. - y * .85); vec3 c = mix(vec3(.9, .07, .004), vec3(1., .25, .012), smoothstep(0., .5, d + q * .3)); c = mix(c, vec3(1., .6, .13), hot); c = mix(c, vec3(.25, .3, .9), smoothstep(.1, .0, y) * .35);
      gl_FragColor = vec4(c * (1. + 1.1 * hot) * uK, a * (.96 - .3 * y));
      #include <colorspace_fragment>
    }` });
export const flameGeo = () => once('flame', () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .5, 0), 1.2); return g; });
const KNOWN = new Map();
export const known = (k, ...colors) => colors.forEach(c => KNOWN.set(c, k));
function guess(c) { // a surface that suits the colour, unless the model says otherwise
  if (KNOWN.has(c)) return KNOWN.get(c); col.set(c).getHSL(hsl, THREE.SRGBColorSpace); const { h, s, l } = hsl; let k = SKIN;
  if (s < .14) k = l > .85 || l < .16 ? SKIN : ROCK; else if (h > .18 && h < .45) k = LEAF; else if (h > .03 && h < .13 && s < .62 && l < .62) k = WOOD;
  if (k === LEAF) k = FUR; KNOWN.set(c, k); return k;
}
// smooth shading, except over edges sharper than `crease` degrees
export function weld(g, crease = 60) {
  if (g.index) g = g.toNonIndexed(); const P = g.attributes.position.array, n = P.length / 9, F = new Float32Array(n * 3), at = new Map(), N = new Float32Array(P.length), lim = Math.cos(rad(crease));
  for (let i = 0; i < n; i++) { const o = i * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2]; F[i * 3] = uy * vz - uz * vy; F[i * 3 + 1] = uz * vx - ux * vz; F[i * 3 + 2] = ux * vy - uy * vx; for (let j = 0; j < 3; j++) { const k = `${Math.round(P[o + j * 3] * 2e3)},${Math.round(P[o + j * 3 + 1] * 2e3)},${Math.round(P[o + j * 3 + 2] * 2e3)}`; (at.get(k) ?? at.set(k, []).get(k)).push(i, j); } }
  const len = i => Math.hypot(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]) || 1e-9;
  for (const l of at.values()) for (let a = 0; a < l.length; a += 2) { const i = l[a], li = len(i); let x = 0, y = 0, z = 0; for (let b = 0; b < l.length; b += 2) { const k = l[b]; if ((F[i * 3] * F[k * 3] + F[i * 3 + 1] * F[k * 3 + 1] + F[i * 3 + 2] * F[k * 3 + 2]) / li / len(k) >= lim) { x += F[k * 3]; y += F[k * 3 + 1]; z += F[k * 3 + 2]; } } const L = Math.hypot(x, y, z) || 1, o = i * 9 + l[a + 1] * 3; N[o] = x / L; N[o + 1] = y / L; N[o + 2] = z / L; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
function bevel(w, h, d, r) { // a box with rounded edges
  const P = [], N = [], S = [w / 2, h / 2, d / 2], v = (a, s) => { const p = [0, 1, 2].map(i => s[i] * (S[i] - (i === a ? 0 : r))), n = [0, 0, 0]; n[a] = s[a]; return [p, n]; };
  const poly = l => { const [A, B, C] = l, u = B[0].map((x, i) => x - A[0][i]), t = C[0].map((x, i) => x - A[0][i]), c = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]], out = A[0].reduce((q, x, i) => q + x * c[i], 0) > 0; if (!out) l = [...l].reverse(); for (let i = 1; i < l.length - 1; i++) for (const q of [l[0], l[i], l[i + 1]]) { P.push(...q[0]); N.push(...q[1]); } };
  const sg = [-1, 1]; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, mk = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[c] = z; return s; };
    for (const x of sg) poly([mk(x, -1, -1), mk(x, 1, -1), mk(x, 1, 1), mk(x, -1, 1)].map(s => v(a, s)));
    for (const y of sg) for (const z of sg) poly([v(b, mk(-1, y, z)), v(b, mk(1, y, z)), v(c, mk(1, y, z)), v(c, mk(-1, y, z))]); }
  for (const x of sg) for (const y of sg) for (const z of sg) poly([v(0, [x, y, z]), v(1, [x, y, z]), v(2, [x, y, z])]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
function grid(P, nu, nv, loop, out) { // rows of points -> a smooth skin. out(i) gives a point inside, to find which way is out
  const I = []; for (let i = 0; i < nu - 1; i++) for (let j = 0; j < (loop ? nv : nv - 1); j++) { const a = i * nv + j, b = i * nv + (j + 1) % nv; I.push(a, b, a + nv, b, b + nv, a + nv); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal.array; let t = 0; for (let k = 0; k < P.length; k += 3) { const c = out(k / 3 / nv | 0); t += N[k] * (P[k] - c[0]) + N[k + 1] * (P[k + 1] - c[1]) + N[k + 2] * (P[k + 2] - c[2]); }
  if (t < 0) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; g.setIndex(I); for (let i = 0; i < N.length; i++) N[i] = -N[i]; } return g.toNonIndexed();
}
const cr = (a, b, c, d, t) => b.map((_, i) => .5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t));
const spline = (l, sub) => { if (sub < 2) return l; const o = []; for (let i = 0; i < l.length - 1; i++) for (let k = 0; k < sub; k++) o.push(cr(l[Math.max(0, i - 1)], l[i], l[i + 1], l[Math.min(l.length - 1, i + 2)], k / sub)); o.push(l.at(-1)); return o; };
const A3 = new THREE.Color(), B3 = new THREE.Color();

// Collects coloured shapes into one geometry
export class Build {
  constructor(seed = 7, fine = 1) { this.p = []; this.n = []; this.c = []; this.d = []; this.r = rng(seed); this.k = null; this.fine = fine; this.tint = null; }
  as(kind) { this.k = kind; return this; } // surface for everything that follows; null = by colour
  // tint(position, normal, colour) may change the colour of every corner
  put(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, vary = .06) {
    if (!g.attributes.normal) g = weld(g, 1); if (g.index) g = g.toNonIndexed();
    const a = g.attributes.position.array, nn = g.attributes.normal.array, kind = this.k ?? guess(color), q = SCALE[kind] * this.fine, f = 1 + (this.r() - .5) * vary * 2, off = [this.r() * 9, this.r() * 9, this.r() * 9], lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], S = [sx, sy, sz];
    for (let i = 0; i < a.length; i++) { const v = a[i] * S[i % 3]; if (v < lo[i % 3]) lo[i % 3] = v; if (v > hi[i % 3]) hi[i % 3] = v; }
    const ext = hi.map((v, i) => v - lo[i]), long = this.grain ?? (ext[1] >= ext[0] * .99 && ext[1] >= ext[2] * .99 ? 1 : ext[0] >= ext[2] ? 0 : 2), ax = long === 1 ? [0, 1, 2] : long === 0 ? [1, 0, 2] : [0, 2, 1]; // the grain runs along the longest side
    m4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(rad(rx), rad(ry), rad(rz))), s3.set(sx, sy, sz)); m3.getNormalMatrix(m4); col.set(color);
    for (let i = 0; i < a.length; i += 3) {
      const P = [a[i], a[i + 1], a[i + 2]]; this.d.push(P[ax[0]] * S[ax[0]] * q + off[0], P[ax[1]] * S[ax[1]] * q + off[1], P[ax[2]] * S[ax[2]] * q + off[2], kind);
      v3.set(...P).applyMatrix4(m4); s3.set(nn[i], nn[i + 1], nn[i + 2]).applyMatrix3(m3).normalize(); this.p.push(v3.x, v3.y, v3.z); this.n.push(s3.x, s3.y, s3.z);
      A3.copy(col).multiplyScalar(f); this.tint?.(v3, s3, A3); this.c.push(A3.r, A3.g, A3.b);
    }
    g.dispose(); return this;
  }
  box(c, w, h, d, ...t) { const m = Math.min(w, h, d); return this.put(Math.max(w, h, d) < .035 || m < .009 ? new THREE.BoxGeometry(w, h, d) : bevel(w, h, d, Math.min(m * .28, .05)), c, ...t); }
  round(c, w, h, d, r, ...t) { return this.put(bevel(w, h, d, Math.min(r, w * .49, h * .49, d * .49)), c, ...t); }
  cyl(c, r1, r2, h, n, ...t) { const R = Math.max(r1, r2); return this.put(new THREE.CylinderGeometry(r1, r2, h, R < .02 ? Math.max(5, n) : R < .1 ? Math.max(10, n) : Math.max(16, n)), c, ...t); }
  cone(c, r, h, n, ...t) { return this.put(new THREE.ConeGeometry(r, h, n === 4 ? 4 : r < .03 ? 6 : Math.max(9, n)), c, ...t); }
  ring(c, R, r, ...t) { return this.put(new THREE.TorusGeometry(R, r, 7, 20), c, ...t); }
  ico(c, r, det, jit, ...t) { let g = new THREE.IcosahedronGeometry(r, r < .03 ? 1 : r < .12 ? Math.max(2, det) : 3); const a = g.attributes.position.array; if (jit) { const s = this.r() * 99; for (let i = 0; i < a.length; i += 3) { const f = 1 + (n3(a[i] / r * 1.4 + s, a[i + 1] / r * 1.4, a[i + 2] / r * 1.4) - .5) * jit * 4; a[i] *= f; a[i + 1] *= f; a[i + 2] *= f; } g = weld(g, 40); } return this.put(g, c, ...t); }
  // a body along an axis. rings: [x, y, z, radius 1, radius 2]. pw > 2 makes the section squarer
  tube(c, rings, { n = 14, sub = 3, axis = 'y', pw = 2, vary } = {}, ...t) {
    const l = spline(rings, sub), P = [], f = v => Math.sign(v) * Math.abs(v) ** (2 / pw);
    for (const [x, y, z, a, b] of [[...l[0].slice(0, 3), 1e-4, 1e-4], ...l, [...l.at(-1).slice(0, 3), 1e-4, 1e-4]]) for (let j = 0; j < n; j++) { const q = j / n * 6.28319, u = f(Math.cos(q)) * Math.max(a, 1e-4), v = f(Math.sin(q)) * Math.max(b, 1e-4); if (axis === 'y') P.push(x + u, y, z + v); else if (axis === 'z') P.push(x + u, y + v, z); else P.push(x, y + u, z + v); }
    const m = l.length + 2, at = i => l[Math.max(0, Math.min(l.length - 1, i - 1))], full = [...t]; while (full.length < 9) full.push(full.length < 6 ? 0 : 1); if (vary !== undefined) full.push(vary);
    return this.put(grid(P, m, n, true, at), c, ...full);
  }
  // a round pipe through points [x, y, z, radius]
  pipe(c, pts, { n = 8, sub = 4, vary } = {}, ...t) {
    const l = spline(pts, sub), P = [], T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(); let ref = null;
    const all = [[...l[0].slice(0, 3), 1e-4], ...l, [...l.at(-1).slice(0, 3), 1e-4]], at = i => l[Math.max(0, Math.min(l.length - 1, i - 1))];
    all.forEach((p, i) => { const a = at(i - 1), b = at(i + 1), A = i < 2 ? l[0] : a, B = i > l.length - 1 ? l.at(-1) : b, A2 = i > l.length - 1 ? l.at(-2) : A, B2 = i < 2 ? l[1] : B; T.set(B2[0] - A2[0], B2[1] - A2[1], B2[2] - A2[2]).normalize(); if (!ref) ref = Math.abs(T.y) < .9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); U.copy(ref).addScaledVector(T, -ref.dot(T)).normalize(); ref.copy(U); W.crossVectors(T, U); for (let j = 0; j < n; j++) { const q = j / n * 6.28319, u = Math.cos(q) * p[3], w = Math.sin(q) * p[3]; P.push(p[0] + U.x * u + W.x * w, p[1] + U.y * u + W.y * w, p[2] + U.z * u + W.z * w); } });
    const full = [...t]; while (full.length < 9) full.push(full.length < 6 ? 0 : 1); if (vary !== undefined) full.push(vary); return this.put(grid(P, all.length, n, true, at), c, ...full);
  }
  // any closed blob: f(direction) -> point, or null to leave a hole
  blob(c, det, f, crease = 70, ...t) {
    const g = new THREE.IcosahedronGeometry(1, det), a = g.attributes.position.array, P = [];
    for (let i = 0; i < a.length; i += 9) { const q = [0, 3, 6].map(j => f(a[i + j], a[i + j + 1], a[i + j + 2])); if (q.some(Boolean)) q.forEach((p, j) => P.push(...(p ?? f(a[i + j * 3], a[i + j * 3 + 1], a[i + j * 3 + 2], true)))); }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return this.put(weld(h, crease), c, ...t);
  }
  // chiselled stone: a lumpy ball with flat cuts
  rock(c, r, det, seed, x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1) {
    const R = rng(seed), cuts = Array.from({ length: 13 }, () => { const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u); return [q * Math.cos(a), u, q * Math.sin(a), .66 + R() * .24]; }), s = seed * 7.3;
    return this.blob(c, det, (a, b, d) => { let l = .86 + (n3(a * 1.5 + s, b * 1.5, d * 1.5) - .5) * .7; for (const [p, q, t, w] of cuts) { const k = a * p + b * q + d * t; if (k > .05) l = Math.min(l, w / k); } l = (l + (n3(a * 5 + s, b * 5, d * 5) - .5) * .09 + (n3(a * 11, b * 11 + s, d * 11) - .5) * .035) * r; return [a * l, b * l, d * l]; }, 34, x, y, z, 0, ry, 0, sx, sy, sz);
  }
  // a broken piece of bedrock: few, large, flat faces and sharp edges
  slab(c, det, seed, x, y, z, rx, ry, rz, sx, sy, sz, cuts = 10) {
    const R = rng(seed), l = Array.from({ length: cuts }, () => { const u = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - u * u); return [q * Math.cos(a), u, q * Math.sin(a), .5 + R() * .3]; }), s = seed * 3.7;
    return this.blob(c, det, (a, b, d) => { let m = .95 + (n3(a * 1.3 + s, b * 1.3, d * 1.3) - .5) * .3; for (const [p, q, t, w] of l) { const k = a * p + b * q + d * t; if (k > .05) m = Math.min(m, w / k); } m += (n3(a * 6 + s, b * 6, d * 6) - .5) * .05 + (n3(a * 14, b * 14 + s, d * 14) - .5) * .025; return [a * m, b * m, d * m]; }, 24, x, y, z, rx, ry, rz, sx, sy, sz);
  }
  // a crystal: a prism with a slanted point, standing on (x, y, z) and growing along d
  gem(c, r, h, n, x, y, z, d) {
    const P = [], R = this.r, o = R() * 6.28, f = Array.from({ length: n }, () => .82 + R() * .3), e = Array.from({ length: n }, () => .52 + R() * .22), tip = [(R() - .5) * r * .7, h, (R() - .5) * r * .7];
    const at = (i, up) => { i %= n; const a = o + i / n * 6.28319, q = r * f[i] * (up ? .86 : 1); return [Math.cos(a) * q, up ? h * e[i] : -h * .3, Math.sin(a) * q]; };
    for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1), A = at(i, 1), B = at(i + 1, 1); P.push(...a, ...A, ...b, ...b, ...A, ...B, ...A, ...tip, ...B); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return this.put(g, c, x, y, z, Math.atan2(d[2], d[1]) * 57.29578, 0, -Math.asin(Math.max(-1, Math.min(1, d[0]))) * 57.29578, 1, 1, 1, .14);
  }
  // where the surface made so far is met when you look from c along d: [point, normal]
  skin(c, d) {
    let best = -9, at = 0; const { p, n } = this; for (let i = 0; i < p.length; i += 3) { const x = p[i] - c[0], y = p[i + 1] - c[1], z = p[i + 2] - c[2], L = Math.hypot(x, y, z) || 1, k = (x * d[0] + y * d[1] + z * d[2]) / L + L * .05; if (k > best) { best = k; at = i; } }
    return [[p[at], p[at + 1], p[at + 2]], [n[at], n[at + 1], n[at + 2]]];
  }
  // loose triangles with their own colours and normals
  raw(P, C, N, kind = LEAF) { const q = SCALE[kind] * this.fine, o = this.r() * 9; for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(C[i], C[i + 1], C[i + 2]); this.d.push(P[i] * q + o, P[i + 1] * q, P[i + 2] * q + o, kind); } return this; }
  // A flat twig full of leaves. q: its four corners in turn, N: which way each of them catches the light, t: 0 round leaves, 1 needles, uv: the part of the picture [u0, v0, u1, v1]
  card(q, N, C, t = 0, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
    const U = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...q[i]); this.n.push(...N[i]); this.c.push(...C[i]); this.d.push((t + .006 + U[i][0] * .988) / 4, .006 + U[i][1] * .988, 0, CARD); } return this;
  }
  // A leaf or a branch that bends down, with a toothed edge. c0 at the rib, c1 at the tips
  frond(c0, c1, x, y, z, yaw, { len = 2, w = .5, lift = 30, droop = 80, n = 6, fold = .3, teeth = 1, round = .7 } = {}) {
    const rib = [[0, 0]], P = [], C = [], N = [], cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw)), f = .88 + this.r() * .24; let a = rad(lift), px = 0, py = 0;
    for (let i = 0; i < n; i++) { a -= rad(droop) / n; px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; rib.push([px, py]); }
    const W = i => w * Math.sin(Math.PI * Math.min(.96, (i + .55) / (n + .55))) ** round; A3.set(c0).multiplyScalar(f); B3.set(c1).multiplyScalar(f);
    const v = (u, h, s, t) => { P.push(x + u * cy + s * sy, y + h, z - u * sy + s * cy); C.push(A3.r + (B3.r - A3.r) * t, A3.g + (B3.g - A3.g) * t, A3.b + (B3.b - A3.b) * t); const nx = cy * .45 + Math.sign(s) * sy * .4, nz = -sy * .45 + Math.sign(s) * cy * .4, ny = .95, L = Math.hypot(nx, ny, nz); N.push(nx / L, ny / L, nz / L); };
    for (let i = 0; i < n; i++) { const [x0, y0] = rib[i], [x1, y1] = rib[i + 1], w0 = i ? W(i - .5) : W(0) * .4, w1 = W(i + .5), last = i === n - 1, e = teeth ? .45 : 0, tx = x1 + (x1 - x0) * e, ty = y1 + (y1 - y0) * e;
      for (const s of [-1, 1]) { v(x0, y0, 0, 0); v(x1, y1, 0, last ? 1 : .15); v(tx, ty - fold * w1, s * (last && !teeth ? w1 * .2 : w1), 1); const m = teeth ? .5 : 1; v(x0, y0, 0, 0); v(tx, ty - fold * w1, s * (last && !teeth ? w1 * .2 : w1), 1); v(x0 + (teeth ? (x1 - x0) * .1 : 0), y0 - fold * w0 * m, s * w0 * m, teeth ? .5 : 1); } }
    return this.raw(P, C, N);
  }
  // a finished skin. paint(x, y, z, normal, light) gives the colour of every point, s: how much it is enlarged
  take(g, paint, s = 1) {
    const { position: { array: P }, normal: { array: N }, color: { array: C }, dk: { array: D } } = g.attributes, c = new Float32Array(C.length); for (let i = 0; i < P.length; i += 3) c.set(paint ? paint(P[i], P[i + 1], P[i + 2], [N[i], N[i + 1], N[i + 2]], C[i + 1]) : [C[i], C[i + 1], C[i + 2]], i);
    for (const v of g.index.array) { for (let k = 0; k < 3; k++) { this.p.push(P[v * 3 + k] * s); this.n.push(N[v * 3 + k]); this.c.push(c[v * 3 + k]); } for (let k = 0; k < 4; k++) this.d.push(D[v * 4 + k]); } return this;
  }
  merge(b, move) { for (let i = 0; i < b.p.length; i += 3) { const q = move ? move(b.p[i], b.p[i + 1], b.p[i + 2]) : [b.p[i], b.p[i + 1], b.p[i + 2]], n = move ? move(b.n[i], b.n[i + 1], b.n[i + 2], true) : [b.n[i], b.n[i + 1], b.n[i + 2]]; this.p.push(...q); this.n.push(...n); } this.c = this.c.concat(b.c); this.d = this.d.concat(b.d); return this; }
  geo() {
    // Equal corners are kept once: the graphics chip then works out each of them once instead of six times
    const { p, n, c, d } = this, N = p.length / 3, F = new Float32Array(N * 13), U = new Uint32Array(F.buffer), I = new Uint32Array(N); let S = 64, m = 0; while (S < N * 2) S *= 2; const T = new Int32Array(S).fill(-1);
    for (let i = 0; i < N; i++) {
      const o = m * 13; for (let k = 0; k < 3; k++) { F[o + k] = Math.round(p[i * 3 + k] * 2e4) / 2e4 + 0; F[o + 3 + k] = Math.round(n[i * 3 + k] * 128) / 128 + 0; F[o + 6 + k] = Math.round(c[i * 3 + k] * 600) / 600 + 0; } for (let k = 0; k < 4; k++) F[o + 9 + k] = Math.round(d[i * 4 + k] * 2e3) / 2e3 + 0;
      let h = 0; for (let k = 0; k < 13; k++) h = Math.imul(h ^ U[o + k], 0x9E3779B1) ^ h >>> 15; h = (h ^ h >>> 13) & S - 1;
      for (;; h = h + 1 & S - 1) { const e = T[h]; if (e < 0) { T[h] = m; I[i] = m++; break; } let same = true; for (let k = 0, q = e * 13; k < 13; k++) if (U[q + k] !== U[o + k]) { same = false; break; } if (same) { I[i] = e; break; } }
    }
    const g = new THREE.BufferGeometry(); for (const [k, at, w] of [['position', 0, 3], ['normal', 3, 3], ['color', 6, 3], ['dk', 9, 4]]) { const A = new Float32Array(m * w); for (let i = 0; i < m; i++) for (let j = 0; j < w; j++) A[i * w + j] = F[i * 13 + at + j]; g.setAttribute(k, new THREE.BufferAttribute(A, w)); } g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(I) : I, 1));
    g.computeBoundingSphere(); return g;
  }
}
const cache = new Map(); export const once = (k, f) => cache.get(k) ?? cache.set(k, f()).get(k);
