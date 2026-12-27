// 飞行模型：街机化的空战手感。速度方向滞后于机头，转弯掉速，低速失速
import { clamp, qmul, qnorm, fwd, RAD, dot, norm, smooth, lerp, cross, len, turnTo, qrot, qinv, damp } from './math.js';
export const STALL = 62, CRUISE = 235;
export const newBody = (p, q, s = 260) => { const f = fwd(q); return { p: [...p], q: [...q], v: [f[0] * s, f[1] * s, f[2] * s], s, w: [0, 0, 0], g: 1, stall: 0, hg: 0, ab: 0, in: { pitch: 0, roll: 0, yaw: 0, thr: 0, hg: false } }; };
// 转弯能力随速度变化：约 200–330 m/s 最灵活
export const agility = (s, max) => (s < 210 ? lerp(.42, 1, smooth(STALL, 210, s)) : lerp(1, .6, smooth(330, max * 1.02, s)));
export function stepFlight(b, spec, dt, k = 1) {
  const I = b.in, thr = clamp(I.thr, -1, 1), ag = agility(b.s, spec.spd), hg = b.hg = damp(b.hg, I.hg && b.s > 105 ? 1 : 0, 6, dt), P = spec.turn * RAD * ag * k * (1 + hg * .62), f0 = fwd(b.q);
  const wp = clamp(I.pitch, -1, 1) * (I.pitch < 0 ? .62 : 1) * P, wr = clamp(I.roll, -1, 1) * spec.roll * RAD * lerp(.55, 1, smooth(70, 200, b.s)), wy = clamp(I.yaw, -1, 1) * spec.yaw * RAD;
  b.w[0] = damp(b.w[0], wp, 6.5, dt); b.w[1] = damp(b.w[1], wy, 4, dt); b.w[2] = damp(b.w[2], wr, 8.5, dt);
  // 失速：机头自然下坠
  const st = b.stall = damp(b.stall, b.s < STALL ? 1 : 0, b.s < STALL ? 3 : 1.6, dt);
  const wx = b.w[0] * (1 - st * .8), wz = -b.w[2] * (1 - st * .6), wY = -b.w[1]; b.q = qnorm(qmul(b.q, [wx * dt / 2, wY * dt / 2, wz * dt / 2, 1]));
  if (st > .02) { const f = fwd(b.q), ax = cross(f, [0, -1, 0]), l = len(ax); if (l > .02) { const a = st * .95 * dt * l / 2; b.q = qnorm(qmul([ax[0] / l * a, ax[1] / l * a, ax[2] / l * a, 1], b.q)); } }
  const f = fwd(b.q), alt = b.p[1], thin = 1 - smooth(8500, 13500, alt) * .6; b.ab = damp(b.ab, thr > .5 ? 1 : 0, 4, dt);
  let a = 0; if (thr > 0) a += spec.acc * thr * thin * (1 - (b.s / spec.spd) ** 2); else if (thr < 0) a += 52 * thr * smooth(48, 130, b.s) * lerp(.7, 1.3, smooth(150, 500, b.s)); if (thr < .15) a += clamp((CRUISE - b.s) * .11, -16, 11) * (1 - Math.abs(thr));
  a -= 13 * f[1]; const tr = Math.abs(b.w[0]) / (spec.turn * RAD); a -= tr * tr * lerp(5, 15, smooth(150, 450, b.s)) + hg * tr * 34; if (b.s > spec.spd * 1.12) a -= (b.s - spec.spd * 1.12) * .8;
  b.s = clamp(b.s + a * dt, 30, spec.spd * 1.3);
  // 速度方向跟随机头，产生可见的迎角
  let d = norm(b.v); const al = 1 - Math.exp(-(st > .3 ? 1.2 : lerp(5.2, 3.4, hg)) * dt), n = norm([lerp(d[0], f[0], al), lerp(d[1], f[1], al), lerp(d[2], f[2], al)]); if (st > .05) { n[1] -= st * .5; }
  const nn = norm(n); b.v[0] = nn[0] * b.s; b.v[1] = nn[1] * b.s; b.v[2] = nn[2] * b.s; b.p[0] += b.v[0] * dt; b.p[1] += b.v[1] * dt; b.p[2] += b.v[2] * dt;
  b.g = damp(b.g, 1 + b.w[0] * b.s / 9.8 * .62, 8, dt); b.aoa = Math.acos(clamp(dot(f, nn), -1, 1)); b.turnK = tr; return b;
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
