// 房间逻辑：Node 服务器与房主浏览器（Web Worker）共用这一份。ws 只需提供 readyState / bufferedAmount / send / close
import { MAPS, MODES, AC, MAX_HUMANS, TODS, PAINTS } from './defs.js'; import { Match } from './match.js'; import { decUp, UP } from './proto.js'; import { missionById, missionMap } from './missions.js';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', STEP = 25;
export const newCode = () => Array.from({ length: 5 }, () => ABC[Math.random() * ABC.length | 0]).join('');
const now = () => Date.now(), clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, n), num = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d), pick = (a) => a[Math.random() * a.length | 0];
const send = (c, o) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); };
const cast = (r, o, ex) => { const m = JSON.stringify(o); for (const c of r.players) if (c !== ex && c.ws.readyState === 1) c.ws.send(m); };
const load = (o, c) => { const a = AC[o.ac]; c.ac = a && !a.heavy ? a.id : c.ac || 'fa18f'; const s = AC[c.ac].sp; c.sp = s.includes(o.sp) ? o.sp : s[0]; c.paint = num(o.paint, -1, PAINTS.length - 1, 0) | 0; };
const pub = (c) => ({ id: c.id, name: c.name, ac: c.ac, sp: c.sp, paint: c.paint, lvl: c.lvl, rp: c.rp, team: c.team, pid: c.pid || 0, ok: c.loaded });
export function fixCfg(o, old = {}) {
  const c = { mode: 'zone', map: 'bay', tod: 'day', diff: 1, mission: '', ...old }; if (o && typeof o === 'object') { if (Object.hasOwn(MODES, o.mode)) c.mode = o.mode; if (Object.hasOwn(MAPS, o.map)) c.map = o.map; if (Object.hasOwn(TODS, o.tod)) c.tod = o.tod; c.diff = num(o.diff, 0, 3, c.diff) | 0; if (o.mission !== undefined) c.mission = clean(o.mission, 12); }
  if (c.mode === 'mission') { c.mission = missionById(c.mission, c).id; [c.map, c.tod] = missionMap(c.mission, c.map, c.tod); } else c.mission = ''; if (!MAPS[c.map].tod.includes(c.tod)) c.tod = MAPS[c.map].tod[0]; return c;
}
export const maxOf = (cfg) => (cfg.mode === 'mission' ? 4 : cfg.mode === 'ffa' ? 12 : MAX_HUMANS);

export class Lobby {
  constructor({ single = null, loadWait = 20000 } = {}) { this.single = single; this.loadWait = loadWait; this.rooms = new Map(); this.clients = new Set(); this.nextId = 1; }
  run() { let last = performance.now(), n = 0, acc = 0; this.iv = setInterval(() => { const t = performance.now(); acc = Math.min(acc + t - last, 250); last = t; let k = 0; while (acc >= STEP) { acc -= STEP; k++; for (const r of this.rooms.values()) this.tick(r, STEP / 1000); } if (k && (n += k) >= 2) { n = 0; for (const r of this.rooms.values()) this.snap(r); } }, 12); this.iv2 = setInterval(() => { for (const c of this.clients) c.budget = Math.min(260, c.budget + 120); }, 1000); return this; }
  stop() { clearInterval(this.iv); clearInterval(this.iv2); }
  connect(ws, owner = true) {
    const c = { id: this.nextId++, ws, owner, name: '', lvl: 1, rp: 0, team: -1, room: null, pid: 0, budget: 260, loaded: false }; load({}, c); this.clients.add(c);
    return {
      message: (d) => {
        if (--c.budget < 0) return; const M = c.room?.match, pl = M && c.pid ? M.planes.get(c.pid) : null;
        if (typeof d !== 'string') { if (pl && d.byteLength === UP) { const s = decUp(d); if (s) M.up(pl, s); } return; }
        let m; try { m = JSON.parse(d); } catch { return; } if (m && typeof m.t === 'string' && Object.hasOwn(H, m.t) && (c.name || m.t === 'hello' || m.t === 'ping')) { try { H[m.t].call(this, c, m, pl, M); } catch (e) { console.error('消息处理错误', m.t, e.stack || e.message); } }
      },
      close: () => { this.leave(c); this.clients.delete(c); },
    };
  }
  // ---------- 房间 ----------
  make(isPublic, cfg) { let c = this.single; if (!c) do c = newCode(); while (this.rooms.has(c)); const r = { code: c, public: isPublic, players: [], host: null, cfg: fixCfg(cfg), phase: 'lobby', match: null, t: 0 }; this.rooms.set(c, r); return r; }
  rename(code) { const r = this.rooms.get(this.single); this.single = code; if (!r) return; this.rooms.delete(r.code); r.code = code; this.rooms.set(code, r); cast(r, { t: 'code', code }); }
  info(r) { return { t: 'room', code: r.code, public: r.public, host: r.host?.id, cfg: r.cfg, phase: r.phase, players: r.players.map(pub), max: maxOf(r.cfg) }; }
  sync(r) { const i = this.info(r); for (const c of r.players) send(c, { ...i, you: c.id }); }
  leave(c) { const r = c.room; if (!r) return; if (r.match && c.pid) r.match.leave(c.pid); c.room = null; c.pid = 0; c.loaded = false; r.players = r.players.filter((p) => p !== c); if (!r.players.length) { this.rooms.delete(r.code); return; } if (r.host === c) r.host = r.players[0]; cast(r, { t: 'bye', id: c.id, name: c.name }); this.sync(r); }
  join(c, r) {
    if (c.room === r) return send(c, { t: 'err', m: '你已经在这个房间里了' }); if (r.players.length >= maxOf(r.cfg)) return send(c, { t: 'err', m: `房间已满（最多 ${maxOf(r.cfg)} 人）` });
    this.leave(c); c.room = r; c.loaded = false; const n = [0, 0]; for (const p of r.players) if (p.team >= 0) n[p.team]++; c.team = n[0] <= n[1] ? 0 : 1; r.players.push(c); r.host ||= c; cast(r, { t: 'hey', id: c.id, name: c.name }, c); this.sync(r); if (r.phase !== 'lobby') send(c, { t: 'load', cfg: r.cfg });
  }
  // ---------- 对局流程：lobby → load（各自生成战区）→ play → end ----------
  begin(r) { r.phase = 'load'; r.t = 0; r.paused = false; r.match = null; for (const c of r.players) { c.loaded = false; c.pid = 0; } cast(r, { t: 'load', cfg: r.cfg }); this.sync(r); }
  enter(r, c) { const p = r.match.join(c.id, c, c.team); if (!p) return; c.pid = p.id; if (p.team < 2) c.team = p.team; }
  play(r) {
    const M = r.match = new Match({ ...r.cfg, params: r.cfg, now, send: (id, m) => { if (id == null) { for (const c of r.players) if (c.pid && c.ready) send(c, m); } else { const c = r.players.find((x) => x.pid === id); if (c?.ready) send(c, m); } } }); r.phase = 'play'; r.t = 0;
    for (const c of r.players) c.ready = false; for (const c of r.players) if (c.loaded) this.enter(r, c); M.start(); for (const c of r.players) if (c.pid) { send(c, M.full(c.pid)); c.ready = true; } this.sync(r);
  }
  tick(r, dt) {
    if (r.paused && r.players.length === 1) return; r.t += dt; if (r.phase === 'load') { if (r.players.length && (r.players.every((c) => c.loaded) || (r.t * 1000 > this.loadWait && r.players.some((c) => c.loaded)))) this.play(r); return; } if (!r.match) return;
    try { r.match.step(dt); } catch (e) { console.error('对局出错', e.stack); r.match = null; r.phase = 'lobby'; cast(r, { t: 'err', m: '对局出错，已返回房间' }); this.sync(r); return; }
    if (r.phase === 'play' && r.match.over) { r.phase = 'end'; r.t = 0; this.sync(r); } else if (r.phase === 'end' && r.t > 18 && r.cfg.mode !== 'mission') { if (r.public) { const L = Object.keys(MAPS).filter((m) => m !== r.cfg.map), map = pick(L); r.cfg = fixCfg({ map, tod: pick(MAPS[map].tod) }, r.cfg); this.begin(r); } else this.back(r); }
  }
  back(r) { r.phase = 'lobby'; r.match = null; for (const c of r.players) { c.pid = 0; c.loaded = false; c.ready = false; } cast(r, { t: 'back' }); this.sync(r); }
  snap(r) { if (!r.match || r.phase === 'load' || (r.paused && r.players.length === 1)) return; const b = r.match.snapshot(now()); for (const c of r.players) if (c.ready && c.ws.readyState === 1 && !(c.ws.bufferedAmount > 65536)) c.ws.send(b.slice()); }
}
const inLobby = (r) => r.phase === 'lobby' || r.phase === 'end';
// 消息处理；this 为 Lobby，c 为发送者，pl 为其战机，M 为对局
const H = {
  hello(c, m) { c.name = clean(m.name, 12) || '飞行员' + c.id; load(m, c); c.lvl = num(m.lvl, 1, 99, 1) | 0; c.rp = num(m.rp, 0, 99999, 0) | 0; send(c, { t: 'hi', id: c.id, now: now() }); },
  create(c, m) { if (this.single && (!c.owner || this.rooms.size)) return; const r = this.make(!!m.pub, m.cfg); this.join(c, r); if (m.go || r.public) this.begin(r); },
  quick(c, m) { if (this.single) return; const mode = ['zone', 'tdm', 'ffa'].includes(m.mode) ? m.mode : 'zone'; let best = null; for (const r of this.rooms.values()) if (r.public && r.cfg.mode === mode && r !== c.room && r.players.length < maxOf(r.cfg) && (!best || r.players.length > best.players.length)) best = r; if (best) return this.join(c, best); if (c.room?.public) return send(c, { t: 'err', m: '你已经在公开房间里了' }); const map = pick(Object.keys(MAPS)), r = this.make(true, { mode, map, tod: pick(MAPS[map].tod), diff: 1 }); this.join(c, r); this.begin(r); },
  join(c, m) { const r = this.rooms.get(clean(m.code, 8).toUpperCase()); if (!r) return send(c, { t: 'err', m: '找不到该房间，请检查房间号' }); this.join(c, r); },
  leave(c) { this.leave(c); send(c, { t: 'left' }); },
  ping(c, m) { send(c, { t: 'pong', c: m.c, s: now() }); },
  chat(c, m) { const s = clean(m.m, 60); if (s && c.room) cast(c.room, { t: 'chat', id: c.id, pid: c.pid, name: c.name, m: s }); },
  load(c, m, pl, M) { load(m, c); c.lvl = num(m.lvl, 1, 99, c.lvl) | 0; c.rp = num(m.rp, 0, 99999, c.rp) | 0; if (pl) M.loadout(pl, { ac: c.ac, sp: c.sp, paint: c.paint }); if (c.room) this.sync(c.room); },
  team(c, m) { const r = c.room, t = m.team === 1 ? 1 : 0; if (!r || !inLobby(r)) return; if (r.players.filter((p) => p.team === t && p !== c).length >= 8) return send(c, { t: 'err', m: '该阵营已满' }); c.team = t; this.sync(r); },
  cfg(c, m) { const r = c.room; if (!r || r.host !== c || !inLobby(r)) return; const n = fixCfg(m.cfg, r.cfg); if (r.players.length > maxOf(n)) return send(c, { t: 'err', m: `该模式最多 ${maxOf(n)} 人` }); r.cfg = n; this.sync(r); },
  start(c, m) { const r = c.room; if (!r || r.host !== c || !inLobby(r)) return; if (m.cfg) H.cfg.call(this, c, m); this.begin(r); },
  back(c) { const r = c.room; if (r && r.host === c && !r.public && r.phase !== 'lobby') this.back(r); },
  pause(c, m) { const r = c.room; if (r && r.host === c && r.players.length === 1 && !r.public) r.paused = !!m.on; }, // 仅单人时有效
  loaded(c) { const r = c.room; if (!r || r.phase === 'lobby' || c.loaded) return; c.loaded = true; if (r.phase === 'load') return this.sync(r); if (r.match && !c.pid) { this.enter(r, c); if (c.pid) { send(c, r.match.full(c.pid)); c.ready = true; } this.sync(r); } },
  fire(c, m, pl, M) { if (pl) M.fire(pl, m); }, gun(c, m, pl, M) { if (pl) M.gunHits(pl, m.h); }, flare(c, m, pl, M) { if (pl) M.flare(pl); }, crash(c, m, pl, M) { if (pl) M.crash(pl); },
};
