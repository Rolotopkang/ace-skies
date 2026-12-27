// 二进制协议：玩家上报本机状态，房间下发全场快照
import { clamp } from './math.js';
export const UP = 41, PL = 33, MS = 22, F = { gun: 1, ab: 2, hg: 4, brake: 8, prot: 16, flare: 32, dead: 64, stall: 128 };
const q16 = (v) => Math.round(clamp(v, -1, 1) * 32767), i16 = (v) => Math.round(clamp(v, -32767, 32767));
const putPQV = (d, o, p, q, v) => { for (let i = 0; i < 3; i++) { d.setFloat32(o + i * 4, p[i], true); d.setInt16(o + 20 + i * 2, i16(v[i] * 30), true); } for (let i = 0; i < 4; i++) d.setInt16(o + 12 + i * 2, q16(q[i]), true); };
const getPQV = (d, o) => ({ p: [d.getFloat32(o, true), d.getFloat32(o + 4, true), d.getFloat32(o + 8, true)], q: [0, 2, 4, 6].map((k) => d.getInt16(o + 12 + k, true) / 32767), v: [0, 2, 4].map((k) => d.getInt16(o + 20 + k, true) / 30) });
const wAt = (d, o) => [d.getInt8(o) / 32, d.getInt8(o + 1) / 32, d.getInt8(o + 2) / 20], wPut = (d, o, w) => { d.setInt8(o, clamp(Math.round(w[0] * 32), -127, 127)); d.setInt8(o + 1, clamp(Math.round(w[1] * 32), -127, 127)); d.setInt8(o + 2, clamp(Math.round(w[2] * 20), -127, 127)); };
// 玩家 → 房间
export function encUp(s) { const b = new ArrayBuffer(UP), d = new DataView(b); d.setUint8(0, 1); d.setUint32(1, s.t >>> 0, true); d.setUint8(5, s.life & 255); d.setUint8(6, s.flags); d.setInt8(7, Math.round(clamp(s.thr, -1, 1) * 100)); putPQV(d, 8, s.p, s.q, s.v); wPut(d, 34, s.w); d.setUint8(37, s.tgt || 0); return b; }
export function decUp(u8) { if (u8.byteLength !== UP) return null; const d = new DataView(u8.buffer, u8.byteOffset, UP); if (d.getUint8(0) !== 1) return null; const s = { t: d.getUint32(1, true), life: d.getUint8(5), flags: d.getUint8(6), thr: d.getInt8(7) / 100, ...getPQV(d, 8), w: wAt(d, 34), tgt: d.getUint8(37) }; return [...s.p, ...s.q, ...s.v].every(Number.isFinite) ? s : null; }
// 房间 → 玩家。planes: [{id,flags,hp,thr,age,p,q,v,w}]；missiles: [{id,k,tgt,p,v}]
export function encSnap(t, planes, missiles) {
  const u = new Uint8Array(7 + planes.length * PL + missiles.length * MS), d = new DataView(u.buffer); d.setUint8(0, 2); d.setUint32(1, t >>> 0, true); d.setUint8(5, planes.length); d.setUint8(6, missiles.length); let o = 7;
  for (const s of planes) { d.setUint8(o, s.id); d.setUint8(o + 1, s.flags); d.setUint8(o + 2, clamp(Math.ceil(s.hp * 250), 0, 250)); d.setUint8(o + 3, clamp(Math.round(s.age / 2), 0, 255)); putPQV(d, o + 4, s.p, s.q, s.v); wPut(d, o + 30, s.w); o += PL; }
  for (const s of missiles) { d.setUint16(o, s.id, true); d.setUint8(o + 2, s.k); d.setUint8(o + 3, s.tgt || 0); for (let i = 0; i < 3; i++) { d.setFloat32(o + 4 + i * 4, s.p[i], true); d.setInt16(o + 16 + i * 2, i16(s.v[i] * 15), true); } o += MS; } return u;
}
export function decSnap(ab) {
  const d = new DataView(ab), t = d.getUint32(1, true), n = d.getUint8(5), m = d.getUint8(6), planes = [], missiles = []; let o = 7;
  for (let i = 0; i < n; i++, o += PL) planes.push({ id: d.getUint8(o), flags: d.getUint8(o + 1), hp: d.getUint8(o + 2) / 250, t: (t - d.getUint8(o + 3) * 2) >>> 0, ...getPQV(d, o + 4), w: wAt(d, o + 30) });
  for (let i = 0; i < m; i++, o += MS) missiles.push({ id: d.getUint16(o, true), k: d.getUint8(o + 2), tgt: d.getUint8(o + 3), p: [0, 4, 8].map((k) => d.getFloat32(o + 4 + k, true)), v: [0, 2, 4].map((k) => d.getInt16(o + 16 + k, true) / 15) }); return { t, planes, missiles };
}
