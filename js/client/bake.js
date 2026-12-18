// Pictures that the graphics chip paints once, while the game loads: the noise clouds are made of, and the surfaces of
// the ground, of rock, bark and water. They are read back as plain data, so every canvas of the game can use them.
import * as THREE from 'three';

const HEAD = `#version 300 es
precision highp float; precision highp int; out vec4 o; uniform vec2 R; uniform sampler2D A;
uvec3 H(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 h(ivec3 p) { return vec3(H(uvec3(p + 4096)) >> 8u) / 16777216.; }
int md(int a, int b) { return ((a % b) + b) % b; }
float gn(vec2 p, int n, int s) { // gradient noise that repeats after n cells, about -1 to 1
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[4];
  for (int k = 0; k < 4; k++) { ivec2 c = ivec2(k & 1, k >> 1); float a = h(ivec3(md(i.x + c.x, n), md(i.y + c.y, n), s)).x * 6.2832; v[k] = dot(vec2(cos(a), sin(a)), f - vec2(c)); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y) * 1.45; }
float fb(vec2 p, int n, int s, int oct, float g) { float t = 0., a = 1., k = 0.; for (int i = 0; i < oct; i++) { t += a * gn(p * float(n), n, s + i); k += a; a *= g; n *= 2; } return t / k; } // p: 0 to 1 over the tile
float rg(vec2 p, int n, int s, int oct, float g) { float t = 0., a = 1., k = 0.; for (int i = 0; i < oct; i++) { t += a * (1. - abs(gn(p * float(n), n, s + i))); k += a; a *= g; n *= 2; } return t / k; }
vec4 wo(vec2 p, int n, int s) { // cells: distance to the nearest point and to the second, and two numbers of the nearest
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); vec4 r = vec4(9., 9., 0., 0.); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 q = h(ivec3(md(i.x + x, n), md(i.y + y, n), s)); float d = length(vec2(x, y) + q.xy - f); if (d < r.x) r = vec4(d, r.x, q.z, q.x); else if (d < r.y) r.y = d; } return r; }
float gn3(vec3 p, int n, int s) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[8];
  for (int k = 0; k < 8; k++) { ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2); vec3 g = h(ivec3(md(i.x + c.x, n), md(i.y + c.y, n), md(i.z + c.z, n) + s * 64)) * 2. - 1.; v[k] = dot(normalize(g + 1e-5), f - vec3(c)); }
  return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z) * 1.4; }
float wo3(vec3 p, int n, int s) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float r = 9.; for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 d = vec3(x, y, z) + h(ivec3(md(i.x + x, n), md(i.y + y, n), md(i.z + z, n) + s * 64)) - f; r = min(r, dot(d, d)); } return 1. - min(1., sqrt(r)); }
float sat(float x) { return clamp(x, 0., 1.); }
`;
let gl = null, cv = null;
// Paints one picture of w x h dots and returns its bytes. pics: pictures it may read, [data, w, h]
export function paint(w, h, code, pics) {
  if (!gl) { cv = document.createElement('canvas'); cv.width = cv.height = 4; gl = cv.getContext('webgl2', { antialias: false }); if (!gl) return new Uint8Array(w * h * 4).fill(128); }
  const sh = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) console.error('bake', gl.getShaderInfoLog(q)); return q; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, HEAD + code)); gl.linkProgram(p); gl.useProgram(p); gl.uniform2f(gl.getUniformLocation(p, 'R'), w, h);
  const tex = (data, a, b, u) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, a, b, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); return t; };
  const all = []; if (pics) { all.push(tex(...pics, 0)); gl.uniform1i(gl.getUniformLocation(p, 'A'), 0); } const t = tex(null, w, h, 1), f = gl.createFramebuffer(); all.push(t); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
  const D = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, D); gl.deleteFramebuffer(f); all.forEach(q => gl.deleteTexture(q)); gl.deleteProgram(p); return D;
}
// Paints many surfaces. Each code gives vec4 S(vec2 p): colour and height. All of them are compiled at the same time, that is much quicker.
// Returns for every one its colours with the height, and the slopes of its heights with a third value: [x, y, look.z, height]
export function skins(list, steep) {
  if (!gl) paint(1, 1, 'void main() { o = vec4(0.); }'); const mk = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); return q; }, VS = '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }';
  gl.getExtension('KHR_parallel_shader_compile'); const link = s => { const p = gl.createProgram(), f = mk(gl.FRAGMENT_SHADER, s); gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, f); gl.linkProgram(p); p.f = f; return p; };
  const P = list.map(l => link(HEAD.replace('out vec4 o;', 'layout(location = 0) out vec4 o; layout(location = 1) out vec4 o2;') + l.code + 'void main() { o = S(gl_FragCoord.xy / R); float q = clamp(o.a, 0., 1.) * 255.; o2 = vec4(floor(q) / 255., fract(q), o.r, 1.); }'));
  const lean = link(`#version 300 es\nprecision highp float; out vec4 o; uniform sampler2D A; float t(ivec2 p) { ivec2 s = textureSize(A, 0); vec2 c = texelFetch(A, (p + s) % s, 0).rg; return c.r + c.g / 255.; } void main() { ivec2 p = ivec2(gl_FragCoord.xy); float h = t(p); o = vec4(.5 + vec2(t(p + ivec2(1, 0)) - t(p - ivec2(1, 0)), t(p + ivec2(0, 1)) - t(p - ivec2(0, 1))) * .5 * float(textureSize(A, 0).x) / ${steep * 2}., texelFetch(A, p, 0).b, h); }`);
  const tex = S => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t; }, hang = (i, t) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
  const read = S => { const D = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, D); return D; }; gl.activeTexture(gl.TEXTURE0);
  const job = list.map((l, i) => { const S = l.size, p = P[i], a = tex(S), b = tex(S), c = tex(S), f = gl.createFramebuffer(), g = gl.createFramebuffer(); gl.viewport(0, 0, S, S); // first everything is drawn, then everything is read: the chip works on all of them side by side
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); hang(0, a); hang(1, b); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.useProgram(p); gl.uniform2f(gl.getUniformLocation(p, 'R'), S, S); gl.drawArrays(gl.TRIANGLES, 0, 3); return { S, p, a, b, c, f, g, flat: l.flat }; }); gl.flush();
  for (const { S, b, c, g } of job) { gl.viewport(0, 0, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, g); hang(0, c); gl.useProgram(lean); gl.bindTexture(gl.TEXTURE_2D, b); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.flush();
  return job.map(({ S, p, a, b, c, f, g, flat }) => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error('bake', gl.getShaderInfoLog(p.f)); let D = null; if (!flat) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readBuffer(gl.COLOR_ATTACHMENT0); D = read(S); } gl.bindFramebuffer(gl.FRAMEBUFFER, g); const N = read(S); for (const t of [a, b, c]) gl.deleteTexture(t); gl.deleteFramebuffer(f); gl.deleteFramebuffer(g); gl.deleteProgram(p); return [D, N]; });
}
export const done = () => { gl?.getExtension('WEBGL_lose_context')?.loseContext(); gl = cv = null; };

// The stuff of clouds, a cube that repeats: red = billowing shapes, green = fine wisps
export function cloudNoise(S = 96) {
  const X = 12, Y = S / X, D = paint(S * X, S * Y, `void main() { ivec2 c = ivec2(gl_FragCoord.xy); vec3 p = vec3(vec2(c % ${S}) + .5, float(c.x / ${S} + c.y / ${S} * ${X}) + .5) / ${S}.;
    float b = 0., a = 1., k = 0.; int n = 4; for (int i = 0; i < 4; i++) { b += a * gn3(p * float(n), n, i); k += a; a *= .55; n *= 2; } b = sat(b / k * .95 + .5);
    float w = wo3(p * 4., 4, 11) * .6 + wo3(p * 8., 8, 12) * .27 + wo3(p * 16., 16, 13) * .13; float q = sat((b - (w - 1.) * .62) / (1. + .62) * 1.12 - .06);
    float d = wo3(p * 6., 6, 21) * .55 + wo3(p * 12., 12, 22) * .3 + wo3(p * 24., 24, 23) * .15; o = vec4(q, d, b, 1.); }`);
  const V = new Uint8Array(S * S * S * 2); for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = ((z / X | 0) * S + y) * S * X * 4 + ((z % X) * S + x) * 4, d = (z * S * S + y * S + x) * 2; V[d] = D[s]; V[d + 1] = D[s + 1]; }
  const t = new THREE.Data3DTexture(V, S, S, S); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
