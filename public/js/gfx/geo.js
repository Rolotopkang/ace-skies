// 小型建模工具：拼合基本体并带顶点色，全部合并成一个网格
import * as THREE from 'three';
const col = new THREE.Color();
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
  add(g, color = '#888', x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, em = 0) { g = g.index ? g.toNonIndexed() : g; const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m); const P = g.attributes.position, N = g.attributes.normal; col.set(color); for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(col.r, col.g, col.b); this.e.push(em); } g.dispose(); return this; }
  box(w, h, d, x, y, z, c, ry = 0, rx = 0, rz = 0, em = 0) { return this.add(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, ry, rx, rz, em); }
  cyl(r0, r1, h, x, y, z, c, s = 12, rx = 0, rz = 0, em = 0) { return this.add(new THREE.CylinderGeometry(r1, r0, h, s), c, x, y + (rx || rz ? 0 : h / 2), z, 0, rx, rz, em); }
  ball(r, x, y, z, c, s = 12, em = 0) { return this.add(new THREE.SphereGeometry(r, s, s * .7 | 0), c, x, y, z, 0, 0, 0, em); }
  // 沿 z 方向的船体：剖面随长度收窄
  hull(L, B, H, c, deck = '#5b6268', bow = .3) { const S = [[-.5, .02, 1.25], [-.42, .32, 1.14], [-.5 + bow, .86, 1.04], [0, 1, 1], [.38, .96, 1], [.5, .82, 1]], g = new THREE.BufferGeometry(), P = [], D = []; const pt = (s, k, y) => [s[1] * B / 2 * k, y === 1 ? H * s[2] : y, s[0] * L]; for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1]; for (const q of [1, -1]) { const v = [pt(a, q, 1), pt(b, q, 1), pt(a, q * .72, -3), pt(b, q * .72, -3)]; P.push(...(q > 0 ? [v[0], v[2], v[1], v[1], v[2], v[3]] : [v[0], v[1], v[2], v[1], v[3], v[2]])); } D.push(pt(a, -1, 1), pt(b, -1, 1), pt(a, 1, 1), pt(a, 1, 1), pt(b, -1, 1), pt(b, 1, 1)); } const e = S[S.length - 1]; P.push(pt(e, 1, 1), pt(e, .72, -3), pt(e, -1, 1), pt(e, -1, 1), pt(e, .72, -3), pt(e, -.72, -3)); const mk = (A, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.flat(), 3)); g.computeVertexNormals(); this.add(g, c); }; g.dispose(); mk(P, c); mk(D, deck); return this; }
  build() { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(this.p, 3)); g.setAttribute('normal', new F(this.n, 3)); g.setAttribute('color', new F(this.c, 3)); g.setAttribute('em', new F(this.e, 1)); g.computeBoundingSphere(); return g; }
}
