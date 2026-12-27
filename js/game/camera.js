// 镜头：追尾 / 贴近 / 座舱视角，注视目标，出场与坠毁镜头
import * as THREE from 'three'; import { clamp, damp, lerp, sat, smooth } from '../shared/math.js';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), M = new THREE.Matrix4(), a = V(), b = V(), c = V(), q = Q(), O = new THREE.Vector3();
export const VIEWS = ['追尾视角', '贴近视角', '座舱视角'];
export class Cam {
  constructor(cam, set) { this.cam = cam; this.set = set; this.view = 0; this.q = Q(); this.aim = V().set(0, 0, -1); this.dist = 24; this.shake = 0; this.fov = 60; this.intro = 0; this.look = 0; this.lq = Q(); this.fx = this.fy = 0; this.g = 0; this.t = 0; this.zm = 0; this.kick = V(); }
  snap(u) { this.q.copy(u.q); this.aim.set(0, 0, -1).applyQuaternion(u.q); this.look = 0; this.fx = this.fy = 0; }
  lookQ(f, up, out) { M.lookAt(O, f, up); return out.setFromRotationMatrix(M); }
  // 鼠标移动量旋转瞄准方向（以镜头为参照）
  mouse(dx, dy, sens) { const k = .00135 * sens * (this.fov / 62); a.set(0, 1, 0).applyQuaternion(this.q); b.set(1, 0, 0).applyQuaternion(this.q); this.aim.applyQuaternion(q.setFromAxisAngle(a, -dx * k)).applyQuaternion(q.setFromAxisAngle(b, -dy * k)).normalize(); }
  // o: { plane, body, spec, inp, tgt(Vector3|null), near(离地高度), dt }
  update(o) {
    const { plane, body, spec, inp, dt } = o, C = this.cam, S = spec.size / 9.5; this.t += dt; const f = a.set(0, 0, -1).applyQuaternion(plane.quaternion), sp = sat((body.s - 120) / 460);
    if (inp.aim) { // 目标方向与机头夹角不超过约 75°，避免镜头甩到机头背后
      const ang = f.angleTo(this.aim), mx = 1.35; if (ang > mx) { b.crossVectors(this.aim, f); if (b.lengthSq() > 1e-6) this.aim.applyQuaternion(q.setFromAxisAngle(b.normalize(), ang - mx)); }
      const v = Math.abs(this.aim.y); c.set(0, 1, 0).applyQuaternion(this.q); const up = v > .92 ? c : b.set(0, 1, 0).lerp(c, smooth(.8, .92, v)); this.lookQ(this.aim, up, this.lq); this.q.slerp(this.lq, 1 - Math.exp(-9 * dt)); }
    else { // 直控：镜头跟随机体姿态，滚转略有滞后
      this.aim.copy(f); this.q.slerp(plane.quaternion, 1 - Math.exp(-(this.view === 2 ? 40 : 7.5) * dt)); }
    if (inp.free) { this.fx = clamp(this.fx - inp.dx * .0022, -2.8, 2.8); this.fy = clamp(this.fy - inp.dy * .0022, -1, 1); } else { const lx = inp.back ? Math.PI : -(inp.lx || 0) * 2.4, ly = -(inp.ly || 0) * .9; this.fx = damp(this.fx, lx, 9, dt); this.fy = damp(this.fy, ly, 9, dt); }
    const R = q.copy(this.q); if (Math.abs(this.fx) + Math.abs(this.fy) > .002) R.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.fy, this.fx, 0, 'YXZ')));
    this.look = damp(this.look, inp.look && o.tgt ? 1 : 0, 7, dt); if (this.look > .01 && o.tgt) { b.copy(o.tgt).sub(plane.position).normalize(); c.set(0, 1, 0).applyQuaternion(this.q); if (Math.abs(b.dot(c)) > .97) c.set(0, 0, 1).applyQuaternion(this.q); R.slerp(this.lookQ(b, c, this.lq), this.look); }
    const ab = body.ab, nose = this.view === 2, d0 = [25, 17.5, 0][this.view] * S, h0 = [4.6, 3.1, 0][this.view] * S; this.dist = damp(this.dist, d0 * (1 + ab * .1 + sp * .1 - (inp.thr < -.2 ? .1 : 0)), 3.5, dt); this.g = damp(this.g, clamp(body.g - 1, -3, 8), 4, dt);
    if (nose) { C.position.copy(plane.position).add(c.copy(o.eye).add(b.set(0, -this.g * .006, 0)).applyQuaternion(plane.quaternion)); if (!inp.aim) R.copy(plane.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.fy, this.fx, 0, 'YXZ'))); } else C.position.copy(plane.position).add(c.set(0, h0 - this.g * .16, this.dist).applyQuaternion(R));
    if (this.intro > 0) { this.intro -= dt; const u = 1 - smooth(0, 1, 1 - this.intro / 3.2), e = new THREE.Euler(-.12 + u * .2, u * 2.7, 0, 'YXZ'), qq = new THREE.Quaternion().setFromEuler(e); R.multiply(qq); C.position.copy(plane.position).add(c.set(0, h0 * (1 - u * .6), this.dist * (1 - u * .3)).applyQuaternion(R)); }
    const k = this.set.shake, near = o.near < 120 ? (1 - o.near / 120) * sp : 0, hv = (this.shake * .9 + body.hg * .1 * body.turnK + near * .22 + body.stall * .3 + ab * sp * .035 + (o.gun ? .07 : 0)) * k, t = this.t; this.shake = Math.max(0, this.shake - dt * (1.2 + this.shake)); const n = (s) => Math.sin(t * 37.1 + s * 9.1) * .5 + Math.sin(t * 61.7 + s * 4.3) * .35 + Math.sin(t * 23.3 + s * 17.7) * .4;
    C.position.add(c.set(n(1), n(2), 0).multiplyScalar(hv * (nose ? .02 : .5 * S)).applyQuaternion(R)); C.quaternion.copy(R).multiply(this.lq.setFromEuler(new THREE.Euler(n(3) * hv * .012, n(4) * hv * .012, n(5) * hv * .016)));
    const fv = (62 + sp * 9 + ab * 5 + (nose ? 6 : 0)) * this.set.fov; /* 右键瞄准时放大 */ const z = 1 - .45 * this.zm; this.zm = damp(this.zm, inp.zoom ? 1 : 0, 11, dt); this.fov = damp(this.fov / z, fv, 4, dt) * (1 - .45 * this.zm); C.fov = this.fov; if (o.floor) { const y = o.floor(C.position.x, C.position.z) + 2.5; if (C.position.y < y) C.position.y = y; } C.updateProjectionMatrix(); C.updateMatrixWorld();
  }
  // 围绕一点旋转（坠毁、结算、菜单）
  orbit(p, r, h, sp, dt, floor) { this.oa = (this.oa || 0) + sp * dt; const C = this.cam; b.set(p.x + Math.cos(this.oa) * r, p.y + h, p.z + Math.sin(this.oa) * r); if (floor) b.y = Math.max(b.y, floor(b.x, b.z) + 6); C.position.lerp(b, 1 - Math.exp(-2.2 * dt)); this.lookQ(c.copy(p).sub(C.position).normalize(), a.set(0, 1, 0), this.lq); C.quaternion.slerp(this.lq, 1 - Math.exp(-5 * dt)); this.fov = C.fov = damp(this.fov, 55, 2, dt); C.updateProjectionMatrix(); C.updateMatrixWorld(); }
}
export { lerp };
