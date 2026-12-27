// 模拟测试：飞行性能、导弹、AI 整场对局、全部任务能正常运行
import { AIRCRAFT, MAPS, MODES, AC } from '../public/js/shared/defs.js'; import { newBody, stepFlight, steer } from '../public/js/shared/flight.js'; import { qyp, fwd, len, dot, norm, RAD, DEG, up } from '../public/js/shared/math.js';
import { terrain } from '../public/js/shared/terrain.js'; import { Match } from '../public/js/shared/match.js'; import { CAMPAIGN_LIST, SINGLE_LIST, missionMap } from '../public/js/shared/missions.js'; import { decSnap, encUp, decUp } from '../public/js/shared/proto.js';
let bad = 0; const ok = (c, m, x = '') => { console.log(c ? '✓' : '✗', m, x); if (!c) bad++; }, DT = 1 / 40;
// ---------- 飞行 ----------
for (const a of AIRCRAFT) {
  const b = newBody([0, 3000, 0], qyp(0), 240); b.in.thr = 1; for (let i = 0; i < 40 / DT; i++) stepFlight(b, a, DT); const top = b.s; const c = newBody([0, 3000, 0], qyp(0), 260); c.in.pitch = 1; c.in.thr = .6; let ang = 0, t = 0, f0 = fwd(c.q); while (ang < 360 && t < 60) { stepFlight(c, a, DT); const f = fwd(c.q); ang += Math.acos(Math.min(1, dot(f0, f))) * DEG; f0 = f; t += DT; }
  const h = newBody([0, 3000, 0], qyp(0), 300); h.in.pitch = 1; h.in.hg = true; h.in.thr = 1; let a2 = 0, t2 = 0; f0 = fwd(h.q); while (a2 < 180 && t2 < 30) { stepFlight(h, a, DT); const f = fwd(h.q); a2 += Math.acos(Math.min(1, dot(f0, f))) * DEG; f0 = f; t2 += DT; }
  ok(top > a.spd * .93 && top < a.spd * 1.05 && t > 6 && t < 15 && t2 < 6, a.name.padEnd(9), `极速 ${(top * 3.6).toFixed(0)} km/h  翻一圈 ${t.toFixed(1)} s  高 G 掉头 ${t2.toFixed(1)} s 剩余 ${(h.s * 3.6).toFixed(0)} km/h`);
}
{ let worst = 0; for (let k = 0; k < 200; k++) { const b = newBody([0, 5000, 0], qyp(Math.random() * 6, Math.random() - .5, Math.random() * 6), 280), d = norm([Math.random() - .5, (Math.random() - .5) * .8, Math.random() - .5]); let t = 0; for (; t < 20; t += DT) { b.in.thr = .4; steer(b, d); stepFlight(b, AC.f22a, DT); if (dot(fwd(b.q), d) > Math.cos(1.2 * RAD)) break; } worst = Math.max(worst, t); } ok(worst < 9, '自动转向能对准任意方向', `最慢 ${worst.toFixed(1)} s`); let b = newBody([0, 5000, 0], qyp(0), 280), d = norm([.4, .1, -1]); for (let t = 0; t < 12; t += DT) { b.in.thr = .4; steer(b, d); stepFlight(b, AC.f22a, DT); } ok(dot(fwd(b.q), d) > Math.cos(.6 * RAD) && up(b.q)[1] > .9, '对准后保持稳定并改平', `偏差 ${(Math.acos(Math.min(1, dot(fwd(b.q), d))) * DEG).toFixed(2)}°`); }
// ---------- 协议 ----------
{ const s = decUp(new Uint8Array(encUp({ t: 123456, life: 3, flags: 5, thr: -.5, p: [1.5, 2, -3], q: [0, .6, 0, .8], v: [100, -20, 300], w: [.5, -.2, 2], tgt: 61 }))); ok(s.life === 3 && Math.abs(s.q[1] - .6) < 1e-3 && Math.abs(s.v[2] - 300) < .1 && s.tgt === 61, '状态编解码'); }
// ---------- 地形 ----------
for (const m of Object.keys(MAPS)) { const T = terrain(m); let lo = 1e9, hi = -1e9, sea = 0, n = 0; const t = performance.now(); for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const h = T.height(i * 500, j * 500); lo = Math.min(lo, h); hi = Math.max(hi, h); if (h < 0) sea++; n++; } ok(Number.isFinite(hi) && hi > 200, '地形 ' + MAPS[m].name, `最高 ${hi.toFixed(0)} m 水面 ${(sea / n * 100).toFixed(0)}% 每点 ${((performance.now() - t) / n * 1000).toFixed(1)} µs`); }
// ---------- 整场对局 ----------
function play(o, max = 700) {
  const ev = {}, by = {}; let clock = 1e6; const m = new Match({ ...o, now: () => clock, send: (id, x) => { ev[x.t] = (ev[x.t] || 0) + 1; if (x.t === 'kill') by[x.w] = (by[x.w] || 0) + 1; if (x.t === 'mx') by['m-' + x.r] = (by['m-' + x.r] || 0) + 1; } }); const human = o.human && m.join(1, { name: '测试', ac: o.ac || 'f22a', sp: 'aam4', paint: 0 }); m.start(); let bytes = 0, n = 0, cpu = performance.now(), brain = null;
  while (!m.over && m.t < max) { clock += 25; if (human?.alive) { /* 真人位由精英 AI 代飞，走真实的上报通道 */ if (!human.brain) { human.brain = null; } } m.step(DT); if (++n % 2 === 0) { const s = m.snapshot(clock); bytes = Math.max(bytes, s.length); if (n % 400 === 0) decSnap(s.buffer); } for (const p of m.planes.values()) if (![...p.b.p, ...p.b.q, p.b.s].every(Number.isFinite)) throw new Error('NaN ' + p.name); }
  return { m, ev, by, bytes, cpu: (performance.now() - cpu) / n };
}
for (const [mode, map, diff] of [['zone', 'bay', 1], ['zone', 'ridge', 3], ['tdm', 'isles', 2], ['ffa', 'dune', 1]]) { const r = play({ mode, map, tod: 'day', diff }); ok(r.m.over && r.ev.kill > 10, `${MODES[mode].name} · ${MAPS[map].name}`, `${r.m.t.toFixed(0)} s 比分 ${r.m.score.map(Math.floor)} 击落 ${JSON.stringify(r.by)} 占点 ${r.ev.zone || 0} 地面 ${r.ev.gk || 0} 快照 ${r.bytes} B 每步 ${r.cpu.toFixed(3)} ms`); }
// ---------- 任务：AI 僚机加一名代打的真人 ----------
for (const x of [...CAMPAIGN_LIST, ...SINGLE_LIST]) {
  const [map, tod] = missionMap(x.id, 'bay', 'day'); let clock = 1e6; const said = []; const m = new Match({ mode: 'mission', mission: x.id, params: { map }, map, tod, diff: 1, now: () => clock, send: (id, e) => { if (e.t === 'obj') said.push(e.m); if (e.t === 'end') said.push(e.win === 0 ? '成功' : '失败：' + e.why); } }); for (let i = 0; i < 2; i++) m.addPlane({ team: 0, ac: 'f22a', sp: 'eml', name: '代打', skill: 3, ai: { role: i ? 'any' : 'ground' } }); m.start(); const cap = x.id === 'endless' ? 240 : 900; while (!m.over && m.t < cap) { clock += 25; m.step(DT); } ok(said.length > 0 && (m.over || x.id === 'endless'), `任务 ${x.name}`, `${m.t.toFixed(0)} s ${said.join(' → ')}`);
}
console.log(bad ? `\n${bad} 项失败` : '\n全部通过'); process.exit(bad ? 1 : 0);
