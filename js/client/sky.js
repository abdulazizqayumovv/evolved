// The sky as it really works: sunlight scattered by air, haze and ozone, and clouds with a body that the sun shines into.
// The colours of the air are kept in a small picture that follows the sun. The clouds are painted bit by bit, a small
// patch in every frame, into a round picture of the whole sky, so they cost next to nothing.
import * as THREE from 'three';
import { DET, TIME } from './build.js';
import { cloudNoise } from './bake.js';

// Air, per metre: what molecules and dust scatter, what dust and ozone swallow
const RAY = [5.802e-6, 13.558e-6, 33.1e-6], MIE = 8.5e-6, MIX = 9.4e-6, OZO = [.65e-6, 1.881e-6, .085e-6], RG = 6360e3, RT = 6460e3;
export const SUN = 5.6; // the strength of the sun above the air
const AIR = `const vec3 RAY = vec3(5.802e-6, 13.558e-6, 33.1e-6), OZO = vec3(.65e-6, 1.881e-6, .085e-6); const float MIE = 8.5e-6, MIX = 9.4e-6, RG = 6360e3, RT = 6460e3;
  vec3 thick(float h) { return vec3(exp(-h / 8000.), exp(-h / 1200.), max(0., 1. - abs(h - 25000.) / 15000.)); }
  float out1(vec3 p, vec3 d, float r) { float b = dot(p, d), c = dot(p, p) - r * r; return -b + sqrt(max(0., b * b - c)); }
  vec3 through(vec3 p, vec3 d) { float l = out1(p, d, RT) / 8.; vec3 t = vec3(0.); for (int i = 0; i < 8; i++) { vec3 q = p + d * l * (float(i) + .5); t += thick(length(q) - RG) * l; } float b = dot(p, d); float low = b < 0. ? sqrt(max(0., dot(p, p) - b * b)) - RG : 1e4; return exp(-(RAY * t.x + MIX * t.y + OZO * t.z)) * smoothstep(-9e3, 3e3, low); }`;

// The same in numbers, for the light that falls on the land: what comes from direction d when the sun stands at s
const thick = h => [Math.exp(-h / 8000), Math.exp(-h / 1200), Math.max(0, 1 - Math.abs(h - 25000) / 15000)];
const edge = (p, d, r) => { const b = p[0] * d[0] + p[1] * d[1] + p[2] * d[2], c = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - r * r; return -b + Math.sqrt(Math.max(0, b * b - c)); };
const fall = t => RAY.map((r, i) => Math.exp(-(r * t[0] + MIX * t[1] + OZO[i] * t[2])));
function column(p, d, n = 6) { const l = edge(p, d, RT) / n, t = [0, 0, 0]; for (let i = 0; i < n; i++) { const a = l * (i + .5), h = Math.hypot(p[0] + d[0] * a, p[1] + d[1] * a, p[2] + d[2] * a) - RG; thick(h).forEach((v, k) => { t[k] += v * l; }); } return t; }
export function through(d) { const y = Math.max(d[1], -.02), l = Math.hypot(d[0], y, d[2]); return fall(column([0, RG + 30, 0], [d[0] / l, y / l, d[2] / l], 14)).map(v => v * Math.min(1, Math.max(0, (d[1] + .05) / .07))); }
export function air(d, s) {
  const p0 = [0, RG + 30, 0], L = edge(p0, d, RT), N = 12, mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], pr = .0597 * (1 + mu * mu), g = .78, pm = .1194 * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5), T = [0, 0, 0], o = [0, 0, 0]; let was = 0;
  for (let i = 0; i < N; i++) { const a = L * ((i + 1) / N) ** 2, dt = a - was, m = was + dt * .5; was = a; const p = [d[0] * m, p0[1] + d[1] * m, d[2] * m], R = Math.hypot(...p), k = thick(R - RG), b = (p[0] * s[0] + p[1] * s[1] + p[2] * s[2]) / R, low = b < 0 ? R * Math.sqrt(1 - b * b) - RG : 1e4, lit = Math.min(1, Math.max(0, (low + 9e3) / 12e3)), sl = lit ? fall(column(p, s)).map(v => v * lit) : [0, 0, 0]; k.forEach((v, j) => { T[j] += v * dt * .5; }); const v = fall(T); k.forEach((q, j) => { T[j] += q * dt * .5; });
    for (let j = 0; j < 3; j++) { const r = RAY[j] * k[0], e = MIE * k[1], ms = (r + e) * .13 * Math.max(0, .25 + b * .75); o[j] += v[j] * (sl[j] * (r * pr + e * pm) + ms * (.5 + .5 * sl[j])) * dt; } }
  return o.map(v => v * SUN);
}

// What every shader that shows the sky needs to know. see(d): the sky in direction d, without the disc of the sun
export const SKY = { uAir: { value: null }, uC1: { value: null }, uC2: { value: null }, uCk: { value: 0 }, uMv: { value: new THREE.Vector4() }, uNite: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] }, uDay: { value: 1 }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uGrey: { value: new THREE.Color() }, uWet: { value: 0 }, uSunD: { value: new THREE.Vector3(0, 1, 0) } };
export const SEE = `uniform sampler2D uAir, uC1, uC2; uniform float uCk, uDay, uWet; uniform vec4 uMv; uniform vec3 uNite[3]; uniform vec3 uSunC, uAmb, uGrey, uSunD;
  vec3 bare(vec3 d) { float y = max(d.y, 0.); vec3 n = mix(mix(uNite[0], uNite[1], smoothstep(0., .26, y)), uNite[2], smoothstep(.14, .85, y)); return textureLod(uAir, vec2(atan(d.z, d.x) / 6.28318, sqrt(asin(min(1., y)) / 1.5708) * .98 + .01), 0.).rgb + n; }
  vec4 puffs(sampler2D t, vec3 d, vec2 mv) { float k = 2600. / (d.y + .035); vec3 q = normalize(vec3(d.x * k + mv.x, (d.y + .035) * k, d.z * k + mv.y)); q.y = max(0., q.y - .035); q = normalize(q); return textureLod(t, q.xz / (1. + q.y) * .5 + .5, 0.); }
  vec4 clouds(vec3 d) { return mix(puffs(uC1, d, uMv.xy), puffs(uC2, d, uMv.zw), uCk); }
  vec3 see(vec3 d) { vec3 c = bare(d); if (d.y > .004) { vec4 q = clouds(d); float k = smoothstep(.004, .05, d.y); vec3 cl = uSunC * q.r + uAmb * q.g; c = mix(c, c * q.a + mix(cl, c * (1. - q.a), q.b), k); } if (uWet > .001) { vec2 p = d.xz / (max(d.y, 0.) + .22); float a = textureLod(uDet, p * .045 + vec2(uT * .003, uT * .0012), 0.).a, b = textureLod(uDet, p * .16 + vec2(uT * .006, -uT * .002), 0.).a; c = mix(c, uGrey * (.66 + .42 * a + .22 * b) * mix(1.1, .9, smoothstep(0., .5, d.y)), uWet * .95); } return c; }\n`;

const SIZE = 1280, SPLIT = 20; // the round picture of the clouds, and in how many rows and columns of patches it is painted
export class Sky {
  constructor(r) {
    this.r = r; const v = x => ({ value: x }), full = new THREE.BufferGeometry(); full.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.cam = new THREE.Camera();
    const pass = (uniforms, fragmentShader) => { const s = new THREE.Scene(), m = new THREE.Mesh(full, new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false, depthWrite: false, toneMapped: false })); m.frustumCulled = false; s.add(m); return { s, u: uniforms }; };
    const half = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.lut = half(192, 96); this.lut.texture.wrapS = THREE.RepeatWrapping; SKY.uAir.value = this.lut.texture;
    this.pAir = pass({ uSun: v(new THREE.Vector3(0, 1, 0)) }, AIR + `uniform vec3 uSun; varying vec2 vUv; void main() { float a = vUv.x * 6.28318, e = max(0., (vUv.y - .01) / .98); e = e * e * 1.5708; vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)), p = vec3(0., RG + 30., 0.), o = vec3(0.), T = vec3(0.);
      float L = out1(p, d, RT), mu = dot(d, uSun), g = .78, pr = .0597 * (1. + mu * mu), pm = .1194 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5)), was = 0.;
      for (int i = 0; i < 24; i++) { float f = (float(i) + 1.) / 24., at = L * f * f, dt = at - was; vec3 q = p + d * (was + dt * .5); was = at; float r = length(q); vec3 k = thick(r - RG); T += k * dt * .5; vec3 v = exp(-(RAY * T.x + MIX * T.y + OZO * T.z)); T += k * dt * .5; float b = dot(q, uSun) / r; vec3 w = through(q, uSun);
        o += v * (w * (RAY * k.x * pr + MIE * k.y * pm) + (RAY * k.x + MIE * k.y) * .13 * max(0., .25 + b * .75) * (.5 + .5 * w)) * dt; } gl_FragColor = vec4(o * ${SUN.toFixed(2)}, 1.); }`);
    this.discs = [0, 1, 2].map(() => { const t = half(SIZE, SIZE); t.scissorTest = true; return t; }); this.at = [{ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 0, z: 0 }]; this.i = 2; this.n = 0; this.fade = 1; this.vol = cloudNoise(); this.wind = new THREE.Vector2(9200, 3600); this.full = 0; this.cover = .47;
    // A walk through the clouds: 1.3 to 3 km up. red = sunlight that reaches the eye, green = light of the sky, blue = lost in the haze, alpha = what shines through
    this.pCloud = pass({ uVol: v(this.vol), uSun: v(new THREE.Vector3(0, 1, 0)), uWind: v(new THREE.Vector2()), uCover: v(.5), uRot: v(0) }, `precision highp sampler3D; uniform sampler3D uVol; uniform vec3 uSun; uniform vec2 uWind; uniform float uCover, uRot; varying vec2 vUv; const float LO = 1300., HI = 3000., RP = 2600e3;
      float body(vec3 p, float f, float big, bool fine) { vec3 q = vec3(p.x + uWind.x, p.y * 1.15, p.z + uWind.y); float c = clamp(uCover + (big - .52) * 1.15, 0., 1.), b = texture(uVol, q / 6200.).r, k = smoothstep(0., .2, f - max(0., .72 - b) * .42) * smoothstep(1., .25 + .5 * big, f); float d = (b * .86 + .14 * k - (1. - c * k)) / max(.08, c) - .9 * smoothstep(.42, .12, c); if (d <= 0.) return 0.;
        if (fine) { float w = texture(uVol, q / 1150. + .37).g * .65 + texture(uVol, q / 420.).g * .35; w = mix(1. - w, w, smoothstep(.1, .5, f)); d -= w * mix(.62, .42, smoothstep(.0, .25, f)) * (1. - smoothstep(0., .75, d)); } d = clamp(d * 1.8, 0., 1.); return d * sqrt(d); } // thin cloud lets the sky through
      float hg(float m, float g) { return (1. - g * g) / (12.566 * pow(1. + g * g - 2. * g * m, 1.5)); }
      float up(float s, float h) { return sqrt(RP * RP * s * s + 2. * RP * h + h * h) - RP * s; }
      void main() { vec2 p = vUv * 2. - 1.; float r2 = dot(p, p); if (r2 > 1.03) { gl_FragColor = vec4(0., 0., 1., 1.); return; } float y = max(.0005, (1. - r2) / (1. + r2)); vec3 d = normalize(vec3(p * (1. + y), y)).xzy;
        float a = up(d.y, LO), b = min(up(d.y, HI), a + 9000.), T = 1., sun = 0., amb = 0., far = 0., sum = 0.; const float N = 40.; float st = (b - a) / N, t = a + st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uRot), mu = dot(d, uSun); if (a > 60000.) { gl_FragColor = vec4(0., 0., 1., 1.); return; }
        for (float i = 0.; i < N; i++) { vec3 q = d * t; float f = (length(q + vec3(0., RP, 0.)) - RP - LO) / (HI - LO), big = texture(uVol, vec3((q.xz + uWind) / 23000., .31)).r, k = uCover + (big - .52) * 1.15 > .12 ? body(q, f, big, true) : 0.; if (k > .004) {
            float tau = 0., sl = 80.; vec3 s = q; for (int j = 0; j < 4; j++) { s += uSun * sl; float g = (length(s + vec3(0., RP, 0.)) - RP - LO) / (HI - LO); if (g > 1.) break; tau += body(s, g, big, j < 1) * sl; sl *= 2.; } tau *= .021;
            float li = 0., e = 1., w = 1., gg = 1.; for (int j = 0; j < 3; j++) { li += w * exp(-tau * e) * mix(hg(mu, -.18 * gg), hg(mu, .72 * gg), .62); w *= .62; e *= .28; gg *= .55; } li *= 1. - .55 * exp(-k * 9.) * (1. - max(0., mu));
            float ex = exp(-k * st * .03), am = (.32 + .68 * smoothstep(0., .9, f)); sun += T * (1. - ex) * li; amb += T * (1. - ex) * am; far += T * (1. - ex) * t; sum += T * (1. - ex); T *= ex; if (T < .01) { T = 0.; break; } } t += st; }
        vec2 w = (d.xz * (7200. / (d.y + .07)) + uWind * 1.6) / 60000.; float ci = texture(uVol, vec3(w.x * .7 + w.y * .3, w.y * 3.1 - w.x * .6, .77)).r * .7 + texture(uVol, vec3(w.x * 4.1 + w.y, w.y * 11. - w.x * 3., .1)).g * .3; ci = smoothstep(.56, .86, ci) * .34 * smoothstep(.03, .25, d.y); // thin ice clouds high above
        sun += T * ci * .24 * (.6 + 2.2 * hg(mu, .6)); amb += T * ci * .5; T *= 1. - ci; far = sum > .001 ? far / sum : 20000.; gl_FragColor = vec4(sun * 3.1416, amb, 1. - exp(-far / 26000.), T); }`);
  }
  // one picture after another; at the start all at once
  paint(n, sun, cover) {
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
    while (n-- > 0) {
      const T = this.discs[this.i], u = this.pCloud.u; if (!this.n) { u.uSun.value.copy(sun); if (u.uSun.value.y < .06) { u.uSun.value.y = .06; u.uSun.value.normalize(); } u.uWind.value.copy(this.wind); u.uCover.value = cover; u.uRot.value = (u.uRot.value + .618) % 1; this.at[this.i] = { x: this.wind.x, z: this.wind.y }; }
      const s = SIZE / SPLIT, a = this.n % SPLIT, b = Math.floor(this.n / SPLIT); T.scissor.set(Math.floor(a * s), Math.floor(b * s), Math.ceil(s) + 1, Math.ceil(s) + 1); r.setRenderTarget(T); r.render(this.pCloud.s, this.cam);
      if (++this.n === SPLIT * SPLIT) { this.n = 0; SKY.uC1.value = SKY.uC2.value ?? T.texture; this.a1 = this.a2 ?? this.at[this.i]; SKY.uC2.value = T.texture; this.a2 = this.at[this.i]; this.i = (this.i + 1) % 3; this.fade = this.full++ ? 0 : 1; }
    }
    r.setRenderTarget(old); r.autoClear = ac;
  }
  update(dt, sun, gloom) {
    if (!this.full) { this.paint(SPLIT * SPLIT, sun, this.cover); this.moved = null; }
    this.wind.x += dt * 13; this.wind.y += dt * 5; this.fade = Math.min(1, this.fade + dt / 1.2); if (this.fade >= 1 || this.n) this.paint(1, sun, this.cover + gloom * .4);
    SKY.uCk.value = this.fade; const w = this.wind; if (this.a1) SKY.uMv.value.set(w.x - this.a1.x, w.y - this.a1.z, w.x - this.a2.x, w.y - this.a2.z);
    if (!this.moved || this.moved.distanceTo(sun) > .0012) { this.moved = (this.moved ?? new THREE.Vector3()).copy(sun); this.pAir.u.uSun.value.copy(sun); const r = this.r, old = r.getRenderTarget(); r.setRenderTarget(this.lut); r.render(this.pAir.s, this.cam); r.setRenderTarget(old); return true; } return false;
  }
}

// The dome behind everything: air, clouds, sun, moon and stars, and far islands in the haze
export const domeMat = U => new THREE.ShaderMaterial({ uniforms: { ...SKY, ...U, uDet: DET, uT: TIME }, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }', fragmentShader: `
  uniform sampler2D uDet; uniform float uT; uniform vec3 uMoon; uniform float uNight; varying vec3 vD;\n${SEE}
  float tx(vec2 p) { return textureLod(uDet, p, 0.).a; }
  void main() {
    vec3 d = normalize(vD); float y = d.y, s = max(0., dot(d, uSunD)), l = max(0., dot(d, uMoon)), T = y > .004 ? clouds(d).a : 1.; vec3 c = see(d); float open = T * (1. - uWet);
    c += uSunC * open * (smoothstep(.99990, .99996, s) * 26. + pow(s, 1800.) * .5 + pow(s, 90.) * .05) * smoothstep(-.02, .01, y);
    if (uNight > .02 && y > 0.) { c += vec3(.5, .6, .8) * pow(l, 300.) * .3 * uNight * open; vec3 q = normalize(cross(uMoon, vec3(0., 1., 0.))), e = cross(q, uMoon); vec2 m = vec2(dot(d, q), dot(d, e)) / .021; float mr = dot(m, m); if (mr < 1. && l > 0.) { float sh = sqrt(1. - mr) * .75 + m.x * .35; c = mix(c, vec3(.95, .96, 1.) * (.62 + .55 * tx(m * .09 + .3)) * smoothstep(-.1, .5, sh), smoothstep(1., .93, mr) * uNight * open); }
      vec3 g = floor(d * 210.), f = fract(d * 210.) - .5; float h = fract(sin(dot(g, vec3(12.99, 78.23, 37.72))) * 43758.5); c += mix(vec3(1., .85, .7), vec3(.75, .86, 1.), fract(h * 911.)) * step(.9962, h) * (1. - smoothstep(.05, .42, length(f))) * uNight * (.35 + .9 * fract(h * 377.)) * (.75 + .25 * sin(uT * 2. + h * 900.)) * smoothstep(0., .25, y) * open * step(1., mr); }
    float az = atan(d.z, d.x) / 6.28318; vec3 hz = bare(vec3(d.x, .012, d.z)); if (uWet > .001) hz = mix(hz, uGrey, uWet * .95);
    for (int i = 0; i < 2; i++) { float f = float(i), h = (tx(vec2(az * (3. + f), .13 + f * .29)) - .46) * (.13 - f * .03) + (tx(vec2(az * (13. + f * 5.), .6 + f * .1)) - .5) * .03 + (tx(vec2(az * 47., .2 + f * .3)) - .5) * .008, k = 1. - smoothstep(h - .0011, h + .0011, y); float lit = tx(vec2(az * 31., y * 5. + f * .4)); c = mix(c, mix(hz, hz * vec3(.42, .52, .62) * (.75 + .5 * lit), .2 + f * .22), k * step(-.02, y)); }
    gl_FragColor = vec4(min(c, vec3(60.)), 1.);
    #include <colorspace_fragment>
  }` });
