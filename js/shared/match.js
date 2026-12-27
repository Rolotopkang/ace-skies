// 一场对局的权威模拟：AI、导弹、伤害、占点、得分。玩家自己的飞行由各自浏览器计算后上报
import { AC, AC_LIST, WEAPONS, MAPS, MODES, GROUND, ZONE_R, TEAM_SIZE, BOUND, SP_IDS, PAINTS } from './defs.js';
import { add, sub, mul, dot, len, norm, dist, clamp, fwd, up, right, RAD, turnTo, qyp, qrot, rng, sat } from './math.js';
import { terrain } from './terrain.js'; import { newBody, stepFlight } from './flight.js'; import { Brain } from './ai.js'; import { encSnap, F } from './proto.js'; import { missionById } from './missions.js';
export const WIX = ['msl', ...SP_IDS, 'sam'];
const CALL = ['夜隼', '雷鸟', '银狐', '海燕', '赤鸢', '孤星', '寒鸦', '流云', '烈阳', '白鲸', '山猫', '蜂刺', '黑曜', '长弓', '破浪', '青锋', '飞鱼', '铁砧', '风语', '落雁', '惊雷', '北斗', '重楼', '沙狐', '猎户', '暮光'];
const pick = (a) => a[Math.random() * a.length | 0];

export class Match {
  // o: { mode, map, tod, diff, mission, params, send(planeId|null, msg), now() }
  constructor(o) {
    this.o = o; this.mode = o.mode; this.map = o.map; this.tod = o.tod; this.diff = o.diff ?? 1; this.M = MODES[o.mode]; this.T = terrain(o.map); this.now = o.now || Date.now; this.t = 0; this.planes = new Map(); this.ground = new Map(); this.missiles = new Map(); this.nm = 1; this.score = [0, 0]; this.zones = []; this.over = null; this.first = false; this.scT = 0; this.names = [...CALL].sort(() => Math.random() - .5); this.lives = null;
    const G = MAPS[o.map]; this.G = G; this.center = [...G.mid]; const [cx, cz, cr] = G.city, T = this.T; this.floor = (x, z) => T.ground(x, z) + (Math.hypot(x - cx, z - cz) < cr * 1.15 ? 200 : 0);
    if (o.mode === 'zone') { this.zones = G.zones.map((p) => ({ p, own: -1, prog: 0 })); G.hq.forEach((h, t) => this.site(h, t, true)); }
    if (o.mode === 'mission') { this.mis = missionById(o.mission, o.params); this.lives = this.mis.lives ?? 3; }
  }
  start() { if (this.mis) this.mis.begin(this); else if (this.M.team) { for (let t = 0; t < 2; t++) while (this.count(t) < TEAM_SIZE) this.bot(t); } else while (this.planes.size < 12) this.bot(this.planes.size + 2); this.began = true; return this; }
  emit(m) { this.o.send(null, m); } to(p, m) { if (p?.human) this.o.send(p.id, m); }
  hostile(a, b) { return a.team !== b.team; } count(t) { let n = 0; for (const p of this.planes.values()) if (p.team === t) n++; return n; }
  id(map, a, b) { for (let i = a; i <= b; i++) if (!map.has(i)) return i; return 0; }
  // ---------- 单位 ----------
  addPlane(o) {
    const spec = AC[o.ac] || AC.fa18f, id = this.id(this.planes, 1, 60); if (!id) return null; const pl = { id, team: o.team, name: o.name || this.names.pop() || pick(CALL), ac: spec.id, spec, sp: spec.sp?.includes(o.sp) ? o.sp : spec.sp?.[0] || null, paint: o.paint ?? -1, human: o.human || 0, tag: o.tag || '', ace: o.ace || 0, hpMax: spec.hp * (o.hp || 1), hp: 0, alive: false, k: 0, d: 0, a: 0, score: 0, gk: 0, zc: 0, streak: 0, by: new Map(), life: 0, prot: 0, flares: 3, flT: 0, flags: 0, thr: 0, rt: 0, seen: 0, once: !!o.once, lat: 0 };
    pl.brain = pl.human ? null : new Brain(pl, o.skill ?? this.diff, o.ai || {}); this.planes.set(id, pl); this.emit({ t: 'pl', p: this.info(pl) }); this.spawn(pl, o.pos, o.yaw, o.spd); return pl;
  }
  info(p) { return { id: p.id, team: p.team, name: p.name, ac: p.ac, sp: p.sp, paint: p.paint, human: p.human, tag: p.tag, ace: p.ace, hpMax: p.hpMax, k: p.k, d: p.d, a: p.a, score: p.score, alive: p.alive, life: p.life }; }
  bot(team, o = {}) { const L = AC_LIST.filter((a) => !a.heavy && a.lv <= [6, 10, 20, 20][this.diff] && a.id !== 'a10c'), n = this.count(team), gnd = this.mode === 'zone' && n % 4 === 3; const ac = gnd ? pick(['a10c', 'f35b', 'fa18f']) : pick(L).id; return this.addPlane({ team, ac, sp: gnd ? 'agm4' : pick(AC[ac].sp.filter((s) => WEAPONS[s].air) .concat(AC[ac].sp[0])), ai: { role: gnd ? 'ground' : this.mode === 'zone' ? 'any' : 'air', zone: this.mode === 'zone' && !gnd ? n % 3 : null }, ...o }); }
  place(pl) {
    const G = this.G; if (this.mis) return this.mis.place(this, pl); if (!this.M.team) { let best = null, bd = -1; for (let i = 0; i < 8; i++) { const a = Math.random() * 6.283, r = 5000 + Math.random() * 4500, x = this.center[0] + Math.cos(a) * r, z = this.center[1] + Math.sin(a) * r; let d = 1e9; for (const q of this.planes.values()) if (q.alive) d = Math.min(d, Math.hypot(q.b.p[0] - x, q.b.p[2] - z)); if (d > bd) { bd = d; best = [x, z]; } } return { p: [best[0], Math.max(2200, this.floor(...best) + 900), best[1]], yaw: Math.atan2(-(this.center[0] - best[0]), -(this.center[1] - best[1])) }; }
    const [bx, bz] = G.base[pl.team].map((v) => v * .72), yaw = Math.atan2(bx - this.center[0], bz - this.center[1]), i = pl.id % 8, r = qrot(qyp(yaw), [(i - 3.5) * 90, 0, Math.abs(i - 3.5) * 60]), x = bx + r[0], z = bz + r[2]; return { p: [x, Math.max(2000, this.floor(x, z) + 800) + (i % 3) * 60, z], yaw };
  }
  spawn(pl, pos, yaw, spd) {
    if (pl.next) { const L = pl.next, c = AC[L.ac]; pl.next = null; if (c && !c.heavy) { pl.ac = c.id; pl.spec = c; pl.sp = c.sp.includes(L.sp) ? L.sp : c.sp[0]; pl.paint = L.paint; pl.hpMax = c.hp; this.emit({ t: 'pl', p: this.info(pl) }); } }
    const s = pos ? { p: pos, yaw: yaw ?? 0 } : this.place(pl); pl.b = newBody(s.p, qyp(s.yaw), spd || 270); pl.hp = pl.hpMax; pl.alive = true; pl.life = (pl.life + 1) & 255; pl.prot = pos ? 0 : 4; pl.by.clear(); pl.flares = pl.human ? 3 : 2; pl.flT = 0; pl.mN = WEAPONS.msl.ammo; pl.spN = pl.sp ? WEAPONS[pl.sp].ammo : 0; pl.mR = [0, 0]; pl.sR = Array(pl.sp ? WEAPONS[pl.sp].slots : 0).fill(0); pl.seen = this.now(); pl.hurtT = -99; pl.flags = 0; pl.bT = 0; this.emit({ t: 'spawn', id: pl.id, p: s.p.map((v) => +v.toFixed(1)), yaw: s.yaw, s: pl.b.s, life: pl.life });
  }
  remove(id) { const p = this.planes.get(id); if (!p) return; this.planes.delete(id); for (const m of this.missiles.values()) if (m.tgt === id) m.tgt = 0; this.emit({ t: 'plx', id }); }
  addGround(kind, team, x, z, o = {}) { const K = GROUND[kind], id = this.id(this.ground, 61, 250); if (!id) return null; const g = { id, kind, K, team, p: [x, K.sea ? 0 : this.T.ground(x, z), z], hp: K.hp * (o.hp || 1), max: K.hp * (o.hp || 1), yaw: o.yaw ?? 0, tag: o.tag || '', rt: 4 + Math.random() * 8, re: o.re || 0, at: 0 }; this.ground.set(id, g); if (this.began) this.emit({ t: 'gnd', g: this.gInfo(g) }); return g; }
  gInfo(g) { return { id: g.id, kind: g.kind, team: g.team, p: g.p.map((v) => +v.toFixed(1)), yaw: g.yaw, hp: g.hp / g.max, tag: g.tag }; }
  // 一处基地：指挥所 + 雷达 + 油罐 + 防空
  site([x, z], team, hq) { const wet = this.T.height(x, z) < 1, R = rng(x * 7 + z | 0), at = (k, a, r, o) => this.addGround(k, team, x + Math.cos(a) * r, z + Math.sin(a) * r, { yaw: R() * 6.28, re: 100, ...o }); if (wet) { at('cv', 0, 0, { re: 150 }); at('ddg', 1, 700); at('ddg', 3.4, 800); at('ddg', 5.2, 1000); return; } if (hq) at('hq', 0, 0, { re: 150, yaw: .3 }); at('radar', .6, 330); at('radar', 3.6, 420); for (const a of [1.3, 1.55, 1.8]) at('fuel', a, 300); at('hangar', 2.5, 330); at('hangar', 2.9, 340); at('sam', 4.3, 560); at('sam', .1, 600); at('aaa', 5.2, 440); at('aaa', 2.1, 520); }
  // ---------- 玩家消息 ----------
  up(pl, s) { if (!pl.alive || s.life !== pl.life || this.over) return; const b = pl.b, n = this.now(), dt = Math.max(.02, (n - pl.seen) / 1000), lim = 900 * dt + 260; if (dist(s.p, b.p) > lim && ++pl.bad < 20) return; pl.bad = 0; pl.seen = n; b.p = s.p; b.q = s.q; const sp = len(s.v), k = sp > 900 ? 900 / sp : 1; b.v = mul(s.v, k); b.s = sp * k; b.w = s.w; pl.st = s.t; pl.upF = s.flags; pl.thr = s.thr; pl.gun = !!(s.flags & F.gun); b.turnK = clamp(Math.abs(s.w[0]) / (pl.spec.turn * RAD), 0, 1.6); }
  fire(pl, m) {
    if (!pl.alive || this.over) return; const sp = m.w === 'sp', id = sp ? pl.sp : 'msl', W = WEAPONS[id]; if (!W) return; pl.prot = 0; const slots = sp ? pl.sR : pl.mR, tg = (Array.isArray(m.tg) ? m.tg : []).slice(0, Math.max(1, W.n || 1)); let any = 0;
    for (const x of W.n > 1 ? tg : [tg[0] || 0]) { const i = slots.findIndex((r) => r <= this.t + .35); if (i < 0 || (sp ? pl.spN : pl.mN) <= 0) break; slots[i] = this.t + W.reload; if (sp) pl.spN--; else pl.mN--; any = 1; if (W.rail) { this.rail(pl, W, m); continue; } let T = this.planes.get(x) || this.ground.get(x); if (T && !this.canHit(pl, W, T)) T = null; this.launch(pl, id, T, i); } return any;
  }
  canHit(pl, W, T) { const air = !!T.b; if (!this.hostile(pl, T) || (air ? !T.alive || !W.air : T.hp <= 0 || !W.sea)) return false; const p = air ? T.b.p : T.p, d = dist(p, pl.b.p); return d < W.range * 1.25 + 400 && dot(fwd(pl.b.q), norm(sub(p, pl.b.p))) > Math.cos(Math.min(170, W.fov + 30) * RAD); }
  rail(pl, W, m) { const f = fwd(pl.b.q); this.emit({ t: 'rail', id: pl.id }); for (const x of (Array.isArray(m.hit) ? m.hit : []).slice(0, 3)) { const T = this.planes.get(x) || this.ground.get(x); if (!T || !this.hostile(pl, T)) continue; const p = T.b ? T.b.p : T.p, r = sub(p, pl.b.p); if (len(r) > W.range * 1.2 || dot(f, norm(r)) < .97) continue; if (T.b) this.hurt(T, W.dmg, pl, 'eml'); else this.hurtG(T, W.dmg * W.gnd, pl); } }
  launch(pl, id, T, slot = 0) {
    const W = WEAPONS[id], b = pl.b, wide = pl.spec.heavy ? 12 : 3.4, off = qrot(b.q, [(slot % 2 ? 1 : -1) * wide * (1 + (slot >> 1) * .5), -1.2, 1]), mid = this.nm = this.nm % 65000 + 1, f = W.bomb ? norm(b.v) : fwd(b.q);
    const m = { id: mid, k: WIX.indexOf(id), W, w: id, by: pl.id, team: pl.team, tgt: T ? T.id : 0, p: add(b.p, off), d: f, s: W.bomb ? b.s : Math.max(b.s + 40, 260), v: null, life: W.life, age: 0, near: 1e9 }; m.v = mul(m.d, m.s); if (W.bomb) m.v = [...b.v];
    this.missiles.set(mid, m); this.emit({ t: 'ms', id: mid, by: pl.id, w: id, tgt: m.tgt, slot }); return m;
  }
  gunHits(pl, h) { if (!pl.alive || !Array.isArray(h) || this.over) return; pl.prot = 0; const f = fwd(pl.b.q), W = WEAPONS.gun; pl.gB = Math.min(30, (pl.gB ?? 30)); for (const [id, n0] of h.slice(0, 6).filter(Array.isArray)) { const n = Math.min(pl.gB, clamp(n0 | 0, 0, 12)), T = this.planes.get(id) || this.ground.get(id); if (n <= 0 || !T || !this.hostile(pl, T)) continue; const p = T.b ? T.b.p : T.p, r = sub(p, pl.b.p), d = len(r); if (d > W.range * 1.4 + 300 || (d > 260 && dot(f, norm(r)) < .9)) continue; pl.gB -= n; if (T.b) this.hurt(T, W.dmg * n, pl, 'gun'); else this.hurtG(T, W.dmg * n * pl.spec.agm, pl); } }
  flare(pl) { if (!pl.alive || pl.flares <= 0 || pl.flT > 0) return; pl.flares--; pl.flT = 1.8; pl.flR = pl.human ? 14 : 30; this.emit({ t: 'flare', id: pl.id }); }
  crash(pl) { if (pl.alive) this.kill(pl, null, 'crash'); }
  // ---------- 伤害与得分 ----------
  hurt(T, n, by, w) {
    if (!T.alive || T.prot > 0 || this.over) return; if (this.mis) { if (T.team === 0) n *= [.42, .62, .85, 1.05][this.diff]; } T.hp -= n; T.hurtT = this.t; if (by && by !== T) T.by.set(by.id, (T.by.get(by.id) || 0) + n);
    const m = { t: 'dmg', id: T.id, by: by?.id || 0, n: Math.round(n), w }; this.to(T, m); if (by && by !== T) this.to(by, m); if (T.hp <= 0) this.kill(T, by, w);
  }
  kill(T, by, w) {
    if (!T.alive) return; T.alive = false; T.hp = 0; T.d++; T.rt = this.mis ? 4 : 5; T.streak = 0; T.gun = false; if (!by) { let b = 8; for (const [i, n] of T.by) if (n > b && this.planes.has(i)) { b = n; by = this.planes.get(i); } }
    const as = []; for (const [i, n] of T.by) if (n > 20 && i !== by?.id) { const q = this.planes.get(i); if (q) { q.a++; q.score += 50; as.push(i); } }
    if (by && by !== T && this.hostile(by, T)) { by.k++; by.streak++; by.score += T.spec.heavy ? 200 : T.ace ? 250 : 100; if (this.mode === 'zone') this.score[by.team] += 12; else if (this.mode === 'tdm') this.score[by.team]++; }
    for (const m of this.missiles.values()) if (m.tgt === T.id) m.tgt = 0; const first = !this.first && !!by; if (first) this.first = true; this.emit({ t: 'kill', id: T.id, by: by?.id || 0, w, as, st: by?.streak || 0, first, p: T.b.p.map((v) => Math.round(v)), v: T.b.v.map((v) => Math.round(v)) }); this.mis?.killed?.(this, T, by); if (T.human && this.lives != null) { this.lives--; this.emit({ t: 'lives', n: Math.max(0, this.lives) }); }
  }
  hurtG(g, n, by) {
    if (g.hp <= 0 || this.over) return; g.hp -= n; if (g.hp <= 0) { g.hp = 0; g.at = this.t + g.re; if (by) { by.gk++; by.score += g.K.pts * 5; if (this.mode === 'zone') this.score[by.team] += g.K.pts; } this.emit({ t: 'gk', id: g.id, by: by?.id || 0, pts: g.K.pts }); this.mis?.gkilled?.(this, g, by); } else if (by?.human) this.to(by, { t: 'gh', id: g.id, hp: g.hp / g.max });
  }
  blast(p, r, dmg, gnd, by) { for (const q of this.planes.values()) if (q.alive && this.hostile(by, q)) { const d = dist(q.b.p, p); if (d < r) this.hurt(q, dmg * (1 - d / r * .7), by, 'ugb'); } for (const g of this.ground.values()) if (g.hp > 0 && this.hostile(by, g)) { const d = Math.max(0, dist(g.p, p) - g.K.r * .7); if (d < r) this.hurtG(g, dmg * gnd * (1 - d / r * .7), by); } }
  // ---------- 每帧 ----------
  step(dt) {
    if (this.over) { this.t += dt; for (const p of this.planes.values()) if (p.brain && p.alive) { p.brain.fly(this, norm([p.b.v[0], .05, p.b.v[2]]), .2, 1, dt); stepFlight(p.b, p.spec, dt); } return; }
    this.t += dt; const now = this.now(); for (const p of this.planes.values()) p.hunters = 0; for (const p of this.planes.values()) if (p.brain && p.alive) { const q = this.planes.get(p.brain.tgt); if (q) q.hunters++; }
    for (const p of this.planes.values()) {
      if (!p.alive) { if (p.once) { p.rt -= dt; if (p.rt < -1) this.remove(p.id); continue; } if (this.lives != null && p.human && this.lives <= 0) continue; if ((p.rt -= dt) <= 0) this.spawn(p); continue; }
      p.prot = Math.max(0, p.prot - dt); p.flT = Math.max(0, p.flT - dt); if (p.flares < (p.human ? 3 : 2) && (p.flR -= dt) <= 0) { p.flares++; p.flR = p.human ? 14 : 30; } p.gB = Math.min(30, (p.gB ?? 30) + dt * 24); if (p.human && this.t - p.hurtT > 10 && p.hp < p.hpMax) p.hp = Math.min(p.hpMax, p.hp + dt * 4);
      if (p.brain) { p.brain.update(this, dt); if (!p.alive) continue; stepFlight(p.b, p.spec, dt, p.ace ? 1.12 : 1); p.thr = p.b.in.thr; if (p.b.p[1] < this.T.ground(p.b.p[0], p.b.p[2]) + 3) this.kill(p, null, 'crash'); } else { const s = (now - p.seen) / 1000; if (s > .05 && s < 1.5) p.b.p = add(p.b.p, p.b.v, dt); if (p.b.p[1] < this.T.ground(p.b.p[0], p.b.p[2]) - 60) this.kill(p, null, 'crash'); const o = Math.max(Math.abs(p.b.p[0]), Math.abs(p.b.p[2])); if (o > BOUND + 3500) this.kill(p, null, 'out'); }
    }
    this.collide(); for (const m of [...this.missiles.values()]) this.stepMissile(m, dt); this.stepGround(dt); if (this.zones.length) this.stepZones(dt); if (this.mis && !this.over) this.mis.tick(this, dt); this.scT -= dt; if (this.scT <= 0) { this.scT = .5; this.emit(this.status()); } if (!this.mis) this.checkEnd();
  }
  status() { return { t: 'sc', s: this.score.map((v) => Math.floor(v)), z: this.zones.map((z) => [z.own, +z.prog.toFixed(2)]), T: this.M.time ? Math.max(0, Math.round(this.M.time - this.t)) : Math.round(this.t), b: this.board() }; }
  board() { return [...this.planes.values()].filter((p) => !p.once).map((p) => [p.id, p.k, p.d, p.a, p.score]); }
  collide() { const L = [...this.planes.values()].filter((p) => p.alive && !p.prot); for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) { const a = L[i], b = L[j]; if (!this.hostile(a, b)) continue; if (dist(a.b.p, b.b.p) < (a.spec.size + b.spec.size) * .55 && (a.bT || 0) < this.t) { a.bT = b.bT = this.t + 1.5; this.hurt(a, 70, b, 'ram'); if (b.alive) this.hurt(b, 70, a, 'ram'); } } }
  stepMissile(m, dt) {
    const W = m.W; m.age += dt; m.life -= dt; const by = this.planes.get(m.by) || this.ground.get(m.by) || m, p0 = m.p;
    if (W.bomb) { m.v[1] -= 9.8 * 1.5 * dt; m.p = add(m.p, m.v, dt); if (m.p[1] <= this.T.ground(m.p[0], m.p[2]) + 2 || m.life < 0) { this.missiles.delete(m.id); this.emit({ t: 'mx', id: m.id, r: 'bomb', p: m.p.map((v) => Math.round(v)) }); this.blast(m.p, W.blast, W.dmg * (by.spec?.agm || 1), W.gnd, by); } return; }
    let T = m.tgt ? this.planes.get(m.tgt) || this.ground.get(m.tgt) : null; m.s = Math.min(W.speed, m.s + W.speed * 1.1 * dt);
    if (T && !(T.b ? T.alive : T.hp > 0)) T = null, m.tgt = 0;
    if (T) {
      const tp = T.b ? T.b.p : add(T.p, [0, T.K.h * .4, 0]), tv = T.b ? T.b.v : [0, 0, 0], r = sub(tp, m.p), d = len(r); if (T.b && T.flT > 0 && d < 1700 && !m.fl) { m.fl = 1; if (Math.random() < (m.w === 'qaam' ? .5 : .82)) { m.tgt = 0; m.dec = 1; this.emit({ t: 'mx', id: m.id, r: 'dec', id2: T.id }); T = null; } }
      if (T) { const a = norm(add(r, tv, Math.min(d / m.s * .8, 1.3))), c = dot(m.d, norm(r)); if (m.age > .25 && c < Math.cos((m.w === 'qaam' ? 125 : 68) * RAD)) { m.tgt = 0; T = null; this.emit({ t: 'mx', id: m.id, r: 'lost' }); } else if (m.age > .12) m.d = turnTo(m.d, a, W.turn * RAD * dt * (T.b && T.spec.heavy ? 1.3 : 1)); }
    }
    m.v = mul(m.d, m.s); m.p = add(m.p, m.v, dt);
    if (T) { // 本步内最近距离
      const tp = T.b ? T.b.p : add(T.p, [0, T.K.h * .4, 0]), tv = T.b ? T.b.v : [0, 0, 0], r0 = sub(sub(p0, tp), mul(tv, -dt)), dr = sub(sub(m.p, tp), r0), k = clamp(-dot(r0, dr) / (dot(dr, dr) || 1), 0, 1), d = len(add(r0, dr, k)), R = T.b ? 8 + T.spec.size * .75 : T.K.r * .9 + 6;
      if (d < R) { this.missiles.delete(m.id); this.emit({ t: 'mx', id: m.id, r: 'hit', id2: T.id }); if (T.b) this.hurt(T, W.dmg, by.b || by.K ? by : null, m.w); else this.hurtG(T, W.dmg * W.gnd * (by.spec?.agm || 1), by); return; }
    }
    if (m.life < 0 || m.p[1] < this.T.ground(m.p[0], m.p[2])) { this.missiles.delete(m.id); this.emit({ t: 'mx', id: m.id, r: m.life < 0 ? 'end' : 'gnd', p: m.p.map((v) => Math.round(v)) }); }
  }
  stepGround(dt) {
    for (const g of this.ground.values()) {
      if (g.hp <= 0) { if (g.re && this.t > g.at) { g.hp = g.max; this.emit({ t: 'gnd', g: this.gInfo(g) }); } continue; } if (!g.K.sam && !g.K.aaa) continue; g.rt -= dt; g.at -= dt; let T = null, bd = 1e9; if (g.rt <= 0 || (g.K.aaa && g.at <= 0)) for (const q of this.planes.values()) if (q.alive && q.team !== g.team && !(q.prot > 0)) { const d = dist(q.b.p, g.p); if (d < bd) { bd = d; T = q; } }
      if (g.K.aaa && g.at <= 0) { g.at = .35; if (T && bd < 2100 && Math.random() < .13 + this.diff * .03) this.hurt(T, 2.2, g, 'aaa'); }
      if (g.K.sam && g.rt <= 0) { g.rt = 1; const W = WEAPONS.sam; if (T && bd < W.range * (1 - T.spec.st) && T.b.p[1] > g.p[1] + 110) { g.rt = W.reload * (1.5 - this.diff * .18) * (.8 + Math.random() * .5); const d = norm(add(norm(sub(T.b.p, g.p)), [0, .5, 0])), id = this.nm = this.nm % 65000 + 1; this.missiles.set(id, { id, k: WIX.indexOf('sam'), W, w: 'sam', by: g.id, team: g.team, tgt: T.id, p: add(g.p, [0, 12, 0]), d, s: 160, v: mul(d, 160), life: W.life, age: 0 }); this.emit({ t: 'ms', id, by: g.id, w: 'sam', tgt: T.id, slot: 0 }); } }
    }
  }
  stepZones(dt) {
    this.zones.forEach((z, i) => {
      const n = [0, 0], who = [[], []]; for (const p of this.planes.values()) if (p.alive && p.b.p[1] < 5500 && Math.hypot(p.b.p[0] - z.p[0], p.b.p[2] - z.p[1]) < ZONE_R) { n[p.team]++; who[p.team].push(p); }
      const net = clamp(n[1] - n[0], -3, 3), tm = net > 0 ? 1 : 0; if (net) { z.prog = clamp(z.prog + net * dt / 9, -1, 1); const o = z.prog >= 1 ? 1 : z.prog <= -1 ? 0 : (z.own === 0 && z.prog > 0) || (z.own === 1 && z.prog < 0) ? -1 : z.own; if (o !== z.own) { z.own = o; if (o >= 0) for (const p of who[tm]) { p.zc++; p.score += 80; } this.emit({ t: 'zone', i, own: o }); } } if (z.own >= 0) this.score[z.own] += dt * .85;
    });
  }
  checkEnd() {
    const L = this.M.limit; if (this.M.team) { const [a, b] = this.score; if (a >= L || b >= L || this.t >= this.M.time) this.end(a > b ? 0 : b > a ? 1 : -1); } else { let w = null; for (const p of this.planes.values()) if (!w || p.k > w.k || (p.k === w.k && p.d < w.d)) w = p; if (w && (w.k >= L || this.t >= this.M.time)) this.end(w.team); }
  }
  end(win, why = '') { if (this.over) return; this.over = { win, why }; this.emit({ t: 'end', win, why, time: Math.round(this.t), s: this.score.map((v) => Math.floor(v)), rows: [...this.planes.values()].filter((p) => !p.once).map((p) => ({ id: p.id, name: p.name, team: p.team, ac: p.ac, human: p.human, k: p.k, d: p.d, a: p.a, gk: p.gk, zc: p.zc, score: p.score })).sort((a, b) => b.score - a.score), mis: this.mis ? { id: this.mis.id, stars: win === 0 ? this.mis.stars(this) : 0 } : null }); }
  say(who, m, k = 0) { this.emit({ t: 'say', who, m, k }); }
  // ---------- 同步 ----------
  snapshot(now) {
    const P = []; for (const p of this.planes.values()) { if (!p.alive) { continue; } const b = p.b, h = p.human; P.push({ id: p.id, hp: p.hp / p.hpMax, age: h && p.st != null ? clamp((now - p.st) | 0, 0, 510) : 0, p: b.p, q: b.q, v: b.v, w: b.w, flags: h ? (p.upF & ~(F.prot | F.flare)) | (p.prot > 0 ? F.prot : 0) | (p.flT > 0 ? F.flare : 0) : (p.gun ? F.gun : 0) | (b.in.thr > .5 ? F.ab : 0) | (b.hg > .4 ? F.hg : 0) | (b.in.thr < -.3 ? F.brake : 0) | (p.prot > 0 ? F.prot : 0) | (p.flT > 0 ? F.flare : 0) }); }
    return encSnap(now, P, [...this.missiles.values()].slice(0, 90));
  }
  full(me) { return { t: 'match', mode: this.mode, map: this.map, tod: this.tod, diff: this.diff, mission: this.mis ? { id: this.mis.id, name: this.mis.name, obj: this.mis.obj, brief: this.mis.brief } : null, lives: this.lives, me, planes: [...this.planes.values()].map((p) => ({ ...this.info(p), p: p.b.p, q: p.b.q, s: p.b.s })), ground: [...this.ground.values()].map((g) => this.gInfo(g)), st: this.status() }; }
  // 真人加入：顶替同队 AI；离开后由 AI 补位
  join(human, L, team) {
    const o = { human, name: L.name, ac: L.ac, sp: L.sp, paint: L.paint }; if (this.mis) return this.addPlane({ ...o, team: 0 }); if (!this.M.team) { if (this.began) { const b = [...this.planes.values()].find((p) => !p.human); if (b) this.remove(b.id); } let t = 2; const used = new Set([...this.planes.values()].map((p) => p.team)); while (used.has(t)) t++; return this.addPlane({ ...o, team: t }); }
    const H = [0, 0]; for (const p of this.planes.values()) if (p.human) H[p.team]++; if (team !== 0 && team !== 1) team = H[0] <= H[1] ? 0 : 1; if (H[team] >= TEAM_SIZE) team = 1 - team; if (this.began) { const b = [...this.planes.values()].find((p) => !p.human && p.team === team); if (b) this.remove(b.id); } return this.addPlane({ ...o, team });
  }
  leave(id) { const p = this.planes.get(id); if (!p) return; const t = p.team; this.remove(id); if (!this.mis && !this.over) this.bot(this.M.team ? t : t); }
  loadout(pl, L) { pl.next = L; }
}
