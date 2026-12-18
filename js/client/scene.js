// Draws the island and everything on it.
import * as THREE from 'three';
import { WORLD, GRID, ITEMS, ANIMAL_BY_NUM, EYE, NODES, STRUCTS, isFence } from '../shared/defs.js';
import { CAVES, rock, hollow, lit } from '../shared/cave.js';
import * as M from './models.js';
import { Post, FILM } from './post.js';
import { Sky, SKY, SEE, SUN, air, through, domeMat } from './sky.js';
import { Weather } from './weather.js';
import { DET, BUMP, BUMPXY, MEADOW, WET, FADE, GROUND, GRASS, AFAR, ASMALL, EYE_AT } from './build.js';
import { SURF, SOIL, SOILN, STEEP } from './surf.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), tmp = new THREE.Object3D(), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, HALF = WORLD / 2;
const FAR = 470, BLOCK = 75, TUFT = 9; // how far you see; plants are drawn in blocks; grass grows in cells

const fireAt = new THREE.Vector3(), DEEP = new THREE.Color(.4, .82, .86); // what the water leaves of the sunlight
const SHEAR = new THREE.Matrix4(); // fences follow the slope while their posts stay upright
const WHITE = new THREE.Color(.9, .95, 1), MOON = new THREE.Color(.58, .74, 1.05), NITE = [[.012, .02, .042], [.0065, .012, .029], [.0032, .0066, .019]]; // the sky of a clear night: horizon, middle, zenith
// Directions all around, evenly spread: from there light falls on the land
const ROUND = Array.from({ length: 40 }, (_, i) => { const y = 1 - 2 * (i + .5) / 40, q = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * q, y, Math.sin(a) * q]; });

// How the hand moves in a blow: [time, x, y, z, turn x, turn y, turn z, wrist]. The third row is the moment it lands (HIT).
export const HIT = .36;
export const SWINGS = {
  chop: [[0, 0, 0, 0, 0, 0, 0, 0], [.22, -.03, .06, -.03, .1, -.04, -.24, .4], [HIT, -.15, .15, -.12, -.08, .14, .36, -.7], [.47, -.17, .11, -.1, -.12, .16, .44, -.8], [1, 0, 0, 0, 0, 0, 0, 0]], // axe: from the shoulder, across
  dig: [[0, 0, 0, 0, 0, 0, 0, 0], [.23, -.06, .07, -.02, .12, 0, 0, .5], [HIT, -.13, .16, -.14, -.1, .06, .06, -.8], [.48, -.13, .12, -.11, -.14, .06, .06, -.92], [1, 0, 0, 0, 0, 0, 0, 0]], // pickaxe: straight down
  bash: [[0, 0, 0, 0, 0, 0, 0, 0], [.2, 0, .05, .06, .14, -.05, -.1, .2], [HIT, -.16, .12, -.26, -.08, .12, .15, -.35], [.47, -.15, .08, -.2, -.1, .1, .12, -.3], [1, 0, 0, 0, 0, 0, 0, 0]], // rock, fist
  smash: [[0, 0, 0, 0, 0, 0, 0, 0], [.22, 0, .13, .08, .55, 0, 0, 0], [HIT, 0, -.05, -.17, -.45, 0, 0, 0], [.47, 0, -.07, -.15, -.5, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0, 0]], // a big stone in both hands: lifted up and back, then slammed down and forward
  slash: [[0, 0, 0, 0, 0, 0, 0, 0], [.18, -.02, .06, -.03, .05, -.1, -.4, .1], [HIT, -.16, .12, -.14, -.02, .18, .6, -.5], [.5, -.21, .1, -.12, -.03, .22, .7, -.5], [1, 0, 0, 0, 0, 0, 0, 0]], // knife: right to left
};
const strike = (id = '', t) => {
  const K = SWINGS[id.includes('hatchet') ? 'chop' : id.includes('pickaxe') ? 'dig' : id === 'knife' || id === 'machete' ? 'slash' : id === 'rock' ? 'smash' : 'bash']; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1]; let k = Math.min(1, (t - a[0]) / (b[0] - a[0])); k = i === 1 ? k * k * k : k * k * (3 - 2 * k); // the blow itself speeds up until it lands
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * k);
};

// The last step of every colour: a little more contrast and colour, and bright spots that fade out softly instead of burning
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', FILM + 'vec3 CustomToneMapping( vec3 color ) { return film(color * toneMappingExposure); }');

// Two pictures of the shadows: a sharp one of what is near, a coarse one of the whole land around. Where the first ends the second goes on
THREE.ShaderChunk.lights_fragment_begin = (s => { const a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS'); return s.slice(0, a) + `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if (receiveShadow) { vec2 sE = abs(vDirectionalShadowCoord[0].xy - .5); float sK = smoothstep(.42, .495, max(sE.x, sE.y)), sV = 1.;
      if (sK < 1.) sV = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1., directionalLightShadows[0].shadowBias, 1., vDirectionalShadowCoord[0]);
      #if NUM_DIR_LIGHT_SHADOWS > 1
        if (sK > 0.) { vec2 sF = abs(vDirectionalShadowCoord[1].xy - .5); sV = mix(sV, mix(getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize, 1., directionalLightShadows[1].shadowBias, 1., vDirectionalShadowCoord[1]), 1., smoothstep(.44, .495, max(sF.x, sF.y))), sK); }
      #else
        sV = mix(sV, 1., sK);
      #endif
      directLight.color *= sV; }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + s.slice(b); })(THREE.ShaderChunk.lights_fragment_begin);

// Soft shadows from nine looks at the shadow picture instead of sixteen
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/#else\s+shadow = texture2DCompare\( shadowMap, shadowCoord\.xy, shadowCoord\.z \);/, `#else
      vec2 p = shadowCoord.xy * shadowMapSize, b = floor(p), f = p - b, t = 1. / shadowMapSize; b = (b + .5) * t; vec3 u = vec3(1. - f.x, 1., f.x) * .5; shadow = 0.;
      for (int j = -1; j < 2; j++) { float y = b.y + float(j) * t.y, w = j < 0 ? 1. - f.y : j == 0 ? 1. : f.y; shadow += w * .5 * dot(u, vec3(texture2DCompare(shadowMap, vec2(b.x - t.x, y), shadowCoord.z), texture2DCompare(shadowMap, vec2(b.x, y), shadowCoord.z), texture2DCompare(shadowMap, vec2(b.x + t.x, y), shadowCoord.z))); }`);

// Air: near things are clear, far ones sink into a haze that glows towards the sun
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  float fogD = max(0., vFogDepth - fogNear * .25) / fogFar, fogFactor = max(1. - exp(-pow(fogD * 1.35, 1.5)), smoothstep(.72, 1., fogD)); vec3 fogC = fogColor;
  #if (defined(LAMBERT) || defined(PHONG)) && NUM_DIR_LIGHTS > 0
    float fogS = max(0., dot(normalize(-vViewPosition), directionalLights[0].direction)); fogC += directionalLights[0].color * (pow(fogS, 4.) * .035 + pow(fogS, 40.) * .05);
  #endif
  if (linearToOutputTexel(vec4(.25)).r < .3) { vec3 fogM = mix(sqrt(max(gl_FragColor.rgb, vec3(0.))), sqrt(fogC), fogFactor); gl_FragColor.rgb = fogM * fogM; } else gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor); // mixed as the eye sees it, also when post.js still works with the light itself
#endif`;

// Land and sea read the same chart: red is the height of the ground, green the metres from the beach.
// Waves run up the sand and back. Both draw their part of them, so the edge of the water never jumps.
const SHORE = `uniform sampler2D uMap; vec2 chart(vec2 p) { return texture2D(uMap, (p / ${WORLD.toFixed(1)} + .5) * ${(GRID / (GRID + 1)).toFixed(8)} + ${(.5 / (GRID + 1)).toFixed(8)}).rg; }
  float swash(vec2 p) { float n = texture2D(uDet, p * .0031).a, f = texture2D(uDet, p * .031 + .3).a, s = fract(uT * .118 + n * 2. + sin(p.x * .023) * .35 + cos(p.y * .019) * .35), k = s < .4 ? smoothstep(0., .4, s) : 1. - smoothstep(.4, 1., s); return .012 + (.05 + .15 * n) * k * 1.3 + (f - .5) * .075 * (.35 + .65 * k); }\n`;

// The hands are drawn straight onto the screen, everything else goes through post.js first. Materials of their own spare the graphics chip a change of programs in every picture
const RELOAD = { carbine: 'mag', assault: 'mag', sniper: 'mag', rifle: 'mag', repeater: 'lever', musket: 'ram', pistol: 'ram' }, MAGLEN = { carbine: .09, assault: .15, sniper: .045, rifle: .034 }; // how each gun is loaded, and how long its magazine is
const sm = (q, a, b) => { const t = Math.max(0, Math.min(1, (q - a) / (b - a))); return t * t * (3 - 2 * t); }, path = (q, k) => { if (q <= k[0][0]) return k[0].slice(1); for (let i = 1; i < k.length; i++) if (q <= k[i][0]) { const a = k[i - 1], b = k[i], s = sm(q, a[0], b[0]); return [a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, a[3] + (b[3] - a[3]) * s]; } return k.at(-1).slice(1); }; // eased steps between key points
const RAIL = { repeater: [.053, -.06], carbine: [.063, -.05], assault: [.063, -.05] }; // where a scope sits on each rifle: height of the rail, and how far forward
const CUT_ON = { value: 1 }, CUT = new Map(), nearCut = (m, up) => { const id = m.uuid + up; if (CUT.has(id)) return CUT.get(id); if ([...CUT.values()].includes(m) || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial)) return m; const c = m.clone(), ob = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); c.defines = { ...(m.defines ?? {}) }; c.side = THREE.DoubleSide; c.onBeforeCompile = (s, r) => { ob?.call(c, s, r); s.uniforms.uCut = CUT_ON; s.vertexShader = 'varying float vUp;\nfloat upB(float i) { return abs(i - 1.) < .5 || abs(i - 2.) < .5 || abs(i - 8.) < .5 || abs(i - 17.) < .5 ? 1. : 0.; }\n' + s.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + (up === 2 ? '#ifdef USE_SKINNING\n vUp = dot(skinWeight, vec4(upB(skinIndex.x), upB(skinIndex.y), upB(skinIndex.z), upB(skinIndex.w)));\n#else\n vUp = 0.;\n#endif' : ` vUp = ${up ? '1.' : '0.'};`)); s.fragmentShader = 'uniform float uCut;\nvarying float vUp;\n' + s.fragmentShader.replace(/void main\(\) \{/, 'void main() {\n  if (length(vViewPosition) < .2) discard;\n  if (uCut > .5 && vUp > .5 && (transpose(mat3(viewMatrix)) * -vViewPosition).y > -.4) discard;').replace('#include <dithering_fragment>', 'if (!gl_FrontFacing) gl_FragColor.rgb = diffuseColor.rgb * .62;\n#include <dithering_fragment>'); }; c.customProgramCacheKey = () => (key ? key() : '') + '|near' + up; CUT.set(id, c); return c; }; // your own body through your own eyes: nothing within a hand's span of them, and nothing of the head, shoulders and chest above the lower chest, is drawn (never the arms, hands or legs); the far side of the cloth fills the cut so it looks whole
const OWN = new Map(), own = m => { if (OWN.has(m)) return OWN.get(m); if ([...OWN.values()].includes(m)) return m; const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.defines = m.defines; OWN.set(m, c); return c; };

// Many copies of one shape drawn in a single call
class Copies {
  constructor(scene, geo, mat, ball, cap = 8) { this.scene = scene; this.geo = geo; this.mat = mat; this.ball = ball; this.at = new Map(); this.keys = []; this.make(cap); }
  make(cap) {
    const m = new THREE.InstancedMesh(this.geo, this.mat, cap); m.frustumCulled = !!this.ball; m.boundingSphere = this.ball ?? new THREE.Sphere(V(0, 0, 0), 2000); m.castShadow = m.receiveShadow = true; m.count = this.keys.length;
    if (this.mesh) { m.instanceMatrix.array.set(this.mesh.instanceMatrix.array); this.scene.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = m; this.cap = cap; this.scene.add(m);
  }
  set(key, mat) { let i = this.at.get(key); if (i === undefined) { if (this.keys.length === this.cap) this.make(this.cap * 2); i = this.keys.length; this.keys.push(key); this.at.set(key, i); this.mesh.count = this.keys.length; } this.mesh.setMatrixAt(i, mat); this.mesh.instanceMatrix.needsUpdate = true; }
  drop(key) { const i = this.at.get(key); if (i === undefined) return; const l = this.keys.length - 1, k = this.keys[l], m = new THREE.Matrix4(); this.mesh.getMatrixAt(l, m); this.mesh.setMatrixAt(i, m); this.keys[i] = k; this.at.set(k, i); this.keys.pop(); this.at.delete(key); this.mesh.count = l; this.mesh.instanceMatrix.needsUpdate = true; }
}

// What the player can choose. k: dots drawn for every dot of the screen, few: how many effects are left out, lean: which row of NEAR,
// dots: never more of them (millions) and never more for a point of the screen, shade: how fine the shadows are
const LEVELS = { auto: { dots: [2.4, 1.5], shade: 2048 }, low: { k: .9, few: 2, lean: 4, dots: [1.3, 1], shade: 1024 }, medium: { k: .72, few: 1, lean: 1, dots: [2, 1.25], shade: 2048 }, high: { k: 1, few: 0, lean: 0, dots: [2.4, 1.5], shade: 2048 }, ultra: { k: 1, few: 0, lean: 3, dots: [5.5, 2], shade: 4096 } };
const SOFT = [.58, 1.75]; // how strong the sun and the light of the sky are, compared with nature
const NEAR = [[49, 42, 20, 45], [37, 31, 15, 45], [27, 22, 11, 38], [70, 62, 30, 80], [25, 14, 10, 24]]; // metres: how far grass grows, trees have every leaf, small things and cars every corner

export class View {
  constructor(canvas, world, level = 'auto', sharp = 100) {
    this.w = world; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' }); r.autoClear = false; r.shadowMap.type = THREE.BasicShadowMap; r.shadowMap.autoUpdate = false;
    const s = this.s = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(75, 1, .08, 900); this.cam.rotation.order = 'YXZ'; s.fog = this.fog = new THREE.Fog(0xcde6ec, 90, FAR);
    s.add(this.hemi = new THREE.HemisphereLight(0xdcf1ff, 0x9a8f63, 0), this.probe = new THREE.LightProbe()); const sun = this.sun = new THREE.DirectionalLight(0xfff0cf, 2.7); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04; Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 260 }); s.add(sun, sun.target);
    const wide = this.wide = new THREE.DirectionalLight(0, 0); wide.shadow.mapSize.set(2048, 2048); wide.shadow.bias = -.0016; wide.shadow.normalBias = .5; Object.assign(wide.shadow.camera, { left: -240, right: 240, top: 240, bottom: -240, near: 1, far: 900 }); wide.shadow.autoUpdate = false; s.add(wide, wide.target); // only its shadows are used
    // first-person hands are drawn on top so they never sink into walls
    this.vs = new THREE.Scene(); this.vs.add(this.vHemi = new THREE.HemisphereLight(0xe6f4ff, 0xa39a75, 0), this.vProbe = new THREE.LightProbe(this.probe.sh)); const l2 = this.vSun = new THREE.DirectionalLight(0xfff0cf, 2.5); l2.position.set(-1, 2, 1.2); this.vs.add(l2, this.vFire = new THREE.PointLight(0xff9440, 0, 4, 1.4)); this.vFire.position.set(.3, .24, -.62); this.vcam = new THREE.PerspectiveCamera(62, 1, .02, 10);
    this.wetness = WET; this.pour = { value: 0 }; this.gloom = 0; /* how wet the ground is, how hard it rains, how dark the clouds are */ this.hands = new THREE.Group(); this.vs.add(this.hands); this.cutOn = CUT_ON; this.hour = 10; this.time = 0; this.chart();
    this.air = new Sky(r); this.slabs = new Map(); this.built = 0; this.land(); this.highways(); this.sea(); this.sky(); this.plants(); this.places();
    this.structs = new Map(); this.sets = new Map(); this.flames = new Map(); this.coops = new Map(); this.bags = new Map(); this.ents = new Map(); this.arrows = new Map(); this.bombs = new Map(); this.hulls = new Map(); this.things = [];
    const pm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.62, 1), new THREE.MeshLambertMaterial(), 320); pm.frustumCulled = false; pm.setColorAt(0, new THREE.Color(1, 1, 1)); this.bits = { m: pm, l: Array.from({ length: 320 }, () => ({ t: 0 })), i: 0 }; for (let i = 0; i < 320; i++) pm.setMatrixAt(i, ZERO); s.add(pm);
    this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: 0x8ff0a8, transparent: true, opacity: .5, depthWrite: false })); this.ghost.visible = false; s.add(this.ghost);
    this.rain = new Weather(this); this.quality(level, sharp); this.size(); addEventListener('resize', () => this.size()); this.light();
  }
  // A slow computer gets a slightly softer picture instead of a jerky one. `dt` is unclamped.
  pace(dt) { // answers true, once, when nothing helps any more
    if (this.level !== 'auto') return; const q = this.beat ??= { n: 0, t: 0, slow: 0, good: 0, ups: 0 }; if (dt > .5) { q.n = q.t = q.slow = 0; return; } q.n++; q.t += dt; if (q.t < 1.5) return; const fps = q.n / q.t; q.n = q.t = 0; q.slow = fps < 50 ? q.slow + 1 : 0; q.good = fps > 57 ? q.good + 1 : 0;
    if (q.slow > 5 && this.ease === 6 && fps < 30 && !this.told) return this.told = true;
    if (q.slow > 1 && this.ease < 6) { q.slow = q.good = 0; this.relax(this.ease + (fps < 34 ? 2 : 1)); } else if (q.good > 13 && q.ups < 2 && this.ease) { q.good = 0; q.ups++; this.relax(this.ease - 1); }
  }
  relax(n) { // [dots drawn for every dot of the screen, fewer effects, fewer plants drawn finely]
    this.ease = n = Math.min(6, n); const L = LEVELS[this.level], [k, few, lean] = L.k ? [L.k * this.sharp, L.few, L.lean] : [[1, 0, 0], [.86, 0, 0], [.77, 0, 0], [.69, 0, 0], [.64, 0, 1], [.58, 0, 2], [.5, 1, 2]][n]; this.scale = k; this.lean = lean; this.few = few; FADE.value = NEAR[lean][0]; const r = this.ratio(); if (Math.abs(this.r.getPixelRatio() - r) > .01) this.r.setPixelRatio(r);
  }
  ratio() { const n = Math.max(1, innerWidth * innerHeight); const [most, each] = LEVELS[this.level].dots; return Math.min(devicePixelRatio, each, Math.sqrt(most * 1e6 / n)); }
  dots() { const s = this.post?.main; return s ? `${s.width} × ${s.height}` : ''; }
  chart() { const N = GRID + 1, D = new Uint16Array(N * N * 2), f = THREE.DataUtils.toHalfFloat, { H, coast } = this.w; for (let i = 0; i < N * N; i++) { D[i * 2] = f(H[i]); D[i * 2 + 1] = f(clamp(coast[i], -200, 200)); } const t = new THREE.DataTexture(D, N, N, THREE.RGFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.map = { value: t }; }
  quality(level, sharp = 100) {
    if (!LEVELS[level]) level = 'auto'; const was = this.high, high = level !== 'low', n = LEVELS[level].shade; this.level = level; this.sharp = sharp / 100; this.high = high; this.r.shadowMap.enabled = this.sun.castShadow = this.wide.castShadow = high; this.wideAt = null; this.beat = null; this.relax(0);
    for (const { shadow: s } of [this.sun, this.wide]) if (s.mapSize.x !== n) { s.mapSize.set(n, n); s.map?.dispose(); s.map = null; } if (was === high) return; M.setRich(high); for (const m of OWN.values()) m.needsUpdate = true; this.s.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  size() { const w = innerWidth || 1, h = innerHeight || 1; this.r.setPixelRatio(this.ratio()); this.r.setSize(w, h); for (const c of [this.cam, this.vcam]) { c.aspect = w / h; c.updateProjectionMatrix(); } }

  // ------------------------------------------------------------ the island
  land() { // one smooth surface; sand, grass and rock are painted by the shader
    const { w } = this, N = GRID, T = 50, cs = WORLD / N, H = w.H, W = N + 1, at = (i, j) => H[Math.min(N, Math.max(0, j)) * W + Math.min(N, Math.max(0, i))], C = new Float32Array(W * W * 3), K = new Float32Array(W * W * 3), Q = new Float32Array(W * W * 3), ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
    const worn = w.sites.filter(s => !['boulder', 'wreck', 'dock', 'cave'].includes(s.t)), dim = new Float32Array(W * W).fill(1); // less light reaches the ground under trees and beside rocks
    const dark = (x, z, R, k) => { for (let j = Math.ceil((z - R + HALF) / cs); j <= (z + R + HALF) / cs; j++) for (let i = Math.ceil((x - R + HALF) / cs); i <= (x + R + HALF) / cs; i++) if (i >= 0 && j >= 0 && i < W && j < W) { const q = 1 - Math.hypot(i * cs - HALF - x, j * cs - HALF - z) / R; if (q > 0) dim[j * W + i] *= 1 - k * Math.min(1, q * 1.6); } };
    for (const n of w.nodes) { const t = NODES[n.t]; if (t.tree) dark(n.x, n.z, n.t === 'palm' ? 2.6 : 4.4, n.t === 'palm' ? .16 : .3); else if (t.g === 1) dark(n.x, n.z, 2.5, .25); } for (const s of w.sites) if (s.t === 'boulder') dark(s.x, s.z, s.s * 1.9, .35);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const o = (j * W + i) * 3, x = i * cs - HALF, z = j * cs - HALF, y = H[j * W + i], nx = (at(i - 1, j) - at(i + 1, j)) / 2 / cs, nz = (at(i, j - 1) - at(i, j + 1)) / 2 / cs, L = Math.hypot(nx, 1, nz), n = w.fbm(x / 26 + 3, z / 26 + 8, 2), coast = 1 - ss(34, 62, w.coast[j * W + i]);
      Q[o] = nx / L; Q[o + 1] = 1 / L; Q[o + 2] = nz / L; const top = .55 + n * .7 + coast * (1.5 + n * .6), bare = 1 - ss(.66, .84, 1 / L);
      K[o] = 1 - ss(top - .45, top + .45, y); K[o + 1] = Math.max(bare, ss(29, 37, y + n * 8) * .75); K[o + 2] = ss(42, 48, y + n * 7) * ss(.7, .86, 1 / L); // sand, rock, snow
      let d = ss(6.8, 4.2, w.ROADD[j * W + i]) * .9; /* gravel at the side of a road */ for (const s of worn) { const q = Math.hypot(s.x - x, s.z - z); if (q < s.R + 3) d = Math.max(d, 1 - clamp((q - s.R * .7) / (s.R * .3 + 3))); } // trodden ground around the places
      const cave = w.caveAt(x, z, 4); if (cave) { // bare stone under and around the caves, dark where no daylight reaches
        const c = CAVES[cave.den], cr = Math.cos(cave.rot), sr = Math.sin(cave.rot), lx = (x - cave.x) * cr - (z - cave.z) * sr, lz = (x - cave.x) * sr + (z - cave.z) * cr, a = hollow(c, lx, .3, lz), e = rock(c, lx, .5, lz);
        const open = c.name === 'court' && Math.hypot(lx, lz) < 10.5 ? ss(10.5, 7, Math.hypot(lx, lz)) : 0; if (Math.hypot(lx, lz) < c.R && (a < 1.5 || e < 2.5)) { K[o] = 0; K[o + 1] = Math.max(K[o + 1], (a < .5 ? .62 : ss(3, .3, e) * .75) * (1 - open)); d = Math.max(d, (a < .5 ? .75 : ss(4, .5, e)) * (1 - open * .7)); if (a < 1.5) dim[j * W + i] *= .28 + .72 * lit(c, lx, .3, lz); else dim[j * W + i] *= 1 - .25 * ss(2.5, 0, e); } }
      C[o] = (y < 0 ? 1 - .5 * clamp(-y / 6) : 1) * dim[j * W + i]; C[o + 1] = d; C[o + 2] = w.DRY[j * W + i]; // how much of a desert this is
    }
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uDet: DET, uT: M.TIME, uMap: this.map, uWet: this.wetness, uSoil: SOIL, uSoilN: SOILN }); s.vertexShader = 'attribute vec3 aC; attribute vec3 aK; varying vec3 vC; varying vec3 vK; varying vec3 vP; varying vec3 vN2;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vC = aC; vK = aK; vP = position; vN2 = normal;');
      s.fragmentShader = `uniform sampler2D uDet; uniform highp sampler2DArray uSoil, uSoilN; uniform float uT, uWet; varying vec3 vC; varying vec3 vK; varying vec3 vP; varying vec3 vN2;\n${SHORE}${MEADOW}
        vec3 sC = vec3(0.), sG = vec3(0.); float sW = 0.; // what lies here, how its heights lean, and how much of it
        void lay(float L, vec2 uv, vec2 dx, vec2 dy, float w, float amp, vec3 tint, int i, int j) { if (w < .012) return; vec4 c = textureGrad(uSoil, vec3(uv, L), dx, dy); vec2 n = textureGrad(uSoilN, vec3(uv, L), dx, dy).rg - .5; float k = w * exp2((c.a + w * 1.4) * 5.); sC += c.rgb * c.rgb * tint * k; sG[i] += n.x * amp * k; sG[j] += n.y * amp * k; sW += k; }\n` + s.fragmentShader.replace('#include <color_fragment>', `
        vec2 P = vP.xz, dX = dFdx(P), dY = dFdy(P); vec4 t1 = texture2D(uDet, P * .31), t2 = texture2D(uDet, vP.zx * .043 + .3), t0 = texture2D(uDet, vP.zx * .0117 + .6); vec3 c = abs(normalize(vN2)); c = pow(c, vec3(5.)); c /= c.x + c.y + c.z; float off = length(vViewPosition);
        float sand = smoothstep(.34, .66, vK.x + (t2.a - .5) * .5 + (t1.a - .5) * .25), rock = smoothstep(.36, .6, vK.y + (t2.r - .5) * .4 + (t1.r - .5) * .35), dirt = smoothstep(.3, .75, vC.y + (t1.a - .5) * .8) * .92, litter = smoothstep(.95, .68, vC.x + (t1.a - .5) * .3) * .8, snow = smoothstep(.35, .6, vK.z + (t1.a - .5) * .5);
        float dry = smoothstep(.15, .85, vC.z), pan = dry * smoothstep(.5, .7, t0.a * .6 + t2.r * .4 + (t1.a - .5) * .15) * (1. - rock); sand = max(sand, dry * (1. - pan)); litter *= 1. - dry; // the desert: sand, and flats of baked earth between it
        dirt = max(dirt, smoothstep(.6, .74, t2.a * .6 + t1.a * .4) * .75); // bare spots in the grass
        vec3 tint = meadow(P) * 3.1; const float G = ${STEEP * 2}.; vec2 a = dX * .75, b = dY * .75; float gr = (1. - sand) * (1. - rock), far = smoothstep(14., 70., off);
        { float v = textureGrad(uSoil, vec3(mat2(.8, -.6, .6, .8) * P / 11.3, 0.), mat2(.8, -.6, .6, .8) * dX / 11.3, mat2(.8, -.6, .6, .8) * dY / 11.3).g; tint *= mix(.86 + .28 * v, .55 + 1.05 * v, far); } // the same turf once more, much larger, so that nothing repeats
        lay(0., P / 2.1, a / 2.1, b / 2.1, gr * (1. - dirt) * (1. - litter) * (1. - dry), .055 * G / 2.1, tint, 0, 2);
        lay(1., P / 2.3, a / 2.3, b / 2.3, gr * mix(dirt * (1. - litter * .6), 1., dry), .06 * G / 2.3, mix(vec3(.92, .9, .88), vec3(1.34, 1.08, .78), dry) * (.75 + .5 * t0.a), 0, 2);
        lay(4., P / 2., a / 2., b / 2., gr * litter, .06 * G / 2., vec3(1.) * (.8 + .4 * t0.r), 0, 2);
        lay(2., P / 2.7, a / 2.7, b / 2.7, sand * (1. - rock), .035 * G / 2.7, mix(vec3(.94, .93, .92), vec3(1.12, .9, .66), dry) * (.8 + .38 * t0.a), 0, 2);
        if (rock > .012) { vec3 rt = mix(vec3(.92, .95, 1.), vec3(1.08, 1., .9), t2.a) * (.62 + .7 * t0.a) * mix(vec3(1.), vec3(1.32, .97, .7), dry); lay(3., P / 5.2, a / 5.2, b / 5.2, rock * c.y, .28 * G / 5.2, rt, 0, 2); vec2 q = vP.zy / 5.2; lay(3., q, dFdx(q) * .75, dFdy(q) * .75, rock * c.x, .28 * G / 5.2, rt, 2, 1); q = vP.xy / 5.2; lay(3., q, dFdx(q) * .75, dFdy(q) * .75, rock * c.z, .28 * G / 5.2, rt, 0, 1); if (off < 9.) { q = vP.xz * .93 + vP.y * .4; float f = texture2D(uDet, q).r - .5; sC *= 1. + f * .5 * smoothstep(9., 3., off); } }
        vec3 col = sC / max(sW, 1e-5); sG /= max(sW, 1e-5); float wave = t1.a - .5; col = mix(col, vec3(.8, .84, .9) * (.9 + .15 * t1.a), snow); sG *= 1. - .82 * snow;
        col *= 1. - .3 * smoothstep(.48, .7, texture2D(uDet, P * .0023 + vec2(uT * .0013, uT * .0005)).a); // shadows of clouds drift over the land
        float shore = vP.y < .6 && vP.y > -.5 ? smoothstep(30., 10., chart(P).g) : 0., wetS = smoothstep(.42, .16, vP.y + (t1.a - .5) * .12) * shore, film = 0., froth = 0.;
        col *= 1. - .5 * max(wetS, smoothstep(.12, -.05, vP.y)) * (1. - rock * .4); // sand the sea has reached is dark
        if (shore > 0.) { float lv = swash(P), e = lv - vP.y, lace = texture2D(uDet, P * .42 + vec2(uT * .006, 0.)).a * .6 + texture2D(uDet, vP.zx * 1.3).a * .4;
          film = smoothstep(-.004, .05, e) * smoothstep(-.28, .0, vP.y) * shore; froth = smoothstep(-.006, .003, e) * smoothstep(.055, .006, e) * smoothstep(.3, .52, lace + .12) + smoothstep(.0, .03, e) * smoothstep(.2, .05, e) * smoothstep(.56, .7, lace) * .55; froth *= shore; }
        col = mix(col, col * vec3(.8, .96, .95) + vec3(.01, .035, .038), film); col = mix(col, vec3(.8, .83, .83), clamp(froth, 0., 1.) * .88);
        if (vP.y < 0.) { float ca = 1. - .5 * abs(sin(vP.x * 1.9 + t2.a * 11. + uT * .9) + sin(vP.z * 2.1 - t1.a * 8. - uT * .75)); col *= 1. + 1.1 * pow(ca, 7.) * smoothstep(0., -.4, vP.y) * smoothstep(-6., -1.5, vP.y); } // light dancing on the bottom
        float pud = smoothstep(.52, .68, t2.a * .6 + t1.a * .4 + (c.y - .9)) * uWet; col *= 1. - uWet * (.3 + .12 * sand) - pud * .2; // rain makes everything darker, most of all in the hollows
        sG *= (1. - .85 * film) * (1. - .8 * pud); float shine = clamp(max(max(film, wetS * .75), uWet * .4 + pud) * (1. - froth), 0., 1.) * step(0., vP.y + .02);
        diffuseColor.rgb = col * mix(1., vC.x, .8) * mix(vec3(1.), vec3(1.22, 1.02, .74), smoothstep(.85, .4, vC.x)); vec2 dHxy = vec2(dot(sG, dFdx(vP)), dot(sG, dFdy(vP)));`).replace('#include <normal_fragment_maps>', BUMPXY).replace('#include <opaque_fragment>', `
        if (shine > .01 || rock > .1) { vec3 V = normalize(vViewPosition), S = directionalLights[0].direction, Hh = normalize(S + V), nn = normalize(mix(normal, vNormal, shine * .7)); float rgh = mix(.6, .16, shine), al = rgh * rgh, nh = max(0., dot(nn, Hh)), lh = max(.12, dot(S, Hh)), dd = nh * nh * (al * al - 1.) + 1.; vec3 refl = inverseTransformDirection(reflect(-V, nn), viewMatrix), sky = vec3(0.);
          #ifdef USE_LIGHT_PROBES
            sky = max(vec3(0.), shGetIrradianceAt(refl, lightProbe)) * .3183;
          #endif
          outgoingLight += max(shine, rock * .25) * directLight.color * max(0., dot(nn, S)) * min(al * al / (3.1416 * dd * dd), 30.) * (.03 + .97 * pow(1. - lh, 5.)) / (4. * lh * lh); outgoingLight = mix(outgoingLight, sky, shine * (.03 + .9 * pow(1. - max(0., dot(V, nn)), 5.))); }
        #include <opaque_fragment>`);
    };
    this.tiles = []; const idx = []; for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const a = j * (T + 1) + i; idx.push(a, a + T + 2, a + 1, a, a + T + 1, a + T + 2); } const I = new THREE.BufferAttribute(new Uint16Array(idx), 1);
    for (let tj = 0; tj < N; tj += T) for (let ti = 0; ti < N; ti += T) { // tiles, so land behind you is skipped
      const n = (T + 1) ** 2, P = new Float32Array(n * 3), A = [Q, C, K].map(() => new Float32Array(n * 3)); let o = 0;
      for (let j = tj; j <= tj + T; j++) for (let i = ti; i <= ti + T; i++, o += 3) { const q = (j * W + i) * 3; P[o] = i * cs - HALF; P[o + 1] = H[j * W + i]; P[o + 2] = j * cs - HALF; [Q, C, K].forEach((S, k) => { for (let e = 0; e < 3; e++) A[k][o + e] = S[q + e]; }); }
      const g = new THREE.BufferGeometry(); g.setIndex(I); [['position', P], ['normal', A[0]], ['aC', A[1]], ['aK', A[2]]].forEach(([k, v]) => g.setAttribute(k, new THREE.BufferAttribute(v, 3))); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.s.add(m); this.tiles.push(m);
    }
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ color: 0x3d7f8f })); bed.rotation.x = -Math.PI / 2; bed.position.y = -11.5; this.s.add(bed);
  }
  highways() { // old asphalt laid over the levelled ground: worn, cracked, patched, its lines half gone, sand blown over it in the desert
    const mat = new THREE.MeshLambertMaterial(); mat.onBeforeCompile = s => {
      s.uniforms.uDet = DET; s.vertexShader = 'attribute vec3 aR; varying vec3 vR; varying vec3 vQ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vR = aR; vQ = position;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); mvPosition.xyz *= .994; gl_Position = projectionMatrix * mvPosition; /* a hair nearer the eye than the ground it lies on */');
      s.fragmentShader = 'uniform sampler2D uDet; varying vec3 vR; varying vec3 vQ;\n' + s.fragmentShader.replace('#include <color_fragment>', `
        vec2 P = vQ.xz; float e = abs(vR.x), along = vR.y, dr = vR.z; vec4 a = texture2D(uDet, P * .23), b = texture2D(uDet, P * .041 + .5), q = texture2D(uDet, P * .011 + .2), f = texture2D(uDet, P * .9 + .7);
        float rag = 3.5 + (b.a - .5) * 1.1 + (a.r - .5) * .4 - smoothstep(.62, .8, q.a) * .9; if (e > rag) discard;
        vec3 c = vec3(.35, .345, .335) * (.82 + .36 * a.a) * (.88 + .24 * b.r) * (.92 + .16 * f.a); c = mix(c, vec3(.47, .46, .44), smoothstep(.45, .8, b.a * .7 + q.r * .5) * .55); // sun-bleached
        float lane = smoothstep(.5, .1, abs(e - 1.75)) * .1; c *= 1. - lane * (.5 + a.g); // darker where the wheels ran
        float cr = smoothstep(.03, .0, abs(a.g - .5) * (1. + b.b)) * smoothstep(.42, .62, b.g), cr2 = smoothstep(.02, .0, abs(f.r - .5)) * smoothstep(.55, .75, q.g); c *= 1. - .6 * max(cr, cr2 * .8); // cracks
        float mend = smoothstep(.7, .72, q.b * .8 + b.r * .25); c = mix(c, vec3(.24, .235, .23) * (.9 + .2 * f.a), mend * .85); // patched long ago
        float hole = smoothstep(.79, .83, b.b * .6 + a.a * .45); c = mix(c, mix(vec3(.3, .25, .19), vec3(.42, .36, .27), f.a), hole); // potholes with dirt in them
        float paint = max(smoothstep(.09, .055, e) * step(fract(along / 9.), .45), smoothstep(.075, .045, abs(e - 3.1))) * smoothstep(.35, .62, a.a * .6 + q.a * .55) * (1. - hole); c = mix(c, vec3(.8, .76, .62), paint * .8);
        float edge = smoothstep(rag - .7, rag, e); c = mix(c, mix(vec3(.31, .26, .19), vec3(.72, .6, .44), dr), edge * .7); // crumbling into the shoulder
        float drift = dr * smoothstep(.45, .85, b.a * .7 + q.a * .5 + (e / 3.5) * .45 - .25); c = mix(c, vec3(.78, .65, .48) * (.9 + .2 * f.r), drift); // sand blown over it
        diffuseColor.rgb = c * c;`);
    };
    this.roadMeshes = [];
    for (const l of this.w.roads) for (let i0 = 0; i0 < l.length - 1; i0 += 48) {
      const n = Math.min(48, l.length - 1 - i0) + 1, U = [-1, -.55, 0, .55, 1], P = [], R = [], I = [];
      for (let k = 0; k < n; k++) { const i = i0 + k, a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, [x, y, z] = l[i], dr = this.w.dry(x, z);
        for (const u of U) { const X = x - dz / L * u * 3.9, Z = z + dx / L * u * 3.9; P.push(X, Math.max(y, this.w.h(X, Z)) + .03 + .04 * (1 - u * u), Z); R.push(u * 3.9, i * 2, dr); } }
      for (let k = 0; k < n - 1; k++) for (let e = 0; e < 4; e++) { const o = k * 5 + e; I.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.s.add(m); this.roadMeshes.push(m);
    }
  }
  sea() { // one sheet of water at height 0 for the sea, the river and the lakes. The shader knows how deep it is everywhere
    const U = this.seaU = { ...SKY, uT: M.TIME, uMap: this.map, uDet: DET, uPour: this.pour, uSurf: SURF }, m = new THREE.MeshPhongMaterial({ transparent: true, specular: 0x060606, shininess: 700, side: THREE.DoubleSide, depthWrite: false });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vP = position;'); // flat: the waves are in the light on it, so its edge on the beach stays smooth
      s.fragmentShader = 'uniform float uT, uPour; uniform sampler2D uDet; uniform highp sampler2DArray uSurf; varying vec3 vP;\n' + SHORE + SEE + s.fragmentShader.replace('#include <color_fragment>', `
        vec2 W = vP.xz, hm = chart(W); float inside = step(max(abs(W.x), abs(W.y)), ${(HALF - 2).toFixed(1)}), d = mix(11., -hm.r, inside), salt = mix(1., smoothstep(34., 8., hm.g), inside), off = length(vViewPosition), fp = length(fwidth(W)); // fp: how much water one dot of the picture covers
        float a1 = texture2D(uDet, W * .045 + vec2(uT * .012, uT * .007)).a, a2 = texture2D(uDet, mat2(.83, -.56, .56, .83) * W * .11 + vec2(-uT * .018, uT * .011)).a; vec2 sl = vec2(0.); float calm = mix(.3, 1., salt) * smoothstep(-.05, 1.2, d);
        { vec2 q = W + vec2(a1, a2) * 3.; float k = .62, hard = mix(.35, 1., smoothstep(.3, .62, texture2D(uDet, W * .0047 + uT * .0009).a)); for (int i = 0; i < 7; i++) { float an = 2.1 + (fract(float(i) * .618 + .13) - .5) * 2.7; vec2 D = vec2(cos(an), sin(an)); float x = dot(D, q) * k + uT * sqrt(9.8 * k) + float(i) * 2.4, w = exp(sin(x) - 1.), dw = w * cos(x), f = smoothstep(3.2, .9, fp * k); sl += D * dw * .105 * f * (i < 3 ? calm : mix(.6, 1., calm)) * hard; q += D * dw * .34 / k; k *= 1.57; } } // seven waves from 10 m to 60 cm, each sharpens the next
        { vec2 q = mat2(.8, .6, -.6, .8) * W, e = W / 3.1 + vec2(uT * .1, uT * .06), g = q / 1.27 - vec2(uT * .13, -uT * .09); float L = 6.; vec2 n1 = texture(uSurf, vec3(e, L)).rg - .5, n2 = texture(uSurf, vec3(g, L)).rg - .5; sl += (n1 * .5 + mat2(.8, -.6, .6, .8) * n2 * .42) * mix(.55, 1., calm); } // ripples
        vec2 to = vec2(chart(W + vec2(3., 0.)).g - hm.g, chart(W + vec2(0., 3.)).g - hm.g) / 3.; float ph = hm.g * .62 - uT * .74 + (a1 - .5) * 7., sw = .5 + .5 * sin(ph), old = 1. - fract((ph - 1.5708) / 6.2832); // low waves roll towards the beach; old: how long ago the last one came by
        sl += to * 4. * sw * sw * sw * .5 * cos(ph) * .62 * .15 * smoothstep(.04, .5, d) * smoothstep(5., 1., d) * salt * inside;
        if (uPour > .01) { float r1 = texture2D(uDet, W * .83 + vec2(uT * .31, -uT * .23)).r, r2 = texture2D(uDet, W.yx * .71 - vec2(uT * .27, uT * .35)).r; sl += (vec2(r1, r2) - .5) * .5 * uPour * smoothstep(60., 14., off); } // the rain roughens it
        float rough = clamp(.05 + fp * .12, .05, .16), surf = smoothstep(.06, .4, d) * smoothstep(2.1, .7, d), many = salt * inside * (surf * (exp(-old * 30.) * .95 + exp(-old * 4.6) * .62) + smoothstep(.2, .0, d) * .62) + smoothstep(.69, .8, a1 * .6 + a2 * .42) * .5 * smoothstep(2., 6., d) * salt; // where foam is: on the breaking waves and behind them, at the edge, here and there far out
        float foam = 0.; if (many > .02) { float la = texture(uSurf, vec3(W / 3.4 + vec2(a1, a2) * .22, 7.)).a * .62 + texture(uSurf, vec3(W.yx / 1.3 + a2 * .2, 7.)).a * .38; foam = smoothstep(1.02 - many, 1.34 - many, la + .12) * smoothstep(.0, .3, many); }
        vec3 toEye = normalize(cameraPosition - vP); float run = max(0., d) * (1. + 1. / sqrt(1. - (1. - toEye.y * toEye.y) * .565)); vec3 T = exp(-mix(vec3(.62, .34, .46), vec3(.36, .082, .07), salt) * run); // what is left of the light that goes down to the bottom and comes back up: red is lost first
        vec3 sand = mix(vec3(.3, .27, .18), vec3(.46, .4, .3), salt), scat = mix(vec3(.018, .045, .032), vec3(.006, .05, .075), salt) * (1. + 1.6 * max(0., sl.x * 1.2 + sl.y)); float a = max(.02, 1. - T.r); // the picture below can only be dimmed, so the colour that the sand still sends is added
        diffuseColor = vec4(mix((sand * (T - T.r) + scat * (1. - T)) / a, vec3(.86, .89, .9), foam), mix(a, 1., foam * .93)); float edge = smoothstep(-.03, .09, d);`)
        .replace('#include <normal_fragment_maps>', 'bool below = cameraPosition.y < 0.; normal = normalize((viewMatrix * vec4(-sl.x, 1., -sl.y, 0.)).xyz) * (below ? -1. : 1.); { vec3 ev = normalize(vViewPosition); float vd = dot(normal, ev), least = .5 * max(0., dot(ev, (viewMatrix * vec4(0., below ? -1. : 1., 0., 0.)).xyz)) + .015; if (vd < least) normal = normalize(normal + ev * (least - vd)); } /* a side that looks away from you is hidden behind its wave */').replace('#include <lights_phong_fragment>', '#include <lights_phong_fragment>\n material.specularShininess = mix(620., 110., smoothstep(.03, .6, fp)); material.specularStrength = 1. - foam;').replace('#include <opaque_fragment>', `vec3 eye = normalize(vViewPosition); float fr = (.02 + .98 * pow(1. - clamp(dot(eye, normal), 0., 1.), 5. * exp(-2.69 * rough)) / (1. + 22.7 * pow(rough, 1.5))) * (1. - foam); vec3 rd = inverseTransformDirection(reflect(-eye, normal), viewMatrix); rd.y = abs(rd.y) + rough * .55; // the sky in the water; waves too small to see turn it up
        float away = smoothstep(.12, .9, fp); rd += vec3(a1 - .5, (a2 - .5) * .24, a1 * .7 - a2 + .15) * .9 * away; rd.y = max(rd.y, .02); // far away every dot holds many waves, and each shows another piece of the sky
        vec3 sk = see(normalize(rd)); if (away > .01) sk = mix(sk, sk * .3 + see(normalize(rd + vec3(.1, .13, -.07))) * .35 + see(normalize(rd + vec3(-.13, .3, .1))) * .35, away); vec3 body = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; float al = 1. - (1. - fr) * (1. - diffuseColor.a); outgoingLight = (sk * fr + body * diffuseColor.a * (1. - fr) + reflectedLight.directSpecular) / max(al, .02); diffuseColor.a = al * edge;
        #ifdef USE_FOG
        if (below) { // from under the water the whole sky shrinks into a bright round window that the waves pull about; around it the surface is a mirror
          float calmd = 1. - .75 * smoothstep(3., 28., off); vec2 sb = sl * calmd; // far off, the small ripples blur together instead of glittering
          vec3 vw = inverseTransformDirection(-eye, viewMatrix), Nw = normalize(vec3(-sb.x * 1.1, 1., -sb.y * 1.1)); float co = max(.0, dot(vw, Nw)), s2 = 1.777 * (1. - co * co), win = smoothstep(1.08, .78, s2); vec3 o = 1.333 * vw + (sqrt(max(0., 1. - s2)) - 1.333 * co) * Nw; o.y = max(o.y, .02); o = normalize(o);
          vec3 mirror = fogColor * (1.08 + .35 * clamp(sb.x - sb.y, -.6, .6)) + fogColor * .5 * smoothstep(.75, .98, s2) * (1. - win); // outside the window the surface mirrors the water below, a little lighter near its rim
          outgoingLight = mix(mirror, (see(o) * vec3(.55, .85, .88) + uSunC * pow(max(0., dot(o, uSunD)), 160.) * vec3(1.2, 1.6, 1.5)) * .85, win) * (1. - foam * .45); diffuseColor.a = 1.; }
        #endif
        #include <opaque_fragment>`);
    };
    const g = new THREE.PlaneGeometry(WORLD * 1.3, WORLD * 1.3, 40, 40); g.rotateX(-Math.PI / 2); const water = new THREE.Mesh(g, m); water.renderOrder = 1; this.s.add(water);
    const ring = new THREE.Mesh(new THREE.RingGeometry(WORLD * .63, 1700, 48), new THREE.MeshLambertMaterial({ color: 0x1d6f95 })); ring.rotation.x = -Math.PI / 2; ring.position.y = -.35; this.s.add(ring);
  }
  sky() { const U = this.skyU = { uMoon: { value: V(0, 1, 0) }, uNight: { value: 0 } }; this.dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), domeMat(U)); this.dome.renderOrder = 9; this.dome.frustumCulled = false; this.s.add(this.dome); this.sd = V(0, 1, 0); this.sunC = new THREE.Color(); this.ambC = new THREE.Color(); this.fogC = new THREE.Color(); this.lum = 1; this.exposure = 1; } // drawn last, only where nothing stands before it
  light(dt = 0) { // everything that depends on the hour: where sun and moon stand, what the air leaves of their light, and what the sky gives to the shade
    const h = this.hour % 24, a = (h - 6) / 12 * Math.PI, S = SKY.uSunD.value.set(Math.cos(a) * .86, Math.sin(a), .42 + .15 * Math.cos(a)).normalize(), U = this.skyU, night = this.night = U.uNight.value = clamp((.03 - S.y) / .2), gl = this.gloom, fl = this.rain?.flash ?? 0, bolt = fl > .55 || fl > .2 && fl < .4 ? fl : 0;
    U.uMoon.value.set(-Math.cos(a) * .8, Math.max(.35, -Math.sin(a)), .45).normalize(); const moon = night > .5; this.sd.copy(moon ? U.uMoon.value : S); if (this.sd.y < .2) { this.sd.y = .2; this.sd.normalize(); }
    if (this.air.update(dt, S, gl) || this.dark !== night || !this.knows) { // sunlight after its way through the air; the light of the whole sky, gathered from every side
      this.dark = night; this.knows = true; const s = [S.x, S.y, S.z], t = through(s); this.sunC.setRGB(t[0] * SUN, t[1] * SUN, t[2] * SUN); NITE.forEach((c, i) => SKY.uNite.value[i].setRGB(c[0] * night * 1.5, c[1] * night * 1.5, c[2] * night * 1.5)); const N = SKY.uNite.value, sh = this.probe.sh, B = [], up = new THREE.Color(0, 0, 0), q = V(0, 0, 0), c = new THREE.Color(), k = 12.566 / ROUND.length, sl = Math.max(0, S.y), L = []; sh.zero();
      for (const d of ROUND) if (d[1] > 0) { const e = air(d, s), n = d[1] < .2 ? N[0] : d[1] < .6 ? N[1] : N[2]; c.setRGB(e[0] + n.r, e[1] + n.g, e[2] + n.b); L.push([d, c.clone()]); up.r += c.r * d[1] * k; up.g += c.g * d[1] * k; up.b += c.b * d[1] * k; }
      const cl = this.cloudC ??= new THREE.Color(); cl.setRGB(this.sunC.r * .12 + up.r * .16, this.sunC.g * .12 + up.g * .16, this.sunC.b * .12 + up.b * .16); this.ambC.copy(up).multiplyScalar(.3183); SKY.uAmb.value.copy(up).multiplyScalar(.36);
      for (const [d, e] of L) { e.lerp(cl, .3); THREE.SphericalHarmonics3.getBasisAt(q.set(...d), B); for (let j = 0; j < 9; j++) sh.coefficients[j].add(V(e.r, e.g, e.b).multiplyScalar(B[j] * k)); } // a third of it is clouds
      const m = moon ? .5 * this.sd.y : 0, G = [this.sunC.r * sl + up.r + MOON.r * m, this.sunC.g * sl + up.g + MOON.g * m, this.sunC.b * sl + up.b + MOON.b * m], E = [G[0] * .05, G[1] * .052, G[2] * .026]; for (const d of ROUND) if (d[1] <= 0) { THREE.SphericalHarmonics3.getBasisAt(q.set(...d), B); for (let j = 0; j < 9; j++) sh.coefficients[j].add(V(...E).multiplyScalar(B[j] * k)); } // the land throws a little back
      this.vProbe.sh.copy(sh); this.lum = G[0] * .25 + G[1] * .65 + G[2] * .1; const F = [[S.z, -S.x], [-S.z, S.x], [-S.x, -S.z], [S.x, S.z]].map(([x, z]) => { const l = Math.hypot(x, z) || 1; return air([x / l * .999, .045, z / l * .999], s); }); this.fogC.setRGB(...[0, 1, 2].map(i => (F[0][i] + F[1][i] + F[2][i] * 1.2 + F[3][i] * .5) / 3.7 + N[0].toArray()[i])); this.clear = [this.probe.sh.clone(), this.fogC.clone(), this.lum];
    }
    const dip = Math.abs(clamp((night - .2) / .6) * 2 - 1); if (moon) { this.sun.color.copy(MOON); this.sun.intensity = .5 * dip; } else { this.sun.color.copy(this.sunC); const m = Math.max(.001, this.sun.color.r, this.sun.color.g); this.sun.color.multiplyScalar(1 / m); this.sun.intensity = m * (night > 0 ? dip : 1); }
    SKY.uSunC.value.copy(this.sunC); SKY.uSunC.value.r += MOON.r * .1 * night; SKY.uSunC.value.g += MOON.g * .1 * night; SKY.uSunC.value.b += MOON.b * .1 * night; SKY.uWet.value = gl; let lum = this.lum; this.fog.color.copy(this.fogC); this.probe.intensity = this.vProbe.intensity = 1; this.hemi.intensity = this.vHemi.intensity = 0;
    if (gl > 0 || bolt) { // clouds in front of the sun, and a flash of lightning
      const l = (this.ambC.r * .3 + this.ambC.g * .55 + this.ambC.b * .15 + this.lum * .045) * (1 - .25 * gl), G = SKY.uGrey.value.setRGB(l * .94 + bolt * .5, l + bolt * .5, l * 1.07 + bolt * .55); this.sun.intensity *= 1 - gl * .93; this.sun.color.lerp(WHITE, gl * .6); this.probe.intensity = this.vProbe.intensity = 1 - gl * .55; for (const h of [this.hemi, this.vHemi]) { h.intensity = gl * 2.2 + bolt * 3; h.color.copy(G); h.groundColor.copy(G).multiplyScalar(.3); } this.fog.color.lerp(G, gl); lum *= 1 - gl * .68; if (!this.under) { this.fog.near = 90 - 70 * gl; this.fog.far = FAR - (FAR - 250) * gl; }
    } else if (!this.under) { this.fog.near = 90; this.fog.far = FAR; }
    this.sun.intensity *= SOFT[0]; this.sun.color.lerp(WHITE, .2); this.probe.intensity *= SOFT[1]; this.vProbe.intensity *= SOFT[1]; // a friendly light: the sun is gentle and the shade is bright, so that shapes are easy to see
    this.vSun.color.copy(this.sun.color); this.vSun.intensity = this.sun.intensity; if (this.under) { this.fog.color.setRGB(.012, .12, .15).multiplyScalar(.25 + lum * .4); this.sun.color.multiply(DEEP); this.probe.intensity *= .7; } this.r.setClearColor(this.fog.color);
    const want = Math.min(3.4, .9 * Math.pow(4.6 / Math.max(.02, lum), .62)) * this.den(); this.exposure = dt ? this.exposure + (want - this.exposure) * Math.min(1, dt * 1.5) : want; // the eye gets used to the dark, but not quite
  }
  plants() {
    const c = new THREE.Color(), by = {}; this.blocks = []; this.stumps = {}; this.close = {}; // plain versions are drawn in blocks, the few things close by are drawn finely
    for (const n of this.w.nodes) (by[this.kind(n) + Math.floor(n.x / BLOCK) + ',' + Math.floor(n.z / BLOCK)] ??= []).push(n);
    for (const l of Object.values(by)) {
      const t = l[0].t, green = NODES[t].tree || NODES[t].pick, small = !NODES[t].tree && !t.endsWith('_part'), mk = far => { const m = new THREE.InstancedMesh(M.nodeGeo(this.kind(l[0]), far), M.leafy(t) ? small ? M.TSMALL : M.TFAR : small ? ASMALL : AFAR, l.length); m.receiveShadow = true; this.s.add(m); return m; }, far = mk(true), haze = t === 'oak' || t === 'pine' ? mk(2) : null; if (haze) haze.instanceMatrix = far.instanceMatrix;
      l.forEach((n, i) => { n.ix = i; n.nx = -1; n.mesh = far; far.setMatrixAt(i, this.nodeMat(n)); const k = .86 + (n.i * 37 % 100) / 360; far.setColorAt(i, c.setRGB(k * (green ? .94 + n.i % 7 * .025 : 1), k, k * (green ? .9 + n.i % 5 * .03 : .99))); });
      far.computeBoundingSphere(); if (haze) { haze.instanceColor = far.instanceColor; haze.boundingSphere = far.boundingSphere; } this.blocks.push({ far, haze, ball: far.boundingSphere, small });
    }
    const junk = {}; for (const o of this.w.litter ?? []) (junk[o.k + Math.floor(o.x / BLOCK) + ',' + Math.floor(o.z / BLOCK)] ??= []).push(o); // rubbish: only to look at
    for (const l of Object.values(junk)) { const m = new THREE.InstancedMesh(M.litterGeo(l[0].k), M.nodeMat('drum'), l.length); m.receiveShadow = true; this.s.add(m);
      l.forEach((o, i) => { tmp.position.set(o.x, o.y - .01, o.z); tmp.rotation.set(0, o.r, 0); tmp.quaternion.premultiply(this.tilt(o.x, o.z, .5)); tmp.scale.setScalar(1); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); const k = .8 + (i * 37 % 100) / 400; m.setColorAt(i, c.setRGB(k, k, k)); });
      m.computeBoundingSphere(); this.blocks.push({ far: m, ball: m.boundingSphere, small: true }); }
    const sway = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); // seaweed: the higher a point, the further the water moves it
    sway.onBeforeCompile = s => { s.uniforms.uT = M.TIME; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; { vec4 o = instanceMatrix * vec4(0., 0., 0., 1.); float k = max(0., position.y); k *= k; float ph = uT * .85 + o.x * .37 + o.z * .23 + position.y * 1.3; transformed.x += sin(ph) * .1 * k; transformed.z += cos(ph * .77 + 1.3) * .08 * k; }'); };
    const bed = {}; for (const o of this.w.weeds ?? []) (bed[o.k + Math.floor(o.x / BLOCK) + ',' + Math.floor(o.z / BLOCK)] ??= []).push(o);
    for (const l of Object.values(bed)) { const m = new THREE.InstancedMesh(M.weedGeo(l[0].k), sway, l.length); this.s.add(m);
      l.forEach((o, i) => { tmp.position.set(o.x, o.y - .03, o.z); tmp.rotation.set(0, o.r, 0); tmp.scale.set(o.s, o.s * o.t, o.s); tmp.updateMatrix(); m.setMatrixAt(i, tmp.matrix); });
      m.computeBoundingSphere(); this.blocks.push({ far: m, ball: m.boundingSphere, small: true }); }
    this.cells = new Map(); this.lawn = new Map();
  }
  put(n, m) { // moves one tree, rock or bush, in both versions
    n.mesh.setMatrixAt(n.ix, m); n.mesh.instanceMatrix.needsUpdate = true; if (n.nx >= 0) { const c = this.close[this.kind(n)].mesh; c.setMatrixAt(n.nx, m); c.instanceMatrix.needsUpdate = true; }
  }
  near() { // chooses what is close enough to be drawn with every leaf
    const c = this.cam.position, e = EYE_AT.value, [, far, few] = NEAR[this.lean]; if (Math.hypot(c.x - e.x, c.z - e.y) < 1.5 && e.z === far) return; e.set(c.x, c.z, far, few); for (const q of Object.values(this.close)) { for (const n of q.l) n.nx = -1; q.l = []; }
    for (const n of this.w.nodes) { const t = NODES[n.t], R = t.tree || n.t.endsWith('_part') ? far : few; if (Math.abs(n.x - c.x) < R && Math.abs(n.z - c.z) < R && Math.hypot(n.x - c.x, n.z - c.z) < R) (this.close[this.kind(n)] ??= { l: [] }).l.push(n); }
    for (const [k, q] of Object.entries(this.close)) {
      if (!q.mesh || q.mesh.instanceMatrix.count < q.l.length) { if (q.mesh) { this.s.remove(q.mesh); q.mesh.dispose(); } const t = q.l[0]?.t; if (!t) continue; const m = q.mesh = new THREE.InstancedMesh(M.nodeGeo(k), M.nodeMat(t), Math.max(12, Math.ceil(q.l.length * 1.5))); m.setColorAt(0, new THREE.Color()); m.castShadow = t !== 'melon'; if (M.leafy(t)) m.customDepthMaterial = M.LEAFSHADE; m.receiveShadow = true; m.frustumCulled = false; this.s.add(m); }
      const m = q.mesh, A = m.instanceMatrix.array, C = m.instanceColor.array; q.l.forEach((n, i) => { n.nx = i; A.set(n.mesh.instanceMatrix.array.subarray(n.ix * 16, n.ix * 16 + 16), i * 16); C.set(n.mesh.instanceColor.array.subarray(n.ix * 3, n.ix * 3 + 3), i * 3); }); m.count = q.l.length; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }
  kind(n) { return n.kind ??= M.kindOf(n); }
  cell(i, j) { // the tufts of one patch, always the same ones
    const k = i * 4096 + j; let q = this.cells.get(k); if (q) return q; q = [[], [], [], [], [], []]; let a = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const put = (t, x, y, z, s, lean) => { tmp.position.set(x, y, z); tmp.rotation.set(0, r() * 6.28, 0); if (lean) tmp.quaternion.premultiply(this.tilt(x, z, .35)); tmp.scale.setScalar(s); tmp.updateMatrix(); if (t === 3) { let up = 0; for (const [a, b, d] of [[.16, .07, .02], [-.11, .13, .015], [.05, -.16, .02], [0, 0, .03]]) { const p = V(a, -d, b).applyMatrix4(tmp.matrix); up = Math.max(up, p.y - this.w.h(p.x, p.z)); } if (up) { tmp.position.y -= up + .01; tmp.updateMatrix(); } } q[t].push(...tmp.matrix.elements); }; // every stone of the group touches the ground. // lean: lies flat on a slope
    for (let e = 0; e < 13; e++) { // pebbles, shells on the beach, ferns in the woods
      const x = (i + r()) * TUFT, z = (j + r()) * TUFT, y = this.w.h(x, z), u = r(), s = r(), steep = this.w.slope(x, z); if (this.w.blocked(x, z, .2) || this.covered(x, z, .3) || this.w.inCave(x, y, z)) continue;
      if (e < 8) { if (y > .12 && y < 2.4 && steep < .4) u < .3 ? put(4, x, y, z, .7 + s * .6, true) : u < .5 && put(3, x, y - .015, z, .5 + s * 1.1, true); else if (y > -2 && (y > 26 || steep > .45 || y < 0) ? u < .45 : u < (this.w.dry(x, z) > .5 ? .3 : .07)) put(3, x, y - .02 - s * .05, z, .7 + s * 1.7, true); } else if (y > 3 && y < 27 && steep < .55 && this.w.fbm(x / 44 + 70, z / 44 + 11, 2) > .5 && this.w.dry(x, z) < .2) put(5, x, y - .02, z, .65 + s * .7);
    }
    for (let e = 0; e < 112; e++) {
      const x = (i + r()) * TUFT, z = (j + r()) * TUFT, y = this.w.h(x, z), n = this.w.fbm(x / 26 + 3, z / 26 + 8, 2), u = r(), s = r(), yaw = r() * 6.28; if (y < (this.w.inland(x, z) < 48 ? 2.5 : 1) + n * .5 || y > 28 || this.w.dry(x, z) > .3 || this.w.road(x, z) < 5 || (n < .42 && u < .5) || this.w.slope(x, z) > .62 || this.w.blocked(x, z, .1) || this.covered(x, z, .22) || this.w.inCave(x, y, z)) continue;
      tmp.position.set(x, y - .02, z); tmp.rotation.set(0, yaw, 0); tmp.scale.setScalar(.75 + s * .6); tmp.updateMatrix(); { const E = tmp.matrix.elements, gx = (this.w.h(x + .4, z) - this.w.h(x - .4, z)) / .8, gz = (this.w.h(x, z + .4) - this.w.h(x, z - .4)) / .8; E[1] = gx * E[0] + gz * E[2]; E[9] = gx * E[8] + gz * E[10]; } /* the tuft follows the slope, its blades stay upright */ q[u > .93 ? 2 : u > .5 ? 1 : 0].push(...tmp.matrix.elements);
    }
    if (this.cells.size > 900) this.cells.clear(); this.cells.set(k, q); return q;
  }
  covered(x, z, R) { for (const s of this.slabs.values()) if (s.q ? Math.hypot(s.x - x, s.z - z) < s.q + R * .4 : Math.abs(s.x - x) < 1.5 + R && Math.abs(s.z - z) < 1.5 + R) return true; return false; } // is something built here?
  slab(id, s) { // nothing grows under a platform, a chest, a bed
    const old = this.slabs.get(id), at = s ?? old; if (!at) return; if (s) this.slabs.set(id, { x: s.x, z: s.z, q: s.k === 'foundation' ? 0 : STRUCTS[s.k].r }); else this.slabs.delete(id); this.built++;
    const a = v => Math.floor((v - 2) / TUFT), b = v => Math.floor((v + 2) / TUFT); for (let i = a(at.x); i <= b(at.x); i++) for (let j = a(at.z); j <= b(at.z); j++) { this.cells.delete(i * 4096 + j); const q = this.lawn.get(Math.floor(i / 3) * 4096 + Math.floor(j / 3)); if (q) q.old = true; }
  }
  turf(i, j) { // one piece of lawn, 3 x 3 patches, as one object: what is behind your back is not drawn
    const k = i * 4096 + j, L = [[], [], [], [], [], []]; this.mow(k); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) this.cell(i * 3 + a, j * 3 + b).forEach((v, t) => L[t].push(v));
    const S = TUFT * 3, x = (i + .5) * S, z = (j + .5) * S, q = { x, z, l: [] }; this.lawn.set(k, q); this.tuftGeo ??= [M.grassGeo(0), M.grassGeo(1), M.grassGeo(2), M.pebbleGeo(0), M.pebbleGeo(1), M.fernGeo()]; this.farTuft ??= [0, 1, 2].map(k => M.grassGeo(k, true));
    L.forEach((vs, t) => {
      const n = vs.reduce((s, v) => s + v.length, 0) / 16; if (!n) return; const m = new THREE.InstancedMesh(this.tuftGeo[t], t === 3 || t === 4 ? GROUND : GRASS, n), A = m.instanceMatrix.array; let a = 0, e = n, lo = 9e9, hi = -9e9;
      for (const v of vs) for (let o = 0; o < v.length; o += 16) { const f = v[o + 12] * 1.37 + v[o + 14] * 2.11, at = f - Math.floor(f) < .5 ? a++ : --e; for (let c = 0; c < 16; c++) A[at * 16 + c] = v[o + c]; lo = Math.min(lo, v[o + 13]); hi = Math.max(hi, v[o + 13]); } // those that are seen from far away come first
      m.boundingSphere = new THREE.Sphere(V(x, (lo + hi) / 2, z), Math.hypot(S * .71, (hi - lo) / 2) + 1); m.receiveShadow = true; m.userData = { all: n, wide: a, t }; this.s.add(m); q.l.push(m);
    });
  }
  mow(k) { const q = this.lawn.get(k); if (q) { for (const m of q.l) { this.s.remove(m); m.dispose(); } this.lawn.delete(k); } }
  grass() { // grows around the player. In each frame a little of the next piece is prepared, so walking on never stops the picture
    const c = this.cam.position, S = TUFT * 3, F = FADE.value, R = F + S * .72, a = Math.floor(c.x / S), b = Math.floor(c.z / S), N = Math.ceil(R / S); let next = null, best = 1e9;
    for (const [k, q] of this.lawn) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d > R + 30) { this.mow(k); continue; } const wide = d - S * .72 > F * .5; for (const m of q.l) { m.visible = d < R; m.count = wide ? m.userData.wide : m.userData.all; if (m.userData.t < 3) m.geometry = wide ? this.farTuft[m.userData.t] : this.tuftGeo[m.userData.t]; } }
    for (let i = a - N; i <= a + N; i++) for (let j = b - N; j <= b + N; j++) { const d = Math.hypot((i + .5) * S - c.x, (j + .5) * S - c.z), q = this.lawn.get(i * 4096 + j); if (d > R + 14 || (q && !q.old)) continue; if (q || d < S) this.turf(i, j); else if (d < best) { best = d; next = [i, j]; } }
    if (next) { for (let e = 0; e < 9; e++) { const i = next[0] * 3 + e % 3, j = next[1] * 3 + Math.floor(e / 3); if (!this.cells.has(i * 4096 + j)) return this.cell(i, j); } this.turf(...next); }
  }
  places() { // caves, ruins, wrecks, cars, boulders
    this.spots = this.w.sites.map(s => { const car = s.t === 'car', cave = s.t === 'cave', m = new THREE.Mesh(car || cave ? undefined : M.siteGeo(s, (x, z) => this.w.h(x, z)), M.siteMat(s)); if (car || cave) { m.userData = { s }; m.visible = false; } /* cars and caves follow a moment later */ if (cave) M.caveGeo(s.den).then(g => { m.geometry = m.userData.far = g; this.wideAt = this.beat = null; }); m.position.set(s.x, s.y, s.z); m.rotation.y = s.rot; m.scale.setScalar(s.s); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); this.s.add(m); return m; });
  }
  tilt(x, z, R) { const h = (a, b) => this.w.h(x + a, z + b); return new THREE.Quaternion().setFromUnitVectors(UP, V(h(-R, 0) - h(R, 0), 2 * R, h(0, -R) - h(0, R)).normalize()); } // how the ground leans
  nodeMat(n) { if (!n.alive) return ZERO; if (n.lie) { const s = Math.sin(n.rot), c = Math.cos(n.rot); tmp.position.set(n.x - s * .44 * n.s, n.y + .27 * n.s, n.z - c * .44 * n.s); tmp.rotation.set(Math.PI / 2, n.rot, 0, 'YXZ'); tmp.scale.setScalar(n.s); tmp.updateMatrix(); tmp.rotation.order = 'XYZ'; return tmp.matrix; } // a drum on its side, its middle where the node is
    const part = n.t.endsWith('_part'), rock = NODES[n.t].g === 1 || (NODES[n.t].g === 3 && !n.up); tmp.position.set(n.x, n.y - (n.up ? 0 : NODES[n.t].tree ? .05 : part ? .2 : NODES[n.t].g === 1 ? .12 + this.w.slope(n.x, n.z) * .3 : rock ? .05 : .1), n.z); tmp.rotation.set(0, n.rot, 0); if (part || rock) tmp.quaternion.premultiply(n.tilt ??= this.tilt(n.x, n.z, part ? 1.7 : rock && NODES[n.t].g === 1 ? 1 : .42)); if (NODES[n.t].tree) { const [a, b] = n.girth ??= M.girth(n); tmp.scale.set(n.s * a, n.s * b, n.s * a); } else tmp.scale.setScalar(n.s); tmp.updateMatrix(); return tmp.matrix; } // rocks lean with the slope and sink into it
  stump(n, on) { const t = this.stumps[n.t] ??= new Copies(this.s, M.stumpGeo(n.t), M.PLANT, null, 32); if (!on) return t.drop(n.i); tmp.position.set(n.x, n.y - .05, n.z); tmp.rotation.set(0, n.rot, 0); tmp.scale.setScalar(n.s); tmp.updateMatrix(); t.set(n.i, tmp.matrix); }
  node(n, dir) { // changed: grown back or used up
    const tree = NODES[n.t].tree; this.put(n, this.nodeMat(n)); if (tree) this.stump(n, !n.alive);
    if (dir === undefined || Math.hypot(n.x - this.cam.position.x, n.z - this.cam.position.z) > 140) return;
    if (!n.alive && tree) { // cracks, tips slowly, falls faster and faster, bounces, lies there and sinks away
      const g = new THREE.Group(), t = new THREE.Mesh(M.nodeGeo(this.kind(n)), M.nodeMat(n.t)), T = 6.5, D = 1.9, sx = Math.sin(dir), sz = Math.cos(dir), tilt = clamp(Math.atan2(n.y + .4 - this.w.h(n.x + sx * 7, n.z + sz * 7), 7), -.5, .5); let down = false;
      t.castShadow = true; if (M.leafy(n.t)) t.customDepthMaterial = M.LEAFSHADE; t.rotation.y = n.rot - dir; { const [a, b] = M.girth(n); t.scale.set(n.s * a, n.s * b, n.s * a); } t.position.y = -.4; g.add(t); g.rotation.order = 'YXZ'; g.position.set(n.x, n.y + .38, n.z); g.rotation.y = dir; this.s.add(g);
      this.things.push({ o: g, t: T, f: (o, left) => {
        const q = T - left, k = Math.min(1, q / D), end = Math.PI / 2 + tilt - .04; o.rotation.x = q < D ? end * (k * .06 + k ** 3.4 * .94) : end - Math.abs(Math.sin((q - D) * 7)) * .055 * Math.exp(-(q - D) * 4); o.rotation.z = q < D ? Math.sin(q * 24) * .008 * (1 - k) : 0;
        if (q > D && !down) { down = true; for (let i = 2; i < 10; i += 1.6) this.burst(n.x + sx * i, this.w.h(n.x + sx * i, n.z + sz * i) + .3, n.z + sz * i, i > 5 ? 0x5d8f3c : 0xa58a5e, 7, 2.6, .1); this.onFall?.(n); } if (left < 1.6) o.position.y = n.y + .38 - (1 - left / 1.6) * 2.4;
      } });
    } else if (!n.alive && NODES[n.t].g === 1) this.shatter(n); else if (!n.alive) { const q = NODES[n.t], big = q.hp > 300; this.burst(n.x, n.y + .6, n.z, q.metal ? 0x6f6a64 : q.pick ? 0x77b843 : q.g === 1 ? 0x8d9294 : 0xa87745, q.g === 3 ? 26 : big ? 44 : 16, big ? 5 : 3.2, q.g === 3 ? .13 : big ? .2 : .09); }
    else if (tree) { const T = 1.4, put = k => { this.nodeMat(n); tmp.scale.multiplyScalar(k); tmp.updateMatrix(); if (n.alive) this.put(n, tmp.matrix); }; this.things.push({ o: null, t: T, f: (o, t) => { const k = 1 - t / T; put(Math.max(.05, k * (2 - k))); }, end: () => put(1) }); }
  }

  // A rock or an ore vein goes to pieces: they lie where the rock was for a blink, fly apart, tumble, bounce over the ground, come to rest and sink away
  shatter(n) {
    const s = n.s, near = Math.hypot(n.x - this.cam.position.x, n.z - this.cam.position.z) < 60, N = near ? 19 : 8, R = Math.random, dust = { stone: 0xb9bcb8, iron: 0xa58d7e, sulfur: 0xcdbf86 }[n.t], g = new THREE.Group(), l = [], T = 5.2; g.position.set(0, 0, 0);
    for (let i = 0; i < N; i++) {
      const u = 1 - 1.75 * (i + .5) / N, a = i * 2.39996 + n.rot, q = Math.sqrt(Math.max(0, 1 - u * u)), k = (i % 4 === 3 ? .42 : .6) * s, m = new THREE.Mesh(M.chunkGeo(n.t, i % M.CHUNKS), M.nodeMat(n.t)), r = (i < 9 ? .31 : .17) * (.75 + R() * .5) * s * (near ? 1 : 1.35);
      const x = Math.cos(a) * q * k, z = Math.sin(a) * q * k, y = (.42 + u * .62) * s; m.castShadow = m.receiveShadow = true; m.scale.setScalar(r); m.position.set(n.x + x, n.y + Math.max(.1, y), n.z + z); m.rotation.set(R() * 6.3, R() * 6.3, R() * 6.3); g.add(m);
      const f = 1.5 + R() * 2.6; l.push({ m, r: r * .62, vx: Math.cos(a) * q * f * 1.15 + (R() - .5), vy: 1.2 + R() * 2.9 + Math.max(0, u) * 1.4, vz: Math.sin(a) * q * f * 1.15 + (R() - .5), w: new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), sp: 4 + R() * 9, rest: 0, late: R() * .8 });
    }
    this.s.add(g); let t = T; const turn = new THREE.Quaternion();
    this.things.push({ o: g, t: T, f: (o, left) => {
      const dt = Math.min(.05, t - left); t = left; for (const c of l) {
        const p = c.m.position; if (!c.rest) {
          c.vy -= 11.5 * dt; p.x += c.vx * dt; p.y += c.vy * dt; p.z += c.vz * dt; c.m.quaternion.premultiply(turn.setFromAxisAngle(c.w, c.sp * dt)); const h = this.w.h(p.x, p.z) + c.r;
          if (p.y < h) { p.y = h; const e = .6, nx = (this.w.h(p.x - e, p.z) - this.w.h(p.x + e, p.z)) / 2 / e, nz = (this.w.h(p.x, p.z - e) - this.w.h(p.x, p.z + e)) / 2 / e; if (c.vy < -1.3) { c.vy *= -.34; c.vx = c.vx * .62 + nx * 1.6; c.vz = c.vz * .62 + nz * 1.6; } else { const k = Math.exp(-dt * 5); c.vy = 0; c.vx = c.vx * k + nx * dt * 6; c.vz = c.vz * k + nz * dt * 6; } const v = Math.hypot(c.vx, c.vz); c.w.set(c.vz, 0, -c.vx).normalize(); c.sp = v / c.r * .8; if (v < .16 || T - t > 3) c.rest = 1; } // it rolls on over the ground, downhill if there is a hill
        }
        const gone = clamp((1.7 - t + c.late * .6) / 1.2); if (gone) p.y -= dt * c.r * 2.2;
      }
    } });
    for (let i = 0; i < 3; i++) this.burst(n.x, n.y + (.3 + i * .35) * s, n.z, i ? dust : 0x8d9294, near ? 16 : 7, 3.4, .055); this.puff(n.x, n.y + .5 * s, n.z, dust, near ? 16 : 6);
  }
  puff(x, y, z, color, n) { // dust that hangs in the air for a moment
    const c = new THREE.Color(color); for (let i = 0; i < n; i++) { const b = this.bits.l[this.bits.i], a = Math.random() * 6.283, k = .4 + Math.random() * 1.5; Object.assign(b, { t: .5 + Math.random() * .6, x: x + Math.cos(a) * .5, y: y + (Math.random() - .3) * .6, z: z + Math.sin(a) * .5, vx: Math.cos(a) * k, vy: .3 + Math.random() * .8, vz: Math.sin(a) * k, s: .07 + Math.random() * .09, g: .5 }); this.bits.m.setColorAt(this.bits.i, c); this.bits.i = (this.bits.i + 1) % 320; } this.bits.m.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------ structures
  setOf(k, m, s) { const a = Math.floor(s.x / 90), b = Math.floor(s.z / 90), key = `${k}${m}|${a},${b}`; let c = this.sets.get(key); if (!c) { c = new Copies(this.s, M.pieceGeo(k, m), m === 2 || k.endsWith('_lock') || k.endsWith('_code') ? M.METAL : M.PLANT, new THREE.Sphere(V((a + .5) * 90, s.y, (b + .5) * 90), 85)); this.sets.set(key, c); } return c; }
  struct(s) {
    this.unstruct(s.s); const m = s.m ?? 0, o = tmp; o.scale.setScalar(1); o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.g ? (s.k === 'stairs' ? -s.g[3] * Math.PI / 2 : s.g[3] === 1 ? -Math.PI / 2 : 0) : s.r ?? 0, 0);
    if (s.k === 'door') { o.position.x += s.g[3] === 0 ? -.65 : 0; o.position.z += s.g[3] === 1 ? -.65 : 0; if (s.open) o.rotation.y += s.g[3] === 0 ? -Math.PI / 2 : Math.PI / 2; }
    o.updateMatrix(); if (isFence(s.k)) { SHEAR.identity().elements[1] = this.w.tilt(s); o.matrix.multiply(SHEAR); } const l = [this.setOf(s.k === 'gate' && s.open ? 'gate_open' : s.k, m, s)]; l[0].set(s.s, o.matrix); if (s.k === 'foundation' || (!s.g && s.k !== 'net' && s.k !== 'ladder' && s.k !== 'torch' && !isFence(s.k))) this.slab(s.s, s); if (s.lock && !(s.k === 'gate' && s.open)) { l.push(this.setOf(s.k + (s.lock === 2 ? '_code' : '_lock'), 0, s)); l[1].set(s.s, o.matrix); } this.structs.set(s.s, l);
    if (s.lit) this.lit(s, true); if (s.k === 'torch') this.lit(s, true); if (s.k === 'coop' || s.k === 'net' || s.k === 'collector') this.coop(s, s.n);
  }
  unstruct(id) { const l = this.structs.get(id); if (!l) return; for (const c of l) c.drop(id); this.structs.delete(id); this.slab(id); this.lit({ s: id }, false); this.coop({ s: id }, null); }
  coop(s, n) { // the birds and eggs inside: [hens, roosters, eggs]
    const old = this.coops.get(s.s); if (old) { this.s.remove(old.g); this.coops.delete(s.s); } if (!n || (n !== +n && !(n[0] + n[1] + n[2]))) return;
    if (s.k === 'collector') { const g = new THREE.Mesh(this.discGeo ??= new THREE.CircleGeometry(.385, 24).rotateX(-Math.PI / 2), this.discMat ??= new THREE.MeshPhongMaterial({ color: 0x2f6f80, specular: 0xbfd8e4, shininess: 90 })); g.position.set(s.x, s.y + .12 + n / 100 * .7, s.z); this.s.add(g); this.coops.set(s.s, { g, l: [] }); return; } // the water in it
    if (n === +n) { const g = new THREE.Group(), l = [], y = Math.max(-.75, (this.w.h(s.x, s.z) - .1) / 2); g.position.set(s.x, y, s.z); for (let i = 0; i < Math.min(5, n); i++) { const a = new M.Animal(i % 3 === 2 ? 'salmon' : 'sardine'); a.g.scale.setScalar(.8); g.add(a.g); l.push(a); } this.s.add(g); this.coops.set(s.s, { g, l, fish: true }); return; } // fish going round in the net
    const g = new THREE.Group(), l = [], r = Math.min(2, n[1]), h = Math.min(6 - r, n[0]); g.position.set(s.x, s.y, s.z); g.rotation.y = s.r ?? 0;
    for (let i = 0; i < r + h; i++) { const a = new M.Animal(i < r ? 'rooster' : 'chicken'); a.home = [.3 + (i % 2) * .42, (Math.floor(i / 2) - 1) * .42]; a.g.position.set(a.home[0], .04, a.home[1]); a.g.scale.setScalar(.72); a.g.rotation.y = i * 2.1; g.add(a.g); l.push(a); }
    for (let i = 0; i < Math.min(7, n[2]); i++) { const e = M.itemMesh('raw_egg'); e.scale.setScalar(.6); e.position.set(.12 + (i % 3) * .08, .06, .48 + Math.floor(i / 3) * .08); e.rotation.x = 1.4; g.add(e); } this.s.add(g); this.coops.set(s.s, { g, l });
  }
  lit(s, on) { if (on && s.k === 'recycler') return; const f = this.flames.get(s.s); if (on && !f) { /* a recycler runs without a fire */ const m = new THREE.Mesh(M.flameGeo(), M.FLAME); m.renderOrder = 4; m.position.set(s.x, s.y + (s.k === 'smelter' ? .14 : .05), s.z); m.userData.fire = { campfire: 1, smelter: .55 }[s.k] ?? .8; m.scale.setScalar(.85); if (s.k === 'torch') { m.position.set(s.x + Math.sin(s.r) * M.TORCH.z, s.y + M.TORCH.y - .16, s.z + Math.cos(s.r) * M.TORCH.z); m.scale.setScalar(.3); } if (s.k === 'smelter') { m.position.x += Math.sin(s.r) * .66; m.position.z += Math.cos(s.r) * .66; m.scale.setScalar(.42); } m.userData.k = m.scale.x; this.s.add(m); this.flames.set(s.s, m); } else if (!on && f) { this.s.remove(f); this.flames.delete(s.s); } }
  showGhost(c, ok) {
    const g = this.ghost; g.visible = !!c; if (!c) return; g.geometry = M.pieceGeo(c.k, 0); g.material.color.set(ok ? 0x8ff0a8 : 0xff7a66);
    const s = { ...c, x: c.x, z: c.z }; if (c.g) { const e = ['wall', 'doorway', 'window', 'door'].includes(c.k); s.x = c.g[0] * 3 + (e && c.g[3] === 1 ? 0 : 1.5); s.z = c.g[1] * 3 + (e && c.g[3] === 0 ? 0 : 1.5); }
    g.position.set(s.x, s.y + .01, s.z); g.rotation.y = c.g ? (c.k === 'stairs' ? -c.g[3] * Math.PI / 2 : c.g[3] === 1 ? -Math.PI / 2 : 0) : c.r; g.rotation.z = isFence(c.k) ? Math.atan(this.w.tilt(c)) : 0; if (c.k === 'door') { if (c.g[3] === 0) g.position.x -= .65; else g.position.z -= .65; }
  }
  bag(b) {
    if (this.bags.has(b[0])) return;
    if (b[4]) { // loose loot jumps out and lies around, one model for each kind of thing
      const g = new THREE.Group(); g.position.set(b[1], b[2], b[3]); g.userData = { loose: true, t: 0 };
      b[4].forEach((id, i) => { const o = new THREE.Group(), q = M.itemMesh(id), a = i / b[4].length * 6.283 + b[0], w = b[4].length > 1 ? .62 : 0, x = Math.cos(a) * w, z = Math.sin(a) * w; q.castShadow = true; q.scale.setScalar(['tool', 'gun'].includes(ITEMS[id].kind) ? 1 : ITEMS[id].kind === 'armor' ? .8 : 1.25); if (['tool', 'ammo'].includes(ITEMS[id].kind)) q.rotation.z = Math.PI / 2; o.add(q); const foot = new THREE.Box3().setFromObject(q).min.y; /* it lies on its lowest point, along the slope */ const at = (dx, dz) => Math.max(this.w.ground(b[1] + x + dx, b[3] + z + dz, b[2] + .3), -.1), G = v => Math.max(-1, Math.min(1, v)), n = new THREE.Vector3(G((at(-.45, 0) - at(.45, 0)) / .9), 1, G((at(0, -.45) - at(0, .45)) / .9)).normalize(); o.userData = { x, z, y: at(0, 0) - b[2] - foot - .01, i, lie: new THREE.Quaternion().setFromUnitVectors(UP, n) }; g.add(o); });
      this.s.add(g); this.bags.set(b[0], g); return;
    }
    const m = new THREE.Mesh(M.bagGeo(), M.PLANT); m.position.set(b[1], b[2], b[3]); m.rotation.y = b[0]; m.castShadow = true; this.s.add(m); this.bags.set(b[0], m);
  }
  knock(n, hard) { // a struck tree, rock or barrel shivers
    if (!n?.mesh || n.shaking) return; n.shaking = true; const d = NODES[n.t], T = .26, k = hard ?? (d.g === 3 ? .16 : d.tree || d.hp > 300 ? .012 : .035);
    const put = a => { if (n.alive) { this.nodeMat(n); tmp.rotation.x += Math.sin(a * 46) * a / T * k; tmp.rotation.z += Math.cos(a * 46) * a / T * k * .7; tmp.updateMatrix(); this.put(n, tmp.matrix); } };
    this.things.push({ o: null, t: T, f: (o, t) => put(t), end: () => { n.shaking = false; put(0); } });
  }
  unbag(id) { const m = this.bags.get(id); if (m) { this.s.remove(m); this.bags.delete(id); } }

  // ------------------------------------------------------------ boats
  hull(b) { let m = this.hulls.get(b.id); if (!m) { m = M.itemMesh('boat'); m.castShadow = m.receiveShadow = true; m.rotation.order = 'YXZ'; this.s.add(m); this.hulls.set(b.id, m); } return m; }
  unhull(id) { const m = this.hulls.get(id); if (m) { this.s.remove(m); this.hulls.delete(id); } }
  // rises and falls a little on the waves; people in it go along. Returns its height
  float(b) { const m = this.hull(b), t = this.time, d = Math.hypot(b.x - this.cam.position.x, b.z - this.cam.position.z), y = Math.sin(t * 1.25 + b.id) * .018 + Math.sin(t * .73 + b.id * 2.1) * .014; m.visible = d < 320; m.position.set(b.x, y, b.z); m.rotation.set(Math.sin(t * .9 + b.id) * .009 + (b.v ?? 0) * .004, b.yaw, Math.sin(t * 1.1 + b.id * 1.7) * .014 + (b.w ?? 0) * .03); return y; }

  // ------------------------------------------------------------ dynamite
  bomb([id, x, y, z, left]) { this.unbomb(id); const o = M.itemMesh('dynamite'); o.position.set(x, y, z); o.rotation.y = id; o.scale.setScalar(1.25); this.s.add(o); this.bombs.set(id, { o, left, next: 0 }); }
  unbomb(id) { const b = this.bombs.get(id); if (b) { this.s.remove(b.o); this.bombs.delete(id); } }
  boom([x, y, z]) {
    for (const [c, R, T] of [[0xfff2c0, 3.4, .22], [0xff9a3c, 4.6, .4]]) { const o = new THREE.Mesh(this.ballGeo ??= new THREE.IcosahedronGeometry(1, 4), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85, depthWrite: false })); o.position.set(x, y, z); o.scale.setScalar(.1); this.s.add(o); this.things.push({ o, t: T, f: (o, t) => { const k = 1 - t / T; o.scale.setScalar(R * (1 - (1 - k) ** 3)); o.material.opacity = .85 * (1 - k); }, end: () => o.material.dispose() }); }
    this.burst(x, y, z, 0xffb347, 40, 9, .16); this.burst(x, y, z, 0x4a3f36, 36, 6, .17); for (let i = 0; i < 4; i++) this.smoke(x, y + i * .3, z, (i % 2 - .5) * 2, 1, (i > 1) * 2 - 1, 20);
  }

  // ------------------------------------------------------------ people and animals
  entity(id, kind) {
    const o = kind === 1 ? new M.Person(undefined, true) : ANIMAL_BY_NUM[kind] === 'horse' ? new M.Horse() : new M.Animal(ANIMAL_BY_NUM[kind]); const e = { id, kind, o, hist: [], speed: 0, x: 0, y: 0, z: 0 }; this.s.add(o.g); this.ents.set(id, e); return e;
  }
  me(look, eq, held) { // your own body, for the camera behind you and for the moment you fall
    if (!this.self) { this.self = new M.Person(look); this.s.add(this.self.g); } const p = this.self; p.setLook(look); p.wear(eq); p.hold(held);
    const UP = new Set([1, 2, 8, 17].map(i => p.bones?.bones?.[i]).filter(Boolean)); p.g.traverse(o => { if (!o.isMesh || !o.material || Array.isArray(o.material)) return; let up = o.isSkinnedMesh ? 2 : 0; for (let q = o.parent; q && !o.isSkinnedMesh; q = q.parent) if (UP.has(q)) { up = 1; break; } o.material = nearCut(o.material, up); }); return p;
  }
  unentity(id) { const e = this.ents.get(id); if (e) { this.s.remove(e.o.g); e.o.free?.(); e.tag?.material.map.dispose(); this.ents.delete(id); } }
  tag(e, name, mate) { // name above the head
    const key = name + mate; if (e.tagKey === key) return; e.tagKey = key; if (e.tag) { e.o.g.remove(e.tag); e.tag.material.map.dispose(); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 56; const x = c.getContext('2d'); x.font = '700 32px Rubik, system-ui, sans-serif'; x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = 'rgba(12,28,30,.85)'; x.strokeText(name, 128, 39, 244); x.fillStyle = mate ? '#a4f26d' : '#fff'; x.fillText(name, 128, 39, 244);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = e.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: !mate, transparent: true, fog: false })); s.position.y = 2.15; s.scale.set(1.5, .33, 1); s.renderOrder = 2; e.o.g.add(s); e.mate = mate;
  }

  // ------------------------------------------------------------ effects
  burst(x, y, z, color, n = 8, sp = 2.4, size = .07) { const c = new THREE.Color(color); for (let i = 0; i < n; i++) { const b = this.bits.l[this.bits.i]; Object.assign(b, { t: .5 + Math.random() * .5, x, y, z, vx: (Math.random() - .5) * sp * 2, vy: Math.random() * sp * 1.3, vz: (Math.random() - .5) * sp * 2, s: size * (.6 + Math.random()), g: 9 }); this.bits.m.setColorAt(this.bits.i, c.clone().multiplyScalar(.8 + Math.random() * .35)); this.bits.i = (this.bits.i + 1) % 320; } this.bits.m.instanceColor.needsUpdate = true; }
  smoke(x, y, z, dx = 0, dy = 0, dz = 0, n = 14) { const c = new THREE.Color(0xe9ebe8); for (let i = 0; i < n; i++) { const b = this.bits.l[this.bits.i], k = Math.random() * 3; Object.assign(b, { t: .7 + Math.random() * .8, x, y, z, vx: dx * k + (Math.random() - .5), vy: dy * k + Math.random() * .7, vz: dz * k + (Math.random() - .5), s: .1 + Math.random() * .14, g: -.5 }); this.bits.m.setColorAt(this.bits.i, c); this.bits.i = (this.bits.i + 1) % 320; } this.bits.m.instanceColor.needsUpdate = true; }
  tracer(a, b) { const g = new THREE.BufferGeometry().setFromPoints([V(...a), V(...b)]), l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xfff4c8, transparent: true, opacity: .8 })); this.s.add(l); this.things.push({ o: l, t: .12, f: (o, t) => { o.material.opacity = t * 6; }, end: () => g.dispose() }); }
  arrow(m) { const o = M.itemMesh('arrow'); o.position.set(...m.p); this.s.add(o); this.arrows.set(m.id, { o, v: V(...m.v), t: 0 }); }
  arrowEnd(m) { const a = this.arrows.get(m.id); if (!a) return; this.arrows.delete(m.id); a.o.position.set(...m.p); if (m.s) this.things.push({ o: a.o, t: 12 }); else this.s.remove(a.o); }

  // ------------------------------------------------------------ first-person hands
  viewHands(id, sk, eq, sc = 0) {
    const key = [id, sk, sc, ...eq].join(); if (key === this.hKey) return; this.hKey = key; const G = this.hands; G.clear(); for (const b of this.handBones ?? []) b.dispose(); this.handBones = []; const it = ITEMS[id]; this.hIt = it; queueMicrotask(() => G.traverse(o => { if (o.material && !o.material.isShaderMaterial) o.material = own(o.material); }));
    // an arm whose fist is closed around the origin. fist: how the hand is turned, fore: where the forearm goes (it points to +y unturned)
    const arm = (side, fist, fore, open) => { const g = new THREE.Group(), F = new THREE.Group(), A = new THREE.Group(); F.rotation.set(...fist); A.rotation.set(...fore); g.add(F, A); for (const [geo, mat, part] of M.armParts(sk, eq, +(open ?? 0))) { if (part === 'skin') { const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; const b = new THREE.Skeleton([F, A], [new THREE.Matrix4(), new THREE.Matrix4()]); m.bind(b, new THREE.Matrix4()); (this.handBones ??= []).push(b); g.add(m); continue; } const m = new THREE.Mesh(geo, mat); if (part === 'fist') F.add(m); else { m.position.y = M.GRIP + (part === 'arm' ? M.ELBOW : 0); A.add(m); } } g.scale.x = side; return g; };
    const R = this.hr = new THREE.Group(), item = this.hItem = it ? M.itemMesh(id) : null, long = !!it?.long, H = Math.PI / 2; G.add(R); this.hl = null; this.hArrow = null; let a;
    // each kind: where the fist is, how the arm comes in, how the item sits in it
    if (it?.kind === 'gun') { R.position.set(.16, -.16, long ? -.3 : -.46); a = arm(1, long ? [.95, 0, -.25] : [1.2, 0, 0], long ? [1.65, 0, -.5] : [1.75, 0, -.28]); a.position.set(0, long ? -.026 : -.05, long ? .1 : .045); R.add(item, a); const l = this.hl = arm(-1, [.1, 0, -2.5], [-.62, 0, -2.35]); l.position.set(...(long ? [-.005, -.022, -.36] : [-.1, -.32, .08])); R.add(l); /* a pistol's other hand only comes up to load it */ this.ha = a; this.haRest = a.position.clone(); this.hlRest = l.position.clone(); this.parts = {}; for (const o of item.children) if (o.name) this.parts[o.name] = { o, at: o.position.clone() }; const r = this.hRound = M.itemMesh('cartridge'); r.scale.setScalar(.55); r.position.set(0, -.02, .01); r.visible = false; l.add(r); const at = RAIL[id]; if (sc && at) { const s = M.itemMesh('scope' + sc); s.position.set(0, at[0] - .012, at[1]); item.add(s); } } /* a scope on the rail */
    else if (it?.kind === 'bow') { R.position.set(-.08, -.08, -.62); R.rotation.z = -.35; a = arm(-1, [H, 0, 0], [1.85, 0, -.1]); item.position.z = .02; R.add(item, a); const ar = this.hArrow = M.itemMesh('arrow'); ar.rotation.x = -H; ar.position.set(.02, .02, -.1); R.add(ar); const l = this.hl = arm(1, [1.35, .3, 0], [1.75, 0, -.75]); l.position.set(.03, -.01, .2); R.add(l); }
    else if (it?.thrust) { R.position.set(.27, -.2, -.42); a = arm(1, [0, 0, -2.2], [-.75, 0, -2.25]); item.rotation.set(-H + .1, 0, .1); R.add(item, a); }
    else if (id === 'rock') { const T = { p: [0, -.16, -.45], s: 2.2, o: [.14, -.03, 0], t: [.35, -.6, .7], u: [-1, .6, 0] }; /* p: where the stone is, o: where each palm is beside it, t: where the forearm goes, u: where the palm looks */ R.position.set(...T.p); item.scale.setScalar(T.s); item.rotation.y = H; item.updateMatrixWorld(); item.position.sub(new THREE.Box3().setFromObject(item).getCenter(new THREE.Vector3())); R.add(item); /* its long side across, its middle between the palms */ this.hItem = null; for (const s of [1, -1]) { const g = arm(s, [H - .12, -.3, 0], [1.86, 0, -.32], 2), ax = new THREE.Vector3(0, 1, 0).applyEuler(g.children[1].rotation), n = new THREE.Vector3(-.023, .016, .005); ax.normalize(); n.sub(ax.clone().multiplyScalar(n.dot(ax))).normalize(); ax.x *= s; n.x *= s; const tt = new THREE.Vector3(T.t[0] * s, T.t[1], T.t[2]).normalize(), uu = new THREE.Vector3(T.u[0] * s, T.u[1], T.u[2]); uu.sub(tt.clone().multiplyScalar(uu.dot(tt))).normalize(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tt, uu, tt.clone().cross(uu)).multiply(new THREE.Matrix4().makeBasis(ax, n, ax.clone().cross(n)).transpose())); g.position.set(s * T.o[0], T.o[1], T.o[2]); R.add(g); } queueMicrotask(() => { const m = item.material, c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.defines = m.defines; c.color.setRGB(.7, .67, .62); item.material = c; }); } // a big stone held in both palms, the hands on its sides, the forearms going down and out of sight
    else if (id === 'torch') { R.position.set(.31, -.25, -.62); a = arm(1, [H - .25, 0, 0], [1.84, 0, -.3]); item.rotation.set(-.3, 0, -.16); item.scale.setScalar(.8); R.add(item, a); }
    else if (it?.kind === 'tool') { R.position.set(.25, -.19, -.5); const x = -.12; a = arm(1, [x + H - .06, 0, 0], [1.88, 0, -.3]); item.rotation.set(x, id === 'knife' || id === 'machete' ? .3 : 1.45, .06); item.scale.setScalar(it.build ? .8 : .9); R.add(item, a); }
    else if (it?.kind === 'live') { R.position.set(.02, -.285, -.64); item.scale.setScalar(.72); item.position.set(0, -.13, 0); item.rotation.set(.1, -H + .3, 0); a = arm(1, [2.3, 0, -.7], [2.3, 0, -.7]); a.children[0].rotateY(1.9); a.position.set(.11, .035, .12); const l = arm(-1, [2.2, 0, -.55], [2.2, 0, -.55]); l.children[0].rotateY(1.9); l.position.set(-.16, .06, .12); R.add(item, a, l); } // a fat hen lying across both arms
    else if (it) { R.position.set(.23, -.22, -.48); a = arm(1, [1.35, 0, .2], [1.9, 0, -.3]); const size = it.kind === 'place' ? new THREE.Box3().setFromObject(item).getSize(new THREE.Vector3()).length() : 0, k = size ? Math.min(.17, .26 / size) : it.kind === 'armor' ? .34 : it.look === 'melon' ? .42 : it.kind === 'food' ? .5 : .72; item.scale.setScalar(k); item.position.set(0, it.kind === 'place' ? .03 : .085, -.04); item.rotation.set(.2, .6, 0); R.add(item, a); }
    else { const open = [1, -1].map(s => arm(s, [1.2, .35, .16], [1.48, 0, -.3], true)), fist = arm(1, [1.55, 1.2, 0], [1.72, 0, -.3]); this.free = [...open, fist]; R.add(...this.free); } // nothing in them: both hang loose at the lower edge, and a blow makes a fist
    this.ix = item?.rotation.x ?? 0; this.hp = R.position.clone(); this.hrz = R.rotation.z;
  }
  // A reload, q from 0 to 1: the gun turns to show its side, the free hand swaps the magazine or feeds the rounds or rams the ball, and the bolt, slide or lever is worked. Returns how the whole gun moves
  reloadPose(q) {
    const it = this.hIt, id = it.id, P = this.parts ?? {}, L = this.hl, A = this.ha, H = this.hlRest, kind = RELOAD[id], v = (k, a, b) => P[k] && (P[k].o.position.copy(P[k].at).add(V(...a)), P[k].o.rotation.set(...b));
    for (const k in P) { P[k].o.position.copy(P[k].at); P[k].o.rotation.set(0, 0, 0); P[k].o.visible = true; } A.position.copy(this.haRest); L.position.copy(H); L.visible = !!it.long; this.hRound.visible = false;
    if (!(q > 0 && q < 1)) return null; L.visible = true; const T = sm(q, 0, .12) * (1 - sm(q, .86, 1)), hand = keys => L.position.set(...path(q, keys));
    if (kind === 'mag') {
      const m = P.mag.at, g = [m.x, m.y - MAGLEN[id] * .6, m.z + .012], out = [g[0], g[1] - .1, g[2] + .03], low = [g[0] - .12, g[1] - .42, g[2] + .14], S = P.slide && [P.slide.at.x + .004, P.slide.at.y + .002, P.slide.at.z + .012], h = [H.x, H.y, H.z];
      hand([[0, ...h], [.12, ...g], [.22, ...out], [.36, ...low], [.44, ...low], [.52, ...out], [.62, g[0], g[1] - .014, g[2]], [.66, ...g], ...(S ? [[.74, ...S], [.79, S[0], S[1], S[2] + .055], [.82, ...S], [.92, ...h]] : [[.76, ...h]])]);
      const d = L.position.clone().sub(V(...g)), f = sm(q, .22, .36); if (q > .12 && q <= .22 || q >= .44 && q < .66) v('mag', [d.x, d.y, d.z], [0, 0, 0]); else if (q > .22 && q < .44) v('mag', [0, -.1 - .45 * f * f, .03 + .04 * f], [1.1 * f, 0, .5 * f]); P.mag.o.visible = !(q > .36 && q < .44); /* the empty one slides out and drops, a full one comes up and clicks in */
      if (S) { const pull = sm(q, .74, .79) * (1 - sm(q, .815, .825)); v('slide', [0, 0, .055 * pull], [0, 0, 0]); }
      if (P.bolt) { const up = sm(q, .7, .74) * (1 - sm(q, .84, .88)), back = sm(q, .74, .78) * (1 - sm(q, .8, .84)), b = P.bolt.at, k = V(.053, -.01 , .012).applyAxisAngle(V(0, 0, 1), up * 1.15).add(V(b.x, b.y, b.z + .075 * back)), hold = sm(q, .64, .69) * (1 - sm(q, .88, .94)); v('bolt', [0, 0, .075 * back], [0, 0, up * 1.15]); A.position.lerp(k.add(V(-.01, -.03, .04)), hold); } /* the bolt: up, back, forward, down, by the right hand */
      const lift = sm(q, .66, .74) * (1 - sm(q, .9, 1)) * (P.bolt ? .5 : 1); return [-.04 * T, .15 * T, -.16 * T, .14 * T, .32 * T - .12 * lift, -.38 * T + .62 * lift]; /* rolled so the magazine faces you, then back the other way to work the slide or bolt */
    }
    if (kind === 'lever') {
      const gate = [.024, .028, -.06], pocket = [-.03, -.3, .06], k = [[0, H.x, H.y, H.z], [.12, ...pocket]]; for (let i = 0; i < 4; i++) { const t = .14 + i * .13; k.push([t + .06, ...gate], [t + .1, gate[0], gate[1] - .004, gate[2] + .02], [t + .13, ...pocket]); } k.push([.8, H.x, H.y, H.z]); hand(k);
      const f = (q - .14) % .13; this.hRound.visible = q > .14 && q < .66 && f < .07; const lev = sm(q, .68, .74) * (1 - sm(q, .78, .84)); v('lever', [0, 0, 0], [lev * .95, 0, 0]); A.position.y -= .05 * lev; A.position.z += .012 * lev; /* every round pushed in through the gate, then the lever down and up */
      return [-.12 * T, .1 * T, -.12 * T, .1 * T, -.5 * T, .3 * T]; /* across the body, its right side and the gate up */
    }
    const pis = id === 'pistol', mz = pis ? -.28 : -1.0, by = pis ? .035 : .036, r = P.rod?.at, len = pis ? .21 : .76, out = pis ? .07 : .2, h = [H.x, H.y, H.z]; // a ball rammed down the barrel
    const tip = [0, by + .02, mz - .02], rodEnd = r ? [r.x, r.y, r.z - len / 2] : tip, s1 = q > .44 && q < .72 ? Math.abs(Math.sin((q - .44) / .28 * Math.PI * 3)) : 0, inBore = (mz - out + len / 2) + s1 * out * .8;
    hand([[0, ...h], [.12, ...tip], [.2, tip[0] + .006, tip[1], tip[2]], [.26, ...rodEnd], [.36, rodEnd[0], rodEnd[1], rodEnd[2] - len], [.44, 0, by, inBore - len / 2], [.72, 0, by, inBore - len / 2], [.78, 0, by, mz - len - .05], [.86, ...rodEnd], [.95, ...h]]);
    if (r) { const pulled = sm(q, .26, .36) * (1 - sm(q, .8, .86)); if (q > .4 && q < .76) v('rod', [-r.x, by - r.y, inBore - r.z], [0, 0, 0]); else v('rod', [0, 0, -len * pulled], [0, 0, 0]); P.rod.o.visible = !(q > .36 && q < .42) && !(q > .76 && q < .8); }
    return pis ? [-.16 * T, -.18 * T, -.02 * T, 1.2 * T, 0, .05 * T] : [-.16 * T, -.66 * T, -.1 * T, 1.15 * T, 0, .08 * T]; /* stood up in front, the muzzle in the middle of the view */
  }
  moveHands(st) { // st: {swing 0..1, draw 0..1, reload 0..1, recoil, eat, bob, speed, zoom, sway:[x,y]}
    const R = this.hr, it = this.hIt; if (!R) return; if (!it) return this.loose(st); const p = this.hp, b = st.bob, k = Math.min(1, st.speed / 6); let x = p.x + Math.cos(b - .5) * .015 * k, y = p.y - (.5 + .5 * Math.sin(b * 2 - .3)) * .017 * k + Math.sin(this.time * 1.6) * .0025, z = p.z + Math.sin(b - .5) * .012 * k, rx = Math.sin(b * 2 - .9) * .014 * k, ry = Math.cos(b - .8) * .02 * k, rz = this.hrz - Math.cos(b - .8) * .022 * k; // the hand swings in a lying eight, a moment behind the steps
    x -= st.sway[0] * .5; y += st.sway[1] * .5;
    if (this.hItem) this.hItem.rotation.x = this.ix;
    if (st.swing < 1) { const s = st.swing, w = s < .25 ? -s / .25 * .5 : Math.sin(Math.min(1, (s - .25) / .4) * Math.PI / 2) * (s > .65 ? 1 - (s - .65) / .35 : 1) * 1.5 - .5 * Math.max(0, 1 - (s - .25) / .15); if (it?.thrust) { z -= w * .34; x -= w * .1; y += w * .05; } else { const q = strike(it?.id, st.swing); x += q[0]; y += q[1]; z += q[2]; rx += q[3] + q[6] * .45; ry += q[4]; rz += q[5]; if (this.hItem) this.hItem.rotation.x = this.ix + q[6] * .55; } }
    if (it?.kind === 'bow') { this.hArrow.visible = st.draw > 0 || !st.empty; this.hArrow.position.z = -.12 + st.draw * .24; this.hl.position.z = .2 + st.draw * .24; this.hl.visible = st.draw > 0; rz *= 1 - st.draw * .7; }
    if (st.recoil > 0) { z += st.recoil * .14; rx += st.recoil * .3; } const rp = it?.kind === 'gun' ? this.reloadPose(st.reload) : null; if (rp) { x += rp[0]; y += rp[1]; z += rp[2]; rx += rp[3]; ry += rp[4]; rz += rp[5]; } if (st.eat > 0) { x *= .25; y += .07 + Math.sin(st.eat * 40) * .018; z += .12; }
    if (st.zoom > 0 && it?.kind === 'gun') { x += (-.0 - x) * st.zoom; y += (-.105 - y) * st.zoom; z += .04 * st.zoom; }
    R.rotation.set(rx, ry, rz); // turns about the elbow, not the fist
    const pv = (!it || it.kind === 'tool') && !it?.thrust && it?.id !== 'rock' ? V(.08, -.18, .3) : V(0, 0, 0); /* a stone turns about itself */ R.position.set(x, y, z).add(pv).sub(pv.applyEuler(R.rotation)); R.visible = st.show;
  }

  loose(st) { // empty hands: they swing along with the steps, and come up as a fist to strike
    const dt = Math.min(.1, this.time - (this.looseAt ?? this.time)), busy = st.swing < 1; this.looseAt = this.time; if (busy) this.guard = .22; else this.guard = Math.max(0, (this.guard ?? 0) - dt); this.lift = clamp((this.lift ?? 0) + (this.guard ? dt * 13 : -dt * 4.5));
    const [r, l, f] = this.free, u = this.lift, k = Math.min(1, st.speed / 6), b = st.bob, sw = Math.sin(b) * k, breath = Math.sin(this.time * 1.5) * .004, down = clamp(u / .4), up = clamp((u - .3) / .7), e = up * up * (3 - 2 * up); this.hr.visible = st.show; this.hr.position.set(-st.sway[0] * .4, st.sway[1] * .4, 0); this.hr.rotation.set(0, 0, 0);
    r.visible = u < .4; r.position.set(.262, -.258 - down * .24 + breath + sw * .035, -.5 - sw * .075); r.rotation.set(sw * .12, 0, 0); l.position.set(-.262, -.268 + breath - sw * .035 - e * .03, -.49 + sw * .075); l.rotation.set(-sw * .12, 0, 0);
    const s = st.swing, hit = !busy ? 0 : s < .2 ? -.2 * Math.sin(s / .2 * Math.PI / 2) : s < HIT ? -.2 + 1.2 * ((s - .2) / (HIT - .2)) ** 2 : (1 - Math.min(1, (s - HIT) / .5)) ** 2 * (1 + (s - HIT) * 1.5); // drawn back, straight out, and home again
    f.visible = u > .3; f.position.set(.21 - hit * .13, -.2 - (1 - e) * .3 + hit * .045, -.43 - hit * .24); f.rotation.set(Math.max(0, hit) * .3, 0, hit * .1);
  }

  // ------------------------------------------------------------ you, beside the inventory
  // Drawn into a corner of the big picture and copied from there at once, before the island is drawn over it. Twice as fine, so its edges are smooth
  doll(c, dt, look, eq, held, gaze, pitch) {
    const r = this.r, B = r.domElement, W = c.width, H = c.height, q = Math.min(2, B.width / W, B.height / H), w = Math.floor(W * q), h = Math.floor(H * q), k = r.getPixelRatio(); if (!this.ds) {
      const s = this.ds = new THREE.Scene(), l = new THREE.DirectionalLight(0xfff3e0, 2.3); l.position.set(-2.2, 2.6, 2.6); s.add(l, new THREE.HemisphereLight(0, 0, 0), this.dRoom = M.studio()); this.dcam = new THREE.PerspectiveCamera(20, 1, .5, 20); this.twin = new M.Person(look); this.twin.g.rotation.y = Math.PI; s.add(this.twin.g);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vP; void main() { float d = length(vP); gl_FragColor = vec4(0., .03, .04, .55 * pow(max(0., 1. - d), 1.4)); }' })); floor.rotation.x = -Math.PI / 2; floor.scale.set(.52, .4, 1); s.add(floor);
    }
    const p = this.twin, cam = this.dcam; p.setLook(look); p.wear(eq); p.hold(held); p.update(dt, { speed: 0, gaze, pitch }); this.dRoom.intensity = eq.some(id => /^(chain|iron|steel)/.test(id)) ? 1.35 : 1.05; p.g.position.y = p.lift; cam.aspect = W / H; cam.position.set(0, .985, 5.5); cam.rotation.set(-.012, 0, 0); cam.updateProjectionMatrix();
    const old = r.getClearColor(new THREE.Color()).clone(), al = r.getClearAlpha(), tone = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(null); r.setViewport(0, 0, w / k, h / k); r.setScissor(0, 0, w / k, h / k); r.setScissorTest(true); r.setClearColor(0x14434a, 1); r.clear(); r.render(this.ds, cam);
    r.setScissorTest(false); r.setViewport(0, 0, B.width / k, B.height / k); r.setClearColor(old, al); r.toneMapping = tone; const x = c.getContext('2d', { alpha: false }); x.imageSmoothingQuality = 'high'; x.drawImage(B, 0, B.height - h, w, h, 0, 0, W, H);
  }

  // ------------------------------------------------------------ every frame
  den() { const c = this.cam.position, s = this.w.caveAt(c.x, c.z); if (!s) return 1; const k = CAVES[s.den], a = Math.cos(s.rot), b = Math.sin(s.rot), x = c.x - s.x, z = c.z - s.z, X = x * a - z * b, Z = x * b + z * a, y = c.y - s.y; return 1 + 1.35 * clamp(.5 - hollow(k, X, y, Z) * .6) * (1 - lit(k, X, y, Z)); } // in a dark cave the eye opens wide, and the land outside looks glaring
  frame(dt) {
    this.time += dt; M.TIME.value = this.time; const c = this.cam.position, sd = this.sd, under = c.y < -.05; if (under !== this.under) { this.under = under; this.fog.near = under ? 1 : 90; this.fog.far = under ? 26 : FAR; this.dome.visible = !under;
      if (!this.murk) { this.murk = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, depthWrite: false })); this.murk.renderOrder = -10; this.murk.frustumCulled = false; this.s.add(this.murk); } this.murk.visible = under; } // under water nothing is far enough to see past: a shell of pure fog closes every gap
    if (this.murk?.visible) this.murk.position.copy(c);
    this.light(dt); this.dome.position.copy(c); this.grass(); this.near(); // the sun moves in every frame, so shadows glide
    { const a = V(sd.z, 0, -sd.x).normalize(), b = V(0, 0, 0).crossVectors(sd, a), t = 84 / 2048, u = Math.round(c.dot(a) / t) * t, v = Math.round(c.dot(b) / t) * t; this.sun.target.position.set(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(sd, c.dot(sd)); } this.sun.position.copy(this.sun.target.position).addScaledVector(sd, 120); // in whole dots of the shadow picture: no shimmering edges
    const away = (p, q = 0) => Math.hypot(p.x - c.x, p.z - c.z) - q; // far things are lost in the haze
    for (const b of this.blocks) { const d = away(b.ball.center, b.ball.radius); b.far.visible = d < (b.small ? 150 : b.haze ? 130 : FAR); if (b.haze) b.haze.visible = d >= 130 && d < FAR; }
    if (this.time > (this.nextJob ?? .6)) { this.jobs ??= (l => [...l.map(m => () => { m.userData.far = m.geometry = M.siteGeo(m.userData.s, () => 0, true); }), ...M.ahead(this.outfits ?? [], () => { this.ready = true; this.onReady?.(); }), ...['stone', 'iron', 'sulfur'].flatMap(t => Array.from({ length: M.CHUNKS }, (_, k) => () => { M.chunkGeo(t, k); })), ...l.map(m => () => { m.userData.near = M.siteGeo(m.userData.s, () => 0); })])(this.spots.filter(m => m.userData.s?.t === 'car')); const job = this.jobs.shift(); const t = performance.now(); job?.(); while (this.jobs.length && performance.now() - t < 5) this.jobs.shift()(); this.nextJob = this.jobs.length ? this.time + (this.ents.size ? .35 : .1) : 1e9; } // bodies, clothes, hair and the detailed cars are made one by one, mostly while the menu is open
    for (const m of this.spots) { const d = away(m.position, m.userData.s?.R ?? 0), u = m.userData; m.visible = d < FAR && !(u.s && !u.far); if (u.near) m.geometry = d < NEAR[this.lean][3] ? u.near : u.far; } for (const t of this.tiles) t.visible = away(t.geometry.boundingSphere.center, 85) < FAR; for (const q of this.sets.values()) q.mesh.visible = q.mesh.count > 0 && away(q.ball.center, q.ball.radius) < 320;
    this.longShadows();
    for (const q of this.coops.values()) if (q.g.visible = away(q.g.position) < 70) q.l.forEach((a, i) => { if (q.fish) { const w = this.time * (.7 + i * .09) + i * 1.9, R = .3 + i % 3 * .1; a.g.position.set(Math.cos(w) * R, Math.sin(w * .7 + i) * .12 - .1, Math.sin(w) * R); a.g.rotation.y = Math.PI - w; return a.update(dt, { speed: 1.2 }); } const t = this.time * .35 + i * 2.6, w = Math.sin(t) > .3, p = a.g.position; if (w) { const x = a.home[0] + Math.cos(t * .9) * .1, z = a.home[1] + Math.sin(t * 1.3) * .12; a.g.rotation.y = Math.atan2(p.x - x, p.z - z); p.x += (x - p.x) * dt; p.z += (z - p.z) * dt; } a.update(dt, { speed: w ? .4 : 0 }); });
    this.r.shadowMap.needsUpdate = (this.odd = !this.odd) || dt > .025;
    this.fires(c);
    const B = this.bits; B.l.forEach((b, i) => { if (b.t <= 0) return; b.t -= dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.t <= 0) B.m.setMatrixAt(i, ZERO); else { tmp.position.set(b.x, b.y, b.z); tmp.rotation.set(b.t * 6, b.t * 4, 0); tmp.scale.setScalar(b.s * Math.min(1, b.t * 3)); tmp.updateMatrix(); B.m.setMatrixAt(i, tmp.matrix); } }); B.m.instanceMatrix.needsUpdate = true;
    for (const [id, a] of this.arrows) { a.t += dt; a.v.y -= 9 * dt; a.o.position.addScaledVector(a.v, dt); a.o.quaternion.setFromUnitVectors(UP, a.v.clone().normalize()); if (a.t > 6) { this.s.remove(a.o); this.arrows.delete(id); } }
    for (const g of this.bags.values()) if (g.userData.loose) { const u = g.userData; u.t += dt; const k = Math.min(1, u.t / .45); for (const o of g.children) { const q = o.userData; o.position.set(q.x * k, .5 + (q.y - .5) * k + Math.sin(k * Math.PI) * .7, q.z * k); o.rotation.set(0, k * 2.4 + q.i * 1.9, 0); o.quaternion.premultiply(q.lie); } }
    this.things = this.things.filter(t => { t.t -= dt; if (t.t <= 0) { if (t.o) this.s.remove(t.o); t.end?.(); return false; } t.f?.(t.o, t.t); return true; });
    for (const e of this.ents.values()) if (e.tag) { const d = Math.hypot(e.x - c.x, e.z - c.z); e.tag.visible = !e.dead && (e.mate ? d < 250 : d < 28); e.sleep ? e.tag.position.set(0, .85, -.75) : e.tag.position.set(0, e.low ? 1.5 : 2.15, 0); const k = e.mate ? Math.max(1, d / 14) : 1; e.tag.scale.set(1.5 * k, .33 * k, 1); }
  }
  // The fires nearest to you give light: [place, strength]. The last pass of the picture (post.js) lays it on the land
  fires(c) {
    const l = this.burning ??= [], t = this.time; l.length = 0; const add = (x, y, z, k, own = 0) => { const d = Math.hypot(x - c.x, y - c.y, z - c.z); if (d < 60) l.push([x, y, z, k * (.93 + .05 * Math.sin(t * 11 + x * 3) + .04 * Math.sin(t * 17.3 + z * 5)) * Math.min(1, (60 - d) / 15), own ? -1 : d]); };
    for (const f of this.flames.values()) { f.scale.y = f.userData.k * (1 + Math.sin(t * 9 + f.id) * .08); f.visible = Math.hypot(f.position.x - c.x, f.position.z - c.z) < 220; const s = f.userData.k; add(f.position.x, f.position.y + s * .45, f.position.z, f.userData.fire); }
    for (const e of this.ents.values()) if (e.o?.heldId === 'torch' && !e.dead && e.o.hand) { const p = fireAt.set(0, .12, -.5).applyMatrix4(e.o.hand.matrixWorld); add(p.x, p.y, p.z, .8); }
    const mine = this.hIt?.id === 'torch' && this.hr?.visible; if (mine) { const p = fireAt.set(.34, .12, -.62).applyQuaternion(this.cam.quaternion).add(c); add(p.x, p.y, p.z, .85, 1); } const K = 1 / Math.max(.2, this.exposure * (this.light2 ?? 1)); M.FIRE.value = .8 * K; this.vFire.intensity = mine ? 1.5 * K * (.94 + .06 * Math.sin(t * 13)) : 0;
    l.sort((a, b) => a[4] - b[4]); if (l.length > 8) l.length = 8; this.glow = 22 * K / Math.max(.05, this.lum);
  }
  // The coarse shadows of hills, trees and houses far away. They are only drawn again when you have walked on or the sun has moved
  longShadows() {
    if (!this.high || this.time < (this.wideNext ?? 1)) return; const c = this.cam.position, sd = this.sd, w = this.wideAt; if (w && w.d.distanceTo(sd) < .004 && w.c.distanceTo(c) < 14) return; this.wideNext = this.time + .4; this.wideAt = { d: sd.clone(), c: c.clone() };
    const W = this.wide, t = 480 / 2048, a = V(sd.z, 0, -sd.x).normalize(), b = V(0, 0, 0).crossVectors(sd, a), u = Math.round(c.dot(a) / t) * t, v = Math.round(c.dot(b) / t) * t; W.target.position.set(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(sd, c.dot(sd)); W.position.copy(W.target.position).addScaledVector(sd, 420); W.updateMatrixWorld(); W.target.updateMatrixWorld();
    const on = [], off = [], set = (m, k) => { if (m && m.castShadow !== k) { (k ? on : off).push(m); m.castShadow = k; } }; for (const b of this.blocks) if (!b.small) { b.was = [b.far.visible, b.haze?.visible]; const d = Math.hypot(b.ball.center.x - c.x, b.ball.center.z - c.z) - b.ball.radius, m = b.haze ?? b.far; b.far.visible = !b.haze && d < 300; if (b.haze) b.haze.visible = d < 300; set(m, true); } for (const m of this.tiles) set(m, true); for (const q of Object.values(this.close)) set(q.mesh, false);
    const S = this.r.shadowMap; W.shadow.needsUpdate = true; S.needsUpdate = true; const old = this.r.getRenderTarget(), J = this.job ??= (() => { const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()); m.frustumCulled = false; s.add(m); return { s, m, t: new THREE.WebGLRenderTarget(2, 2) }; })(); J.m.onBeforeRender = () => S.render([W], this.s, this.cam); this.r.setRenderTarget(J.t); this.r.render(J.s, this.cam); this.r.setRenderTarget(old); for (const m of on) m.castShadow = false; for (const m of off) m.castShadow = true; for (const b of this.blocks) if (b.was) { b.far.visible = b.was[0]; if (b.haze) b.haze.visible = b.was[1]; b.was = null; }
  }
  render(hands) { (this.post ??= new Post(this.r)).render(this, hands); }
}
