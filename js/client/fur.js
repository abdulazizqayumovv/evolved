// Fur and long hair. Fur: the skin of an animal is drawn several times, every time a little further out, and each time only
// the hairs that are still that long are kept; near by in many layers, far away in few. Long hair: flat strips on which a
// shader leaves only thin strands, with the glance that light makes along hair.
import * as THREE from 'three';
import { DET, FUR, TIME, n3, once } from './build.js';

const HASH = 'vec3 hh(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }\n';
const coat = (n, cells, flat = 0) => once(`furmat${n},${cells},${flat}`, () => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.uDet = DET;
    s.vertexShader = 'attribute float fl; varying vec3 vO, vNo; varying float vL;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vO = position; vNo = normal; vL = (float(gl_InstanceID) + .6) / ${n}.; { vec3 comb = ${flat ? 'vec3(0., -.35, -.55)' : 'vec3(0., -.3, 1.)'}; comb -= normal * dot(comb, normal) * .9; transformed += (normal * vL * (1. - .3 * vL) + comb * vL * vL * ${flat ? '.5' : '.75'}) * fl; } // the hairs lie down towards the tail`);
    s.fragmentShader = `uniform sampler2D uDet; varying vec3 vO, vNo; varying float vL;\n${HASH}` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 an = abs(vNo), rnd; { vec2 q = an.x > an.y && an.x > an.z ? vO.zy * vec2(.6, 1.) : an.y > an.z ? vO.xz * vec2(1., .6) : vO.xy; float px = max(length(dFdx(vO)), length(dFdy(vO))), den = ${cells}. * exp2(-max(0., ceil(log2(px * ${cells}. * .9)))), cl = texture2D(uDet, q * .9).a * .6 + texture2D(uDet, q.yx * 2.7 + .3).b * .4;
        vec2 c = q * den; rnd = hh(floor(c) + 91.); float h = (.35 + .65 * rnd.x) * (.55 + .85 * cl), r = length(fract(c) - .5 + (rnd.yz - .5) * .4) * 2.; if (vL > h || r > 1.35 * (1. - vL / h) + .25) discard;
        diffuseColor.rgb *= (.4 + 1.25 * vL / h * min(1., h * 1.3)) * (.78 + .44 * rnd.y) * (.7 + .6 * cl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.4, .5, .1))) * vec3(1.16, 1., .78), .35 * vL); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (rnd - .5) * .55);')
      .replace('#include <opaque_fragment>', 'outgoingLight *= 1. + .9 * pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => `fur${n},${cells},${flat}`; return m; });
// the part of a body that has hair, with the length of the hair at every point: len(x, y, z, nx, ny)
const hairy = (g, len) => {
  const A = g.attributes, I = g.index.array, P = A.position.array, N = A.normal.array, K = A.dk.array, to = new Map(), from = [], J = [], L = [], len1 = new Float32Array(P.length / 3); for (let v = 0; v < len1.length; v++) len1[v] = K[v * 4 + 3] === FUR ? Math.max(0, len(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], N[v * 3], N[v * 3 + 1])) : 0;
  for (let i = 0; i < I.length; i += 3) { if (len1[I[i]] + len1[I[i + 1]] + len1[I[i + 2]] < .001) continue; for (let j = 0; j < 3; j++) { const v = I[i + j]; if (!to.has(v)) { to.set(v, from.length); from.push(v); L.push(len1[v]); } J.push(to.get(v)); } }
  const o = { index: new THREE.BufferAttribute(from.length < 65536 ? new Uint16Array(J) : new Uint32Array(J), 1), fl: new THREE.BufferAttribute(new Float32Array(L), 1) }; for (const k of ['position', 'normal', 'color', 'skinIndex', 'skinWeight']) { if (!A[k]) continue; const w = A[k].itemSize, s = A[k].array, a = new s.constructor(from.length * w); from.forEach((v, i) => { for (let j = 0; j < w; j++) a[i * w + j] = s[v * w + j]; }); o[k] = new THREE.BufferAttribute(a, w); } return o;
};
const layers = (key, g, len, n) => once(`fur${key}${n}`, () => { const o = once(`fur${key}`, () => hairy(g(), len)), q = new THREE.InstancedBufferGeometry(); q.setIndex(o.index); for (const k in o) if (k !== 'index') q.setAttribute(k, o[k]); q.instanceCount = n; q.boundingSphere = g().boundingSphere.clone(); q.boundingSphere.radius += .1; return q; });
// Puts hair on a body. make(geometry, material) gives the mesh; few: how many layers near by, further off and far away.
// The result is called with 0, 1 or 2, or with -1 to take the hair off
export function shells(make, key, g, len, cells, few, flat) {
  let m = null; return k => { const n = few[k] ?? 0; if (!n) { if (m) m.visible = false; if (k < 0) m?.removeFromParent(); return; } const q = layers(key, g, len, n), t = coat(n, cells, flat); if (!m) m = make(q, t); m.visible = true; m.geometry = q; m.material = t; };
}

// ---------------------------------------------------------------- long hair
export const LOCKS = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
LOCKS.onBeforeCompile = s => {
  s.uniforms.uT = TIME; s.vertexShader = 'attribute vec3 hc, tg; varying vec3 vHc, vTg; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHc = hc; vTg = normalize(mat3(modelViewMatrix) * tg); { float k = hc.y * hc.y * .012; transformed.x += sin(uT * 1.7 + hc.z * 40. + position.y * 5.) * k; transformed.z += cos(uT * 1.3 + hc.z * 31.) * k; }');
  s.fragmentShader = `varying vec3 vHc, vTg;\n${HASH}` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float far = fwidth(vHc.x) * 14., w = vHc.x * 14., side = abs(vHc.x - .5) * 2.; vec3 rn = hh(vec2(floor(w) + 7., floor(vHc.z * 997.))), rm = hh(vec2(floor(w / 3.) + 3., floor(vHc.z * 613.))); float ln = (.62 + .38 * rn.x) * (1. - .35 * side * side * rm.y), thin = smoothstep(ln * .25, ln, vHc.y), f = abs(fract(w) - .5) * 2.;
    if (vHc.y > ln || (far < .8 ? f > 1.08 - .8 * thin - .25 * side : rn.y < thin * .75 + .3 * side * side) || (side > .86 && rn.z > .45)) discard; diffuseColor.rgb *= (.62 + .62 * rn.y) * (.8 + .4 * rm.x) * mix(.62, 1.05, smoothstep(.0, .4, vHc.y));`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { vec3 ac = normalize(cross(normal, vTg)); normal = normalize(normal + ac * ((fract(vHc.x * 14.) - .5) * 1.1 * (1. - min(1., far)) + (rm.z - .5) * .7)); }')
    .replace('#include <opaque_fragment>', `
    #if NUM_DIR_LIGHTS > 0
    { vec3 V = normalize(vViewPosition), H = normalize(directionalLights[0].direction + V), T = normalize(vTg + normal * (rn.x - .5) * .25); float th = dot(T, H), s1 = pow(max(0., 1. - th * th), 34.), th2 = dot(normalize(T + normal * .16), H), s2 = pow(max(0., 1. - th2 * th2), 12.); outgoingLight += directLight.color * (s1 * .035 + s2 * .32 * diffuseColor.rgb) * smoothstep(-.25, .35, dot(normal, directionalLights[0].direction)); } // light glances along the hairs twice: white, and in their own colour
    #endif
    #include <opaque_fragment>`);
};
// Feathers: the same strips, on which the shader draws a round tip, the shaft and the fine barbs. hc.z: how many barbs, and behind the point a number by which they differ
export const PLUME = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
PLUME.onBeforeCompile = s => {
  s.vertexShader = 'attribute vec3 hc; varying vec3 vHc;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHc = hc;');
  s.fragmentShader = `varying vec3 vHc;\n${HASH}` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    { float y = vHc.y, sd = fract(vHc.z), side = abs(vHc.x - .5) * 2., b = y * floor(vHc.z) - side * 3.5, far = clamp(fwidth(b) * 1.6, 0., 1.), br = mix(hh(vec2(floor(b) + 40., floor(sd * 997.) + step(.5, vHc.x) * 7.)).x, .5, far), sh = sqrt(clamp(y * 6. + .2, 0., 1.)) * pow(max(0., 1. - pow(y, 4.)), .5) * (.9 + .12 * br);
    if (side > sh || (br > .93 && side > sh * .5 && fract(b) < .45)) discard;
    float pale = .75 * smoothstep(.15, .7, dot(diffuseColor.rgb, vec3(.3, .6, .1))); diffuseColor.rgb *= mix((.9 + .22 * br) * (1. - .2 * (1. - far) * abs(fract(b) - .5) * 2.) * mix(.55, 1.06, smoothstep(.0, .6, y)) * (1. - .24 * smoothstep(.7, 1., side / sh)), 1., pale); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + .012, smoothstep(.11, .03, side) * (1. - far) * .8); }`);
};
// strips: [[x, y, z, half width]…], which way its flat side looks, colour. Every strip gets `sub` pieces between two points
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3();
export function locks(list, sub = 3) {
  const P = [], N = [], C = [], H = [], T = [], I = [], col = new THREE.Color(), c1 = new THREE.Color(), c2 = new THREE.Color();
  list.forEach(([pts, out, color, seed = Math.sin(P.length * 12.9898) * 43758.5453 % 1], q) => {
    seed = Math.abs(seed); const two = Array.isArray(color); col.set(two ? color[0] : color); if (two) c2.set(color[1]); c1.copy(col); const n = (pts.length - 1) * sub, at = t => { const i = Math.min(pts.length - 2, Math.floor(t)), f = t - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; return [0, 1, 2, 3].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); }, o = P.length / 3;
    for (let i = 0; i <= n; i++) { const t = i / sub, a = at(t), e = at(Math.min(pts.length - 1, t + .05)), b = at(Math.max(0, t - .05)); va.set(e[0] - b[0], e[1] - b[1], e[2] - b[2]).normalize(); vb.set(...(typeof out === 'function' ? out(a) : out)); vc.crossVectors(va, vb).normalize(); vd.crossVectors(vc, va).normalize(); const w = Math.max(.001, a[3]); if (two) col.lerpColors(c1, c2, Math.max(0, Math.min(1, (i / n - .35) / .55)));
      for (const s of [-1, 0, 1]) { P.push(a[0] + vc.x * w * s - vd.x * w * .3 * s * s, a[1] + vc.y * w * s - vd.y * w * .3 * s * s, a[2] + vc.z * w * s - vd.z * w * .3 * s * s); va.toArray(T, T.length); const k = .55 * s; N.push(vd.x + vc.x * k, vd.y + vc.y * k, vd.z + vc.z * k); C.push(col.r, col.g, col.b); H.push((s + 1) / 2, i / n, seed); } if (i) for (const s of [0, 1]) { const p = o + i * 3 + s, r = p - 3; I.push(r, r + 1, p, r + 1, p + 1, p); } }
  });
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C], ['hc', H], ['tg', T]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(P.length / 3 < 65536 ? new THREE.Uint16BufferAttribute(I, 1) : new THREE.Uint32BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
}
