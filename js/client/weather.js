// Rain: streaks that end on whatever is below them, rings on water and wet ground, a grey sky, and now and then lightning.
import * as THREE from 'three';

const N = 1300, RINGS = 150, R = 17, TOP = 13, ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export class Weather {
  constructor(view) {
    this.v = view; this.k = 0; this.wet = 0; this.flash = 0; this.bolt = 0; this.roof = 0;
    const g = new THREE.BufferGeometry(); this.P = new Float32Array(N * 6); const C = new Float32Array(N * 8); for (let i = 0; i < N; i++) C.set([.78, .85, .92, .02, .86, .92, .98, .5], i * 8);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(C, 4));
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }); this.m = new THREE.LineSegments(g, this.mat); this.m.frustumCulled = false; this.m.visible = false; this.m.renderOrder = 4; view.s.add(this.m);
    this.drops = Array.from({ length: N }, () => ({ x: 0, y: -99, z: 0, floor: 0, v: 0, l: 0 }));
    const ring = new THREE.RingGeometry(.72, 1, 14, 1); ring.rotateX(-Math.PI / 2); this.rm = new THREE.MeshBasicMaterial({ color: 0xdfeaf0, transparent: true, opacity: .4, depthWrite: false }); this.ring = new THREE.InstancedMesh(ring, this.rm, RINGS); this.ring.frustumCulled = false; this.ring.visible = false; this.ring.renderOrder = 3; view.s.add(this.ring);
    this.rings = Array.from({ length: RINGS }, () => ({ t: 0 })); this.ri = 0; for (let i = 0; i < RINGS; i++) this.ring.setMatrixAt(i, ZERO); this.tmp = new THREE.Object3D();
  }
  top(x, z) { return Math.max(0, this.v.w.ground(x, z, 900)); } // the highest thing here: a roof, a rock, the ground or the water
  // k: how hard it rains now, 0 to 1. Returns true when thunder should be heard soon
  update(dt, k) {
    const v = this.v, c = v.cam.position; this.k += (k - this.k) * Math.min(1, dt * .6); if (this.k < .004 && !k) this.k = 0; this.wet += (Math.min(1, this.k * 1.6) - this.wet) * Math.min(1, dt * (k ? .12 : .02)); v.gloom = Math.min(1, this.k * 1.35); v.wetness.value = this.wet; v.pour.value = this.k;
    this.flash = Math.max(0, this.flash - dt * 2.6); let thunder = false; if (this.k > .72 && (this.bolt -= dt) < 0) { if (this.bolt > -5) { this.flash = 1; thunder = true; } this.bolt = 16 + Math.random() * 46; }
    const on = this.k > 0 && c.y > -.05; this.m.visible = this.ring.visible = on; if (!on) { for (const d of this.drops) d.y = -99; return thunder; }
    this.roof = this.top(c.x, c.z) > c.y + .35 ? Math.min(1, this.roof + dt * 3) : Math.max(0, this.roof - dt * 3);
    const n = Math.floor(N * (v.few > 1 ? .5 : 1) * Math.min(1, .25 + this.k * .75)), P = this.P, wx = 1.7 * this.k, wz = .9 * this.k;
    for (let i = 0; i < n; i++) {
      const d = this.drops[i], was = d.y; d.y -= d.v * dt; d.x += wx * dt; d.z += wz * dt;
      if (d.y < d.floor || was < -90 || Math.abs(d.x - c.x) > R + 3 || Math.abs(d.z - c.z) > R + 3) {
        if (was > -90 && d.y < d.floor) this.land(d, c);
        const a = Math.random() * 6.283, r = R * Math.sqrt(Math.random()) + .4; d.x = c.x + Math.cos(a) * r; d.z = c.z + Math.sin(a) * r; d.v = 13 + Math.random() * 4; d.l = .38 + Math.random() * .4; d.y = c.y + (was < -90 ? Math.random() * TOP * 1.4 - TOP * .4 : TOP * (.7 + Math.random() * .5)); d.floor = this.top(d.x, d.z); if (d.y < d.floor) d.y = d.floor + Math.random() * 3;
      }
      const o = i * 6, e = Math.min(d.l, TOP); P[o] = d.x - wx / d.v * e; P[o + 1] = d.y + e; P[o + 2] = d.z - wz / d.v * e; P[o + 3] = d.x; P[o + 4] = Math.max(d.y, d.floor); P[o + 5] = d.z;
    }
    this.m.geometry.setDrawRange(0, n * 2); this.m.geometry.attributes.position.needsUpdate = true; this.mat.opacity = (.34 + .3 * this.k) * (1 - (v.night ?? 0) * .45); this.rm.opacity = .42 * (1 - (v.night ?? 0) * .6);
    this.rings.forEach((q, i) => { if (q.t <= 0) return; q.t -= dt; if (q.t <= 0) return this.ring.setMatrixAt(i, ZERO); const t = this.tmp, k = 1 - q.t / q.T; t.position.set(q.x, q.y, q.z); t.scale.setScalar(q.s * (.2 + .8 * k)); t.updateMatrix(); this.ring.setMatrixAt(i, t.matrix); }); this.ring.instanceMatrix.needsUpdate = true;
    return thunder;
  }
  land(d, c) { // a ring where the drop falls, only close by
    const far = Math.hypot(d.x - c.x, d.z - c.z); if (far > 9 || d.floor > c.y + .2) return; const sea = d.floor === 0, q = this.rings[this.ri]; this.ri = (this.ri + 1) % RINGS; q.x = d.x; q.y = d.floor + (sea ? .012 : .02); q.z = d.z; q.s = sea ? .1 + Math.random() * .1 : .03 + Math.random() * .03; q.t = q.T = sea ? .5 : .18;
  }
}
