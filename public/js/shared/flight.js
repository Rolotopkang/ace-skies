// 飞行模型：街机化的空战手感。速度方向滞后于机头，转弯掉速，低速失速
import { clamp, qmul, qnorm, fwd, RAD, dot, norm, smooth, lerp, cross, len, turnTo, qrot, qinv, damp } from './math.js';
export const STALL = 62, CRUISE = 235;
export const newBody = (p, q, s = 260) => { const f = fwd(q); return { p: [...p], q: [...q], v: [f[0] * s, f[1] * s, f[2] * s], s, w: [0, 0, 0], g: 1, stall: 0, hg: 0, ab: 0, in: { pitch: 0, roll: 0, yaw: 0, thr: 0, hg: false } }; };
// 转弯能力随速度变化：约 200–330 m/s 最灵活
export const agility = (s, max) => (s < 210 ? lerp(.42, 1, smooth(STALL, 210, s)) : lerp(1, .6, smooth(330, max * 1.02, s)));
export function stepFlight(b, spec, dt, k = 1) {
  if (b.in.hov || b.hv) return stepHover(b, spec, dt);
  const I = b.in, thr = clamp(I.thr, -1, 1), ag = agility(b.s, spec.spd), hg = b.hg = damp(b.hg, I.hg && b.s > 105 ? 1 : 0, 6, dt), P = spec.turn * RAD * ag * k * (1 + hg * .62), f0 = fwd(b.q);
  const wp = clamp(I.pitch, -1, 1) * (I.pitch < 0 ? .62 : 1) * P, wr = clamp(I.roll, -1, 1) * spec.roll * RAD * lerp(.55, 1, smooth(70, 200, b.s)), wy = clamp(I.yaw, -1, 1) * spec.yaw * RAD * (I.rud || 1); // rud 方向舵倍率
  b.w[0] = damp(b.w[0], wp, 6.5, dt); b.w[1] = damp(b.w[1], wy, 4, dt); b.w[2] = damp(b.w[2], wr, 8.5, dt);
  // 失速：机头自然下坠
  const st = b.stall = damp(b.stall, b.s < STALL ? 1 : 0, b.s < STALL ? 3 : 1.6, dt);
  const wx = b.w[0] * (1 - st * .8), wz = -b.w[2] * (1 - st * .6), wY = -b.w[1]; b.q = qnorm(qmul(b.q, [wx * dt / 2, wY * dt / 2, wz * dt / 2, 1]));
  if (st > .02) { const f = fwd(b.q), ax = cross(f, [0, -1, 0]), l = len(ax); if (l > .02) { const a = st * .95 * dt * l / 2; b.q = qnorm(qmul([ax[0] / l * a, ax[1] / l * a, ax[2] / l * a, 1], b.q)); } }
  const f = fwd(b.q), alt = b.p[1], thin = 1 - smooth(8500, 13500, alt) * .6; b.ab = damp(b.ab, thr > .5 ? 1 : 0, 4, dt);
  let a = 0; if (thr > 0) a += spec.acc * thr * thin * (1 - (b.s / (spec.spd * (I.mil && thr <= .5 ? .8 : 1))) ** 2); // mil 不开加力时极速只有八成
  else if (thr < 0) a += 52 * thr * smooth(48, 130, b.s) * lerp(.7, 1.3, smooth(150, 500, b.s)); if (thr < .15) a += clamp((CRUISE - b.s) * .11, -16, 11) * (1 - Math.abs(thr));
  a -= 13 * f[1]; const tr = Math.abs(b.w[0]) / (spec.turn * RAD); a -= tr * tr * lerp(5, 15, smooth(150, 450, b.s)) + hg * tr * 34; if (b.s > spec.spd * 1.12) a -= (b.s - spec.spd * 1.12) * .8;
  b.s = clamp(b.s + a * dt, 30, spec.spd * 1.3);
  // 速度方向跟随机头，产生可见的迎角
  let d = norm(b.v); const al = 1 - Math.exp(-(st > .3 ? 1.2 : lerp(5.2, 3.4, hg)) * dt), n = norm([lerp(d[0], f[0], al), lerp(d[1], f[1], al), lerp(d[2], f[2], al)]); if (st > .05) { n[1] -= st * .5; }
  const nn = norm(n); b.v[0] = nn[0] * b.s; b.v[1] = nn[1] * b.s; b.v[2] = nn[2] * b.s; b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
  b.g = damp(b.g, 1 + b.w[0] * b.s / 9.8 * .62, 8, dt); b.aoa = Math.acos(clamp(dot(f, nn), -1, 1)); b.turnK = tr; return b;
}
// 垂直起降：推力撑住机体，机身往哪边倾就往哪边飞。关闭后先向前加速，够快才交还给常规飞行
export const HOVER_OUT = 95;
export function stepHover(b, spec, dt) {
  const I = b.in, out = !I.hov, c = (v) => (out ? 0 : clamp(v || 0, -1, 1)), r0 = qrot(b.q, [1, 0, 0]); b.hv = 1;
  // 姿态：俯仰保持在松手时的角度，滚转松手后慢慢回平；倾角超过 38° 会被扶正
  const wr = I.roll && !out ? c(I.roll) * 75 : clamp(r0[1] * 1.6, -1, 1) * 40; b.w[0] = damp(b.w[0], c(I.pitch) * 46 * RAD, 6, dt); b.w[1] = damp(b.w[1], clamp(I.yaw || 0, -1, 1) * 48 * RAD, 5, dt); b.w[2] = damp(b.w[2], wr * RAD, 6, dt);
  b.q = qnorm(qmul(b.q, [b.w[0] * dt / 2, -b.w[1] * dt / 2, -b.w[2] * dt / 2, 1])); const u = qrot(b.q, [0, 1, 0]), tilt = Math.acos(clamp(u[1], -1, 1)), over = out ? tilt * 1.4 : Math.max(0, tilt - 38 * RAD) * 5;
  if (over > .001) { let ax = cross(u, [0, 1, 0]), l = len(ax); if (l < .02) { ax = qrot(b.q, [1, 0, 0]); l = 1; } const a = Math.min(over, 2) * dt / 2 / l; b.q = qnorm(qmul([ax[0] * a, ax[1] * a, ax[2] * a, 1], b.q)); }
  // 平动：倾斜与加力产生水平加速度，升降有各自的目标速度，减速最多约 4.5 G
  const f = fwd(b.q), U = qrot(b.q, [0, 1, 0]), fl = Math.hypot(f[0], f[2]) || 1, v = b.v, vh = Math.hypot(v[0], v[2]), push = out ? 44 : I.burn ? 24 : 0, dr = out ? 0 : Math.min(vh * lerp(.28, .55, smooth(50, 140, vh)), 44) / (vh || 1), lift = c(I.lift);
  v[0] += (U[0] * 30 + f[0] / fl * push - v[0] * dr) * dt; v[2] += (U[2] * 30 + f[2] / fl * push - v[2] * dr) * dt; v[1] += clamp((lift * (lift > 0 ? 24 : 18) - v[1]) * 1.8, -30, 40) * dt;
  b.p[0] += v[0] * dt; b.p[1] += v[1] * dt; b.p[2] += v[2] * dt; b.s = Math.max(1, len(v)); b.stall = damp(b.stall, 0, 4, dt); b.hg = damp(b.hg, 0, 6, dt); b.ab = damp(b.ab, push ? 1 : 0, 4, dt); b.g = damp(b.g, 1, 4, dt); b.aoa = 0; b.turnK = 0;
  if (out && dot(v, f) > HOVER_OUT) b.hv = 0; return b;
}
// 自动转向：把机头带向世界方向 dir（鼠标瞄准与 AI 共用）。返回写入 b.in 的 pitch / roll / yaw
export function steer(b, dir, k = 1, level = 1) {
  const l = qrot(qinv(b.q), dir), ang = Math.acos(clamp(-l[2], -1, 1)), I = b.in, off = Math.hypot(l[0], l[1]) || 1e-6, u = qrot(b.q, [0, 1, 0]), r = qrot(b.q, [1, 0, 0]);
  const near = 1 - smooth(4 * RAD, 15 * RAD, ang), bank = Math.atan2(l[0], l[1]); // 目标在机背方向时为 0
  const aggro = clamp(bank * 2.1 - b.w[2] * .12, -1, 1), lev = clamp((u[1] > 0 ? r[1] : Math.sign(r[1] || 1)) * 1.3 * level * (1 - Math.abs(fwd(b.q)[1]) ** 4), -1, 1) + clamp(l[0] * 5, -1, 1) * .55;
  I.roll = clamp(lerp(aggro, lev, near), -1, 1); const pull = ang * 4.2 * k - Math.abs(b.w[0]) * .22, c = Math.cos(bank);
  I.pitch = clamp(lerp(Math.max(0, pull) * Math.max(0, c) ** 1.3 + Math.min(0, c) * Math.min(.35, ang), l[1] * 6.5 * k - b.w[0] * .16, near), -1, 1); I.yaw = clamp(l[0] / Math.max(off, .12) * Math.min(1, off * 7) * (near * .9 + .1), -1, 1); return ang;
}
export { turnTo };
