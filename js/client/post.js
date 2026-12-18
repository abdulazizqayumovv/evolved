// What happens to the picture after the island is drawn: shade in the corners, reflections on the water and rays of the
// sun, then all pictures of the last moments are laid over each other. Every one is taken a hair's breadth aside, so the
// edges of every blade of grass become soft, and a picture drawn with fewer dots still fills the screen sharply.
// At the end a glow around bright things, and the colours of a film.
import * as THREE from 'three';
import { DET, TIME, SPIN } from './build.js';

const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
const flat = new THREE.Camera(), VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader, o = {}) => { const s = new THREE.Scene(), m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: '#undef texture2D\n#define texture2D(t, u) textureLod(t, u, 0.)\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...o })); m.frustumCulled = false; s.add(m); return { s, u: uniforms, m }; };

// How a film sees light: bright things fade to white softly, strong colours lose a little of their force (after AgX)
export const FILM = `vec3 film(vec3 c) { c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * max(c, vec3(0.)); c = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859) * c;
    c = clamp((log2(max(c, vec3(1e-10))) + 12.47393) / 16.5, 0., 1.); vec3 a = c * c, b = a * a; c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
    float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, vec3(0.)), vec3(1.02)); c = l + (c - l) * 1.3; c = max(c, vec3(0.));
    c = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405) * c; c = pow(max(c, vec3(0.)), vec3(2.2)); return clamp(mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c, 0., 1.); }\n`;

const SEE = `uniform sampler2D tCol, tDep; uniform mat4 uInv, uVP; uniform vec3 uEye; uniform vec2 uPx; uniform float uSpin; varying vec2 vUv;
  vec3 spot(vec2 uv, float z) { vec4 p = uInv * vec4(vec3(uv, z) * 2. - 1., 1.); return p.xyz / p.w; }
  float dice() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSpin * 5.588238, vec2(.06711056, .00583715)))); }\n`;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const STEPS = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5]);

export class Post {
  constructor(r) {
    this.r = r; const half = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o }), v = x => ({ value: x });
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.ao = half({ type: THREE.UnsignedByteType }); this.lit = half({ depthBuffer: true }); this.old = [half(), half()]; this.a = half(); this.b = half(); this.c = half(); this.d = half(); this.ray = half(); this.size = new THREE.Vector2(); this.n = 0; this.out = 1; this.cut = true; this.was = new THREE.Matrix4(); this.spot = new THREE.Vector3();
    const all = this.all = { tCol: v(this.main.texture), tDep: v(this.main.depthTexture), uInv: v(new THREE.Matrix4()), uVP: v(new THREE.Matrix4()), uEye: v(new THREE.Vector3()), uPx: v(new THREE.Vector2()), uSpin: v(0) };
    // how much of the sky each place can see: eight looks around it. Green: short shadows right where things touch
    this.pAo = pass({ ...all, uFocal: v(1), uLin: v(new THREE.Vector2()), uTan: v(new THREE.Vector2()), uSunV: v(new THREE.Vector3()), uShade: v(0) }, SEE + `uniform float uFocal, uShade; uniform vec2 uLin, uTan; uniform vec3 uSunV; float lin(vec2 uv) { return uLin.y / (uLin.x - texture2D(tDep, uv).r); } vec3 at(vec2 uv) { return vec3((uv * 2. - 1.) * uTan, -1.) * lin(uv); }
      void main() { float z = texture2D(tDep, vUv).r; if (z >= .99999) { gl_FragColor = vec4(1.); return; } vec3 p = at(vUv), dx, dy;
        { vec3 r = at(vUv + vec2(uPx.x, 0.)) - p, l = p - at(vUv - vec2(uPx.x, 0.)), u = at(vUv + vec2(0., uPx.y)) - p, d = p - at(vUv - vec2(0., uPx.y)); dx = dot(r, r) < dot(l, l) ? r : l; dy = dot(u, u) < dot(d, d) ? u : d; }
        vec3 n = normalize(cross(dx, dy)); float s = 0., far = -p.z, R = .62 + far * .014, rad = clamp(R * uFocal / far, .004, .14), sum = 0., a = dice() * 6.283, j = fract(dice() * 7.31);
        for (int i = 0; i < 8; i++) { float f = float(i); vec2 o = vec2(cos(a + f * 2.4), sin(a + f * 2.4)) * rad * sqrt((f + j + .1) / 8.); o.x *= uPx.x / uPx.y; vec2 q = vUv + o; vec3 d = at(q) - p; float l = length(d); sum += max(0., dot(n, d) / (l + .001) - .1) * smoothstep(R * 2.2, R * .6, l); }
        if (uShade > 0. && far < 30.) { float st = .014 + far * .006, t = st * (dice() + .25); for (int i = 0; i < 8; i++) { vec3 q = p + uSunV * t; float g = -q.z - lin(q.xy / (-q.z * uTan) * .5 + .5); if (g > .004 + far * .0016 && g < .09 + far * .012) { s = uShade * smoothstep(30., 20., far); break; } t += st; } }
        gl_FragColor = vec4(1. - clamp(sum / 8. * 2.2, 0., .86) * smoothstep(110., 50., far), 1. - s, 1., 1.); }`);
    // the open sky, smeared away from the sun: what stands in between leaves its shade in the air
    this.pRay = pass({ ...all, uSun: v(new THREE.Vector3()) }, SEE + 'uniform vec3 uSun; void main() { vec2 d = (uSun.xy - vUv) / 16., p = vUv + d * dice(); float s = 0., w = 1.; for (int i = 0; i < 16; i++) { vec2 e = abs(p - .5); float in1 = smoothstep(.52, .46, max(e.x, e.y)); s += step(.99999, texture2D(tDep, p).r) * w * in1; w *= .915; p += d; } float l = length((uSun.xy - vUv) * vec2(uPx.y / uPx.x, 1.)); s = s / 16. * uSun.z * smoothstep(1., .0, l) * .9; gl_FragColor = vec4(s * s * 1.6); }');
    // light put together: corners, short shadows right where things touch, the shore seen again in the water, rays
    this.pLit = pass({ ...all, tAo: v(this.ao.texture), tRay: v(this.ray.texture), uDet: DET, uT: TIME, uLight: v(new THREE.Color()), uAoPx: v(new THREE.Vector2()), uAo: v(1), uFire: v(Array.from({ length: 8 }, () => new THREE.Vector4())), uFires: v(0), uGlow: v(1), uSeen: v(1) }, SEE + `uniform sampler2D tAo, tRay, uDet; uniform vec4 uFire[8]; uniform int uFires; uniform float uGlow, uSeen;
      vec3 fires(vec3 p, float far) { // how much the fires near by light this spot
        vec3 a = spot(vUv + vec2(uPx.x, 0.), texture2D(tDep, vUv + vec2(uPx.x, 0.)).r) - p, b = p - spot(vUv - vec2(uPx.x, 0.), texture2D(tDep, vUv - vec2(uPx.x, 0.)).r), d = spot(vUv + vec2(0., uPx.y), texture2D(tDep, vUv + vec2(0., uPx.y)).r) - p, e = p - spot(vUv - vec2(0., uPx.y), texture2D(tDep, vUv - vec2(0., uPx.y)).r);
        vec3 n = normalize(cross(dot(a, a) < dot(b, b) ? a : b, dot(d, d) < dot(e, e) ? d : e)); float s = 0.;
        for (int i = 0; i < uFires; i++) { vec3 l = uFire[i].xyz - p; float r = length(l), k = abs(uFire[i].w); if (r > 13.) continue; l /= r; float w = 1. - r * r / 169., f = k * w * w * 3.4 / (.7 + r * r * .55) * smoothstep(.1, .34, r) * (.12 + .88 * smoothstep(-.15, .9, dot(n, l)));
          if (i < 4 && uFire[i].w > 0. && f > .02) { float st = min(r, 5.) / 9., t = st * (.3 + .7 * dice()); for (int j = 0; j < 8; j++) { if (t > r - .25) break; vec4 q = uVP * vec4(p + n * .03 + l * t, 1.); if (q.w > .1) { vec2 u = q.xy / q.w * .5 + .5; if (abs(u.x - .5) < .5 && abs(u.y - .5) < .5) { float g = length(p + l * t - uEye) - length(spot(u, texture2D(tDep, u).r) - uEye); if (g > .06 && g < .9) { f *= .12; break; } } } t += st; } } // something stands between
          s += f; } return vec3(1., .45, .14) * s * 1.35; } uniform float uT, uAo; uniform vec3 uLight; uniform vec2 uAoPx;
      float ripple(vec2 p) { return texture2D(uDet, p * .11 + vec2(uT * .02, uT * .013)).a + .5 * texture2D(uDet, p * .37 - vec2(uT * .03, uT * .021)).a; }
      void main() {
        float z = texture2D(tDep, vUv).r; vec3 c = texture2D(tCol, vUv).rgb, p = spot(vUv, z), v = p - uEye; float far = length(v); v /= far;
        bool water = uEye.y > 0. && v.y < -.0005 && p.y < -.02; float tw = water ? -uEye.y / v.y : 1e9;
        if (!water && z < .99999 && uAo > 0.) { vec2 os = vec2(0.); for (int i = 0; i < 4; i++) os += texture2D(tAo, vUv + (vec2(i & 1, i >> 1) - .5) * 1.6 * uAoPx).rg; os *= .25; float o = os.r; c *= os.g; float l = dot(c, vec3(.3, .59, .11)); o = mix(1., o, .55); o = mix(o, sqrt(o), smoothstep(.12, .7, l)); c *= mix(vec3(o), vec3(1.), .04) * mix(vec3(1.), vec3(1.05, 1., .95), (1. - o) * .5); }
        if (uFires > 0 && z < .99999 && far < 70.) { vec3 f = fires(p, far); float l = dot(c, vec3(.3, .59, .11)); c += mix(c, vec3(l), .25) * f * uGlow / (1. + l * uGlow * .9) * smoothstep(.95, .4, l * uSeen); }
        if (water && tw < 260. && uAo > 0.) { // the ray is followed over the picture
          vec3 w = uEye + v * tw; float e = .16, h = ripple(w.xz), soft = .05 * smoothstep(0., 30., tw) + .03; vec3 n = normalize(vec3((h - ripple(w.xz + vec2(e, 0.))) * soft / e, 1., (h - ripple(w.xz + vec2(0., e))) * soft / e)), r = reflect(v, n); r.y = abs(r.y) + .004; r = normalize(r);
          float t = (.35 + tw * .012) * (.6 + .8 * dice()), st = t, hit = 0.; vec3 col = vec3(0.); for (int i = 0; i < 22; i++) { vec3 q = w + r * t; vec4 s = uVP * vec4(q, 1.); if (s.w < .1) break; vec2 uv = s.xy / s.w * .5 + .5; if (uv.x < 0. || uv.x > 1. || uv.y > 1. || uv.y < 0.) break; float dz = texture2D(tDep, uv).r; vec3 o = spot(uv, dz); float gap = distance(q, uEye) - distance(o, uEye);
            if (gap > 0. && gap < st * 1.6 + .6 && dz < .99999 && o.y > -.05) { col = texture2D(tCol, uv).rgb; vec2 b = abs(uv - .5); hit = smoothstep(.5, .4, max(b.x, b.y)); break; } st = .3 + t * .23; t += st; }
          float fr = .02 + .98 * pow(1. - max(0., -v.y), 5.), deep = smoothstep(.05, .7, (far - tw) * -v.y); c = mix(c, col * .92, hit * clamp(fr * 1.1, 0., .95) * deep * smoothstep(260., 160., tw));
        }
        c += uLight * texture2D(tRay, vUv).r; gl_FragColor = vec4(min(c, vec3(60.)), 0.); }`);
    // the pictures of the last moments: where was this spot before? What cannot be true any more is cut off
    this.pAge = pass({ tIn: v(this.lit.texture), tDep: all.tDep, tOld: v(null), uBack: v(new THREE.Matrix4()), uWas: v(new THREE.Matrix4()), uIn: v(new THREE.Vector2()), uOut: v(new THREE.Vector2()), uJit: v(new THREE.Vector2()), uCut: v(1) }, `uniform sampler2D tIn, tDep, tOld; uniform mat4 uBack, uWas; uniform vec2 uIn, uOut, uJit; uniform float uCut; varying vec2 vUv;
      vec3 Y(vec3 c) { c = max(c, vec3(0.)); c /= 1. + max(c.r, max(c.g, c.b)); return vec3(dot(c, vec3(.25, .5, .25)), dot(c, vec3(.5, 0., -.5)), dot(c, vec3(-.25, .5, -.25))); }
      vec3 B(vec3 c) { float t = c.x - c.z; vec3 q = max(vec3(t + c.y, c.x + c.z, t - c.y), vec3(0.)); return q / max(.012, 1. - max(q.r, max(q.g, q.b))); }
      vec3 old(vec2 uv) { vec2 p = uv * uOut, c = floor(p - .5) + .5, f = p - c, f2 = f * f, f3 = f2 * f, a = -.5 * f3 + f2 - .5 * f, b = 1.5 * f3 - 2.5 * f2 + 1., d = -1.5 * f3 + 2. * f2 + .5 * f, e = .5 * f3 - .5 * f2, m = b + d, q = (c + d / m) / uOut, l = (c - 1.) / uOut, h = (c + 2.) / uOut; // nine looks in five
        vec4 s = vec4(texture2D(tOld, vec2(q.x, l.y)).rgb, 1.) * m.x * a.y + vec4(texture2D(tOld, vec2(l.x, q.y)).rgb, 1.) * a.x * m.y + vec4(texture2D(tOld, q).rgb, 1.) * m.x * m.y + vec4(texture2D(tOld, vec2(h.x, q.y)).rgb, 1.) * e.x * m.y + vec4(texture2D(tOld, vec2(q.x, h.y)).rgb, 1.) * m.x * e.y; return s.rgb / s.w; }
      void main() {
        vec2 p = vUv * uIn; ivec2 b = ivec2(floor(p + uJit)), top = ivec2(uIn) - 1; vec3 sum = vec3(0.), m1 = vec3(0.), m2 = vec3(0.), lo = vec3(9.), hi = vec3(-9.); float ws = 0., best = 0., z = 1., hand = 0.; vec2 sc = uOut / uIn;
        for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = b + ivec2(x, y), k = clamp(q, ivec2(0), top); vec4 s = texelFetch(tIn, k, 0); vec3 c = Y(s.rgb); vec2 d = (vec2(q) + .5 - uJit - p) * mix(vec2(1.), sc, .75); float w = exp(-dot(d, d) * 2.1); sum += c * w; ws += w; best = max(best, w); m1 += c; m2 += c * c; lo = min(lo, c); hi = max(hi, c); hand = max(hand, s.a); if (x * x == y * y) z = min(z, texelFetch(tDep, k, 0).r); }
        vec3 now = sum / ws; m1 /= 9.; vec3 sd = sqrt(max(vec3(0.), m2 / 9. - m1 * m1)); vec2 uv = vUv; if (hand < .5) { vec4 w = uBack * vec4(vec3(vUv, z) * 2. - 1., 1.), o = uWas * w; uv = o.xy / o.w * .5 + .5; }
        float a = 1.; vec3 h = now; if (uCut < .5 && uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.) { h = Y(old(uv)); float run = length((uv - vUv) * uOut); vec3 e = sd * mix(1.45, 1., clamp(run * .12, 0., 1.)), A = max(lo, m1 - e), C = min(hi, m1 + e), mid = (A + C) * .5, r = h - mid, q = abs(r) / max((C - A) * .5, vec3(.0016)); float k = max(q.x, max(q.y, q.z)); if (k > 1.) h = mid + r / k; a = mix(.075, .16, clamp(run * .08, 0., 1.)) * mix(1., best, .6); a = mix(a, .3, hand * .5); }
        gl_FragColor = vec4(min(B(mix(h, now, a)), vec3(60.)), 1.); }`);
    // only what is brighter than paper
    this.pBright = pass({ tA: v(null), uPx: v(new THREE.Vector2()) }, 'uniform sampler2D tA; uniform vec2 uPx; varying vec2 vUv; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec3 q = min(texture2D(tA, vUv + (vec2(i & 1, i >> 1) - .5) * uPx * 2.).rgb, vec3(9.)); float m = max(q.r, max(q.g, q.b)); c += q * (.045 + smoothstep(.9, 2.6, m)) / (1. + m * .12); } gl_FragColor = vec4(c * .25, 1.); }');
    this.pBlur = pass({ tA: v(null), uD: v(new THREE.Vector2()) }, 'uniform sampler2D tA; uniform vec2 uD; varying vec2 vUv; void main() { vec3 c = texture2D(tA, vUv).rgb * .2; for (int i = 1; i < 5; i++) { float f = float(i), w = exp(-f * f * .1) * .155; c += (texture2D(tA, vUv + uD * (f * 1.7)).rgb + texture2D(tA, vUv - uD * (f * 1.7)).rgb) * w; } gl_FragColor = vec4(c, 1.); }');
    this.pEnd = pass({ tA: v(null), tGlow: v(this.a.texture), tWide: v(this.c.texture), uPx: v(new THREE.Vector2()), uT: TIME, uExp: v(1), uSharp: v(.3), uNite: v(0) }, FILM + `uniform sampler2D tA, tGlow, tWide; uniform vec2 uPx; uniform float uT, uExp, uSharp, uNite; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tA, vUv).rgb, n = texture2D(tA, vUv + vec2(0., uPx.y)).rgb, s = texture2D(tA, vUv - vec2(0., uPx.y)).rgb, e = texture2D(tA, vUv + vec2(uPx.x, 0.)).rgb, w = texture2D(tA, vUv - vec2(uPx.x, 0.)).rgb, lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
        c = clamp(c + (c * 4. - n - s - e - w) * uSharp * .25 / (1. + (hi - lo) * 1.4 / (hi + .05)), lo * .86, hi * 1.1); c += texture2D(tGlow, vUv).rgb * .05 + texture2D(tWide, vUv).rgb * .035;
        float l = dot(c, vec3(.2, .7, .1)); c = mix(c, l * vec3(.72, .9, 1.25), uNite * .42 * smoothstep(.25, .0, l)); // in the dark the eye sees hardly any colour
        c = film(c * uExp); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .06; c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uT) * 43758.5) - .5) / 255.; gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`);
  }
  fit(scale) { // scale: how many dots are drawn for every dot of the screen, along one side
    const s = this.r.getDrawingBufferSize(this.size), W = s.x, H = s.y, w = Math.max(4, Math.round(W * scale)), h = Math.max(4, Math.round(H * scale)); if (this.main.width === w && this.main.height === h && this.old[0].width === W && this.old[0].height === H) return; this.cut = true;
    this.main.setSize(w, h); this.lit.setSize(w, h); const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.ao.setSize(a, b); this.ray.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); for (const t of this.old) t.setSize(W, H); for (const t of [this.a, this.b]) t.setSize(Math.max(1, W >> 2), Math.max(1, H >> 2)); for (const t of [this.c, this.d]) t.setSize(Math.max(1, W >> 4), Math.max(1, H >> 4));
    this.all.uPx.value.set(1 / w, 1 / h); this.pLit.u.uAoPx.value.set(1 / a, 1 / b); this.pAge.u.uIn.value.set(w, h); this.pAge.u.uOut.value.set(W, H); this.pBright.u.uPx.value.set(1 / W, 1 / H); this.pEnd.u.uPx.value.set(1 / W, 1 / H);
  }
  render(view, hands) {
    const r = this.r, cam = view.cam, A = this.all; this.fit(view.scale ?? 1); const { width: w, height: h } = this.main, n = this.n++, [jx, jy] = STEPS[n % 16], draw = (p, to) => { r.setRenderTarget(to); r.render(p.s, flat); }, full = view.high && !(view.few > 0);
    cam.updateMatrixWorld(); if (this.spot.distanceTo(cam.position) > 6) this.cut = true; this.spot.copy(cam.position); const P = cam.projectionMatrix.elements, VP = this.vp ??= new THREE.Matrix4(); VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.pAge.u.uBack.value.copy(VP).invert();
    const shift = (c, k) => { const e = c.projectionMatrix.elements; e[8] += k * -2 * jx / w; e[9] += k * -2 * jy / h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }; shift(cam, 1); SPIN.value = n % 32;
    r.setRenderTarget(this.main); r.clear(); r.render(view.s, cam);
    A.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); A.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); A.uEye.value.copy(cam.position); A.uSpin.value = n % 32; this.pAo.u.uFocal.value = P[5] * .5; this.pAo.u.uLin.value.set(cam.far / (cam.far - cam.near), cam.far * cam.near / (cam.far - cam.near)); this.pAo.u.uTan.value.set(1 / P[0], 1 / P[5]); this.pAo.u.uSunV.value.copy(view.sd).transformDirection(cam.matrixWorldInverse); this.pAo.u.uShade.value = full && !view.under ? .25 * (1 - (view.gloom ?? 0)) * (view.night > .5 ? .5 : 1) : 0; if (this.pLit.u.uAo.value = full ? 1 : 0) draw(this.pAo, this.ao);
    const s = this.pRay.u.uSun.value.copy(view.sd).multiplyScalar(500).add(cam.position).applyMatrix4(cam.matrixWorldInverse), front = -s.z / 500; s.applyMatrix4(cam.projectionMatrix); s.set(s.x * .5 + .5, s.y * .5 + .5, front > .05 && !view.under ? Math.min(1, front ** 3 * 1.5) : 0); const rays = s.z && full; if (rays) draw(this.pRay, this.ray); shift(cam, -1);
    this.pLit.u.uLight.value.copy(view.sun.color).multiplyScalar((rays ? 1 : 0) * view.sun.intensity * .02 * (1 - (view.gloom ?? 0) * .9) * (view.night > .5 ? .35 : 1)); { const l = view.burning ?? [], U = this.pLit.u; U.uFires.value = l.length; l.forEach((f, i) => U.uFire.value[i].set(f[0], f[1], f[2], f[4] < 0 ? -f[3] : f[3])); U.uGlow.value = view.glow ?? 1; U.uSeen.value = (view.exposure ?? 1) * (view.light2 ?? 1); } draw(this.pLit, this.lit);
    if (hands) { shift(view.vcam, 1); r.clearDepth(); r.render(view.vs, view.vcam); shift(view.vcam, -1); } // the hands lie on top of everything; alpha 1 tells them from the land
    const a = this.old[n & 1], b = this.old[1 - (n & 1)], G = this.pAge.u; G.tOld.value = b.texture; G.uWas.value.copy(this.was); G.uJit.value.set(jx, jy); G.uCut.value = this.cut ? 1 : 0; this.cut = false; draw(this.pAge, a); this.was.copy(VP);
    const blur = (x, y, k) => { this.pBlur.u.tA.value = x.texture; this.pBlur.u.uD.value.set(k / x.width, 0); draw(this.pBlur, y); this.pBlur.u.tA.value = y.texture; this.pBlur.u.uD.value.set(0, k / x.height); draw(this.pBlur, x); }; this.pBright.u.tA.value = a.texture; draw(this.pBright, this.a); blur(this.a, this.b, 1); this.pBlur.u.tA.value = this.a.texture; this.pBlur.u.uD.value.set(.9 / this.a.width, 0); draw(this.pBlur, this.c); blur(this.c, this.d, 1);
    this.pEnd.u.tA.value = a.texture; this.pEnd.u.uExp.value = (view.exposure ?? 1) * (view.light2 ?? 1); this.pEnd.u.uNite.value = view.night ?? 0; draw(this.pEnd, null);
  }
}
