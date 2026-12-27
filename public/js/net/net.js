// 联机客户端：WebSocket 或玩家直连、时钟同步、快照插值
import { clamp, lerp } from '../shared/math.js'; import { decSnap, encUp } from '../shared/proto.js';
const dt32 = (a, b) => (a - b) | 0;
// 远端战机的回放：按到达延迟自动决定落后多少，缺包时按速度与角速度外推
export class Interp {
  constructor() { this.b = []; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.last = null; this.lag = null; this.delay = null; this.stale = 0; }
  reset() { this.b.length = 0; }
  push(s, now) { const l = dt32(now >>> 0, s.t); if (l > -500 && l < 2000) this.lag = this.lag == null ? l : Math.max(l, this.lag - .8); const B = this.b, e = B[B.length - 1]; if (e && dt32(s.t, e.t) <= 0) return; if (e && Math.hypot(s.p[0] - e.p[0], s.p[1] - e.p[1], s.p[2] - e.p[2]) > 700) B.length = 0; B.push(s); if (B.length > 24) B.shift(); this.last = s; }
  at(now, dt) { const w = clamp((this.lag ?? 50) + 62, 90, 500); this.delay = this.delay == null || Math.abs(w - this.delay) > 250 ? w : this.delay + clamp(w - this.delay, -dt * 30, dt * 200); return this.sample((now - this.delay) >>> 0); }
  sample(t) {
    const B = this.b, n = B.length; if (!n) return null; let i = n - 1; while (i > 0 && dt32(B[i].t, t) > 0) i--; const a = B[i], c = B[i + 1], P = this.p, Q = this.q, V = this.v, ta = dt32(t, a.t) / 1000;
    if (c && ta >= 0) { const h = Math.max(.001, dt32(c.t, a.t) / 1000), u = clamp(ta / h, 0, 1), u2 = u * u, u3 = u2 * u, k0 = 2 * u3 - 3 * u2 + 1, k1 = u3 - 2 * u2 + u, k2 = 3 * u2 - 2 * u3, k3 = u3 - u2; for (let k = 0; k < 3; k++) { P[k] = k0 * a.p[k] + k1 * h * a.v[k] + k2 * c.p[k] + k3 * h * c.v[k]; V[k] = lerp(a.v[k], c.v[k], u); } const d = a.q[0] * c.q[0] + a.q[1] * c.q[1] + a.q[2] * c.q[2] + a.q[3] * c.q[3] < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { Q[k] = lerp(a.q[k], c.q[k] * d, u); l += Q[k] * Q[k]; } l = 1 / Math.sqrt(l || 1); for (let k = 0; k < 4; k++) Q[k] *= l; this.stale = 0; return a; }
    const e = clamp(ta, 0, .5); this.stale = Math.max(0, ta); for (let k = 0; k < 3; k++) { P[k] = a.p[k] + a.v[k] * e; V[k] = a.v[k]; } const q = a.q, w = [a.w[0], -a.w[1], -a.w[2]], h = Math.min(e, .25) / 2; Q[0] = q[0] + h * (w[0] * q[3] - w[1] * q[2] + w[2] * q[1]); Q[1] = q[1] + h * (w[1] * q[3] + w[0] * q[2] - w[2] * q[0]); Q[2] = q[2] + h * (w[2] * q[3] - w[0] * q[1] + w[1] * q[0]); Q[3] = q[3] + h * (-w[0] * q[0] - w[1] * q[1] - w[2] * q[2]); const l = 1 / Math.hypot(...Q); for (let k = 0; k < 4; k++) Q[k] *= l; return a;
  }
}
export class Net {
  constructor(url) { this.url = url; this.on = {}; this.off = null; this.rtt = 999; this.best = 999; this.ready = false; this.room = null; }
  handle(t, f) { (this.on[t] ||= []).push(f); return this; } emit(t, m) { for (const f of this.on[t] || []) f(m); }
  get now() { return Date.now() + (this.off || 0); }
  connect(hello) {
    this.hello = hello; this.closing = false; return new Promise((ok, no) => {
      let done = false; const ws = this.ws = typeof this.url === 'function' ? this.url() : new WebSocket(this.url); ws.binaryType = 'arraybuffer'; const fail = () => { if (!done) { done = true; no(new Error('无法连接服务器')); } }; ws.onerror = fail; ws.onclose = () => { fail(); if (this.ws !== ws) return; const was = this.room; this.ready = false; clearInterval(this.pi); this.room = null; if (!this.closing) this.emit('down', { room: was }); }; ws.onopen = () => { this.send({ t: 'hello', ...hello }); this.burst(); clearInterval(this.pi); this.pi = setInterval(() => this.ping(), 2500); };
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') { this.emit('snap', decSnap(e.data)); return; } const m = JSON.parse(e.data);
        if (m.t === 'hi') { this.id = m.id; this.ready = true; if (this.off == null) this.off = m.now - Date.now(); if (!done) { done = true; ok(this); } } else if (m.t === 'pong') { const r = Date.now() - m.c; this.rtt = this.rtt === 999 ? r : this.rtt * .7 + r * .3; this.best = Math.min(this.best + .4, r); if (r <= this.best + 4) { const o = m.s + r / 2 - Date.now(); this.off = this.synced ? this.off + (o - this.off) * .25 : o; this.synced = true; } return; } else if (m.t === 'sync') { this.off = null; this.synced = false; this.rtt = this.best = 999; this.burst(); return; } else if (m.t === 'room') { this.room = m; this.id = m.you; } else if (m.t === 'code') { if (this.room) this.room.code = m.code; } else if (m.t === 'left') this.room = null; this.emit(m.t, m);
      };
    });
  }
  burst() { for (let i = 0; i < 5; i++) setTimeout(() => this.ping(), i * 90); }
  ping() { this.send({ t: 'ping', c: Date.now() }); }
  send(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  up(s) { if (this.ws?.readyState === 1) this.ws.send(encUp(s)); }
  close() { this.closing = true; clearInterval(this.pi); this.ws?.close(); }
}
