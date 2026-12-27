// 纯数学工具：向量 / 四元数都用普通数组，服务器、Worker 与浏览器共用
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sat = (v) => clamp(v, 0, 1);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const RAD = Math.PI / 180, DEG = 180 / Math.PI;
export const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// 把单位向量 a 朝 b 转动，最多 max 弧度
export function turnTo(a, b, max) {
  const d = clamp(dot(a, b), -1, 1), ang = Math.acos(d); if (ang <= max || ang < 1e-5) return [...b];
  let ax = cross(a, b); if (len(ax) < 1e-5) ax = Math.abs(a[1]) < .9 ? cross(a, [0, 1, 0]) : cross(a, [1, 0, 0]);
  ax = norm(ax); const c = Math.cos(max), s = Math.sin(max), k = cross(ax, a); return norm([a[0] * c + k[0] * s, a[1] * c + k[1] * s, a[2] * c + k[2] * s]);
}
// 四元数 [x,y,z,w]
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qnorm = (q) => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export const qaxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const fwd = (q) => qrot(q, [0, 0, -1]), up = (q) => qrot(q, [0, 1, 0]), right = (q) => qrot(q, [1, 0, 0]);
// 机头朝向 yaw（0 = -Z，正值向左）与俯仰 pitch（正值抬头）
export const qyp = (yaw, pitch = 0, roll = 0) => qmul(qmul(qaxis(0, 1, 0, yaw), qaxis(1, 0, 0, pitch)), qaxis(0, 0, 1, -roll));
export const qlook = (d, roll = 0) => qyp(Math.atan2(-d[0], -d[2]), Math.asin(clamp(d[1] / (len(d) || 1), -1, 1)), roll);
export function qslerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s; if (d > .9995) return qnorm([0, 1, 2, 3].map((i) => lerp(a[i], b[i] * s, t)));
  const th = Math.acos(d), k = Math.sin(th), u = Math.sin((1 - t) * th) / k, v = Math.sin(t * th) / k * s; return [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v, a[3] * u + b[3] * v];
}
