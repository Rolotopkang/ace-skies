// AI 飞行员：选目标、占位、开火、规避导弹、避免撞地
import { add, sub, mul, dot, len, norm, dist, clamp, fwd, up, right, RAD, cross, lerp } from './math.js';
import { steer } from './flight.js';
import { WEAPONS, BOUND, MAPS } from './defs.js';
const SK = [ // 反应间隔 / 转弯系数 / 导弹间隔 / 航炮命中 / 躲避概率 / 发射后最小锁定时间
  { think: 1.5, turn: .62, msl: 15, gun: .07, dodge: .3, lock: 2.6 }, { think: 1.0, turn: .76, msl: 10.5, gun: .13, dodge: .55, lock: 1.7 }, { think: .7, turn: .9, msl: 7.5, gun: .22, dodge: .78, lock: 1.1 }, { think: .45, turn: 1, msl: 5.4, gun: .33, dodge: .93, lock: .7 },
];
export class Brain {
  constructor(pl, skill = 1, o = {}) { this.pl = pl; this.sk = SK[clamp(skill, 0, 3)]; this.o = o; this.t = Math.random(); this.tgt = 0; this.mt = 3 + Math.random() * 6; this.sp = 8 + Math.random() * 10; this.lock = 0; this.mode = 'go'; this.wp = 0; this.jink = Math.random() * 9; this.evT = 0; this.brk = 0; this.gt = 0; this.side = Math.random() < .5 ? 1 : -1; }
  choose(m) {
    const P = this.pl, p = P.b.p, f = fwd(P.b.q); let best = 0, bs = 1e9; const air = this.o.role !== 'ground' || Math.random() < .15;
    if (air) for (const q of m.planes.values()) { if (!q.alive || q.id === P.id || !m.hostile(P, q)) continue; const d = dist(p, q.b.p), a = Math.acos(clamp(dot(f, norm(sub(q.b.p, p))), -1, 1)); let s = d * (1 + a * .55) + (q.hunters || 0) * 1500 + (q.id === this.tgt ? -900 : 0) + (q.spec.heavy ? (this.o.role === 'intercept' ? -9000 : 2500) : 0) + (q.prot > 0 ? 6000 : 0) - (q.human && this.o.hunt ? 5000 : 0) + (q.human ? 300 : 0); if (this.o.guard) { const g = m.planes.get(this.o.guard); if (g) s += dist(q.b.p, g.b.p) * .8; } if (s < bs) { bs = s; best = q.id; } }
    if ((this.o.role === 'ground' || (!best && this.o.role !== 'air')) && P.spec.agm) { let gs = 1e9, g = 0; for (const q of m.ground.values()) { if (q.hp <= 0 || q.team === P.team) continue; const s = dist(p, q.p) + Math.random() * 1500; if (s < gs) { gs = s; g = q.id; } } if (g && (this.o.role === 'ground' || gs < bs)) best = g; }
    this.tgt = best;
  }
  update(m, dt) {
    const P = this.pl, b = P.b, S = this.sk, I = b.in, f = fwd(b.q); P.gun = false; I.hg = false; this.mt -= dt; this.sp -= dt; this.jink += dt; this.t -= dt; this.evT -= dt; this.brk -= dt;
    if (P.spec.heavy || this.o.route) { this.follow(m, dt); return; }
    if (this.t <= 0) { this.t = S.think * (.7 + Math.random() * .6); this.choose(m); this.dodge = Math.random() < S.dodge; }
    const T = m.planes.get(this.tgt) || m.ground.get(this.tgt), air = !!T?.b, zone = this.o.zone != null && m.zones[this.o.zone]; let want = null, thr = .45, k = S.turn;
    // 来袭导弹
    let mis = null, md = 2300; for (const x of m.missiles.values()) if (x.tgt === P.id) { const d = dist(x.p, b.p); if (d < md) { md = d; mis = x; } }
    if (mis && this.dodge) { const u = norm(sub(mis.p, b.p)); let s = cross(u, [0, 1, 0]); if (len(s) < .1) s = right(b.q); s = norm(s); if (dot(s, f) < 0) s = mul(s, -1); want = norm(add(add(s, u, -.25), [0, this.side * .35, 0])); thr = .1; I.hg = md < 1150; k = Math.min(1, S.turn * 1.15); if (md < 950 && P.flares > 0 && Math.random() < dt * 2.2 * S.dodge) m.flare(P); this.mode = 'evade'; }
    else if (this.brk > 0) { want = this.away; thr = 1; this.mode = 'break'; }
    else if (T && (air ? T.alive : T.hp > 0)) {
      const tp = air ? T.b.p : add(T.p, [0, 8, 0]), tv = air ? T.b.v : [0, 0, 0], r = sub(tp, b.p), d = len(r), u = norm(r), ang = Math.acos(clamp(dot(f, u), -1, 1)), zd = zone ? Math.hypot(b.p[0] - zone.p[0], b.p[2] - zone.p[1]) : 0, far = zone && (zd > 6500 && d > 4200 || zone.own !== P.team && zd > 1900 && d > 2600);
      this.stuck = air && ang > 38 * RAD && d < 2600 ? (this.stuck || 0) + dt : 0; if (this.stuck > 6.5) { this.stuck = 0; this.brk = 3 + Math.random() * 2.5; this.away = norm(add(add(f, right(b.q), Math.random() - .5), [0, (Math.random() - .35) * .8, 0])); }
      if (far) want = null; else if (air) {
        this.mode = 'dog'; const tof = d / (WEAPONS.gun.speed + b.s), wob = (1 - S.turn) * .05 + .008; want = norm(add(sub(add(tp, tv, d < 1500 ? tof * 1.02 : Math.min(1.6, d / 900)), b.p), [Math.sin(this.jink * 1.7), Math.cos(this.jink * 2.1), Math.sin(this.jink * 1.3 + 2)], d * wob));
        const ts = len(tv); thr = d > 1700 ? 1 : d > 700 ? clamp((ts - b.s) / 60 + .35, -.6, 1) : clamp((ts - b.s) / 40 - .2, -1, .6); if (ang > 50 * RAD) { thr = b.s > 300 ? -.4 : .3; I.hg = b.s > 190 && S.turn > .85 && d < 2200; }
        if (d < 170 + Math.max(0, dot(sub(b.v, tv), u)) * .75 && ang < 60 * RAD) { this.brk = 1.1 + Math.random() * .8; const s = Math.random() < .5 ? 1 : -1; this.away = norm(add(add(mul(right(b.q), s), up(b.q), .6), f, .6)); }
        const tl = Math.acos(clamp(dot(f, norm(sub(add(tp, tv, tof), b.p))), -1, 1)); if (d < 1250 && tl < 3.2 * RAD) { P.gun = true; this.gt -= dt; if (this.gt <= 0) { this.gt = .1; if (Math.random() < S.gun * clamp(1.5 - d / 1100, .25, 1.2) * clamp(1.25 - (T.b.turnK || 0) * .55, .4, 1.2)) m.hurt(T, WEAPONS.gun.dmg * 1.4, P, 'gun'); } }
        const W = WEAPONS.msl, R = W.range * (1 - T.spec.st * .6) * .9; this.lock = ang < 14 * RAD && d < R ? this.lock + dt : Math.max(0, this.lock - dt * 2);
        if (this.lock > S.lock && this.mt <= 0 && d > 380 && !(T.prot > 0)) { this.mt = S.msl * (.75 + Math.random() * .6); this.lock = 0; m.launch(P, 'msl', T); }
        const sp = WEAPONS[P.sp]; if (sp && sp.air && P.spN > 0 && this.sp <= 0 && ang < sp.fov * .8 * RAD && d < sp.range * (1 - T.spec.st * .5) * .85 && d > 700) { this.sp = S.msl * 2.6 * (.8 + Math.random() * .6); P.spN--; m.launch(P, P.sp, T); }
      } else {
        this.mode = 'gnd'; const sp = WEAPONS[P.sp], hd = Math.hypot(r[0], r[2]), R = sp?.sea ? sp.range * .75 : 2500; want = hd > 4200 ? norm([r[0], clamp((T.p[1] + 1300 - b.p[1]) * 1.5, -900, 900), r[2]]) : u; thr = hd > 4000 ? .9 : .05;
        if (ang < 14 * RAD && d < R && d > 700 && this.mt <= 0) { this.mt = S.msl * .7; if (sp?.sea && P.spN > 0 && this.sp <= 0) { this.sp = 9; P.spN--; m.launch(P, P.sp, T); } else m.launch(P, 'msl', T); }
        if (d < 1300 && ang < 4 * RAD) { P.gun = true; if (Math.random() < dt * 5 * S.gun * 3) m.hurtG(T, 4, P); } if (d < 850 || hd < 620) { this.brk = 3.2; this.away = norm([f[0] + Math.sin(this.jink) * .6, .55, f[2] + Math.cos(this.jink) * .6]); }
      }
    }
    if (!want) { // 无目标：前往空域或战场中心盘旋
      const c = zone ? zone.p : m.center, a = this.jink * .12 * this.side + P.id, R = zone ? 1300 : 2600, g = [c[0] + Math.cos(a) * R, 0, c[1] + Math.sin(a) * R]; g[1] = Math.max(1300, m.T.ground(g[0], g[2]) + 900) + (P.id % 5) * 160; want = norm(sub(g, b.p)); thr = dist(g, b.p) > 5000 ? .9 : .25; this.mode = 'go';
    }
    const R = MAPS[m.map] && BOUND * .94; if (Math.abs(b.p[0]) > R || Math.abs(b.p[2]) > R) want = norm([-b.p[0], (1800 - b.p[1]) * .5, -b.p[2]]); if (b.p[1] > 7200) want = norm([want[0], -.35, want[2]]);
    this.fly(m, want, thr, k, dt);
  }
  // 带地形规避的转向
  fly(m, want, thr, k, dt) {
    const b = this.pl.b, floor = m.floor; let need = 0; for (const t of [.6, 1.6, 3, 4.6]) { const x = b.p[0] + b.v[0] * t, z = b.p[2] + b.v[2] * t, y = b.p[1] + b.v[1] * t, h = floor(x, z) + 95 + t * 34; if (y < h) need = Math.max(need, (h - y) / (120 + t * 120)); }
    if (need > 0) { const n = Math.hypot(b.v[0], b.v[2]) || 1; want = norm([b.v[0] / n, clamp(.28 + need * 1.4, .28, 3.2), b.v[2] / n]); b.in.hg = need > .5 && b.s > 160; thr = b.s > 340 ? -.3 : .9; k = 1; }
    if (b.s < 125) thr = 1; if (b.s < 95) want = norm([want[0], Math.min(want[1], -.12 + (b.p[1] - floor(b.p[0], b.p[2]) < 300 ? .25 : 0)), want[2]]); b.in.thr = thr; steer(b, want, k); if (k < 1) b.in.pitch *= lerp(k, 1, .25);
  }
  follow(m, dt) {
    const P = this.pl, b = P.b, R = this.o.route; if (!R) { this.fly(m, norm([b.v[0], (this.o.alt || 1800) - b.p[1] > 0 ? .1 : 0, b.v[2]]), .2, 1, dt); return; }
    const w = R[Math.min(this.wp, R.length - 1)], g = [w[0], Math.max(w[1], m.floor(b.p[0], b.p[2]) + 350), w[2]]; if (Math.hypot(b.p[0] - g[0], b.p[2] - g[2]) < 650) { if (this.wp < R.length - 1) this.wp++; else this.done = true; }
    const d = sub(g, b.p); d[1] = clamp(d[1], -len(d) * .2, len(d) * .25); steer(b, norm(d), .8, .7); b.in.roll *= .7; b.in.thr = b.s < (this.o.spd || 180) ? .7 : -.15;
  }
}
