// 本地档案：等级、点数、机体、涂装、段位、成就、设置。只存在这台设备的浏览器里
import { AC, AIRCRAFT, PAINTS, levelOf, rankOf, RANKS } from '../shared/defs.js'; import { clamp } from '../shared/math.js';
const KEY = 'ace-skies-1', NAMES = ['长风', '夜隼', '雷鸟', '银翼', '孤星', '流云', '破浪', '青锋', '惊雷', '北斗'];
const DEF = () => ({ name: NAMES[Math.random() * NAMES.length | 0] + (10 + Math.random() * 90 | 0), xp: 0, cr: 3000, rp: 0, own: ['fa18f', 'rafale'], ac: 'rafale', load: {}, stars: {}, ach: {}, best: 0, st: { k: 0, d: 0, a: 0, gk: 0, zc: 0, win: 0, n: 0, heavy: 0, gun: 0, coop: 0, streak: 0 }, set: { q: '', scheme: 'mouse', sens: 1, invert: false, vol: .8, mus: .5, voice: true, fov: 1, hud: 1, shake: 1 } });
export const ACHS = [
  { id: 'first', name: '首次击落', desc: '击落第一架敌机', n: 1, v: (s) => s.k, cr: 1000 }, { id: 'ace5', name: '五机王牌', desc: '累计击落 5 架', n: 5, v: (s) => s.k, cr: 2000 }, { id: 'k50', name: '空中猎手', desc: '累计击落 50 架', n: 50, v: (s) => s.k, cr: 8000 }, { id: 'k200', name: '天空主宰', desc: '累计击落 200 架', n: 200, v: (s) => s.k, cr: 25000 },
  { id: 'gun10', name: '狗斗之魂', desc: '用航炮击落 10 架', n: 10, v: (s) => s.gun, cr: 6000 }, { id: 'st5', name: '势不可挡', desc: '一条命连续击落 5 架', n: 5, v: (s) => s.streak, cr: 6000 }, { id: 'gk50', name: '焦土', desc: '摧毁 50 个地面或海上目标', n: 50, v: (s) => s.gk, cr: 8000 }, { id: 'zc20', name: '制空权', desc: '参与占领 20 次空域', n: 20, v: (s) => s.zc, cr: 8000 },
  { id: 'hv5', name: '巨兽克星', desc: '击落 5 架轰炸机', n: 5, v: (s) => s.heavy, cr: 5000 }, { id: 'win10', name: '常胜中队', desc: '赢得 10 场对战', n: 10, v: (s) => s.win, cr: 10000 }, { id: 'camp', name: '苍穹之上', desc: '通关全部 6 章战役', n: 6, v: (s, p) => Object.keys(p.stars).filter((k) => /^c\d/.test(k) && p.stars[k]).length, cr: 20000 }, { id: 'star18', name: '完美出击', desc: '战役集齐 18 颗星', n: 18, v: (s, p) => Object.entries(p.stars).reduce((n, [k, v]) => n + (/^c\d/.test(k) ? v : 0), 0), cr: 40000 },
  { id: 'coop', name: '并肩作战', desc: '与真人玩家同场完成 5 场', n: 5, v: (s) => s.coop, cr: 6000 }, { id: 'all', name: '全机库', desc: '拥有全部机体', n: AIRCRAFT.length, v: (s, p) => p.own.length, cr: 30000 },
];
class Profile {
  constructor() { const d = DEF(); let o = null; try { o = JSON.parse(localStorage.getItem(KEY)); } catch { /* 存档损坏或被禁用时用默认值 */ } this.d = { ...d, ...(o || {}), st: { ...d.st, ...o?.st }, set: { ...d.set, ...o?.set } }; this.fresh = !o; if (!Array.isArray(this.d.own) || !this.d.own.length) this.d.own = d.own; this.d.own = this.d.own.filter((i) => AC[i] && !AC[i].heavy); if (!this.d.own.includes(this.d.ac)) this.d.ac = this.d.own[0]; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* 无痕模式下不保存 */ } }
  get set() { return this.d.set; } get lv() { return levelOf(this.d.xp); } get rank() { return rankOf(this.d.rp); } get rankName() { return RANKS[this.rank]; }
  load(id = this.d.ac) { const s = AC[id].sp, l = this.d.load[id] || {}; return { ac: id, sp: s.includes(l.sp) ? l.sp : s[0], paint: PAINTS[l.paint] && PAINTS[l.paint].lv <= this.lv.l ? l.paint : 0 }; }
  setLoad(id, o) { this.d.load[id] = { ...this.d.load[id], ...o }; this.save(); }
  hello(ac) { return { name: this.d.name, ...this.load(ac), lvl: this.lv.l, rp: this.d.rp }; }
  owns(id) { return this.d.own.includes(id); }
  buy(id) { const a = AC[id]; if (this.owns(id) || this.lv.l < a.lv || this.d.cr < a.cost) return false; this.d.cr -= a.cost; this.d.own.push(id); this.save(); return true; }
  // 一局结束后的结算。r: { row, win, mode, humans, place, stars, mission, gun, heavy, streak, time }
  settle(r) {
    const d = this.d, s = d.st, row = r.row || { k: 0, d: 0, a: 0, gk: 0, zc: 0, score: 0 }, l0 = this.lv.l, mis = r.mode === 'mission', star0 = d.stars[r.mission] || 0; let xp = Math.round(row.score * .9 + Math.min(500, r.time) * .9 + (r.win ? 500 : 0)), cr = Math.round(row.score * 1.6 + (r.win ? 1500 : 400)); if (mis && r.stars > star0) { d.stars[r.mission] = r.stars; cr += (r.stars - star0) * 1500; xp += (r.stars - star0) * 300; } if (r.test) { xp = Math.round(xp * .3); cr = Math.round(cr * .3); }
    s.k += row.k; s.d += row.d; s.a += row.a; s.gk += row.gk; s.zc += row.zc; s.n++; s.gun += r.gun | 0; s.heavy += r.heavy | 0; s.streak = Math.max(s.streak, r.streak | 0); if (r.humans > 1) s.coop++; let rp = 0; if (!mis) { if (r.win) s.win++; rp = Math.round((r.win ? 24 : -14) + clamp((row.k - row.d) * 2.5, -10, 24) + (row.gk + row.zc * 3) * .6); rp = clamp(rp, -20, 60); rp = Math.max(-d.rp, rp); d.rp += rp; }
    d.xp += xp; d.cr += cr; const got = this.check(); const l1 = this.lv.l, un = [...AIRCRAFT.filter((a) => a.lv > l0 && a.lv <= l1).map((a) => `机体 ${a.name} 可购买`), ...PAINTS.filter((a) => a.lv > l0 && a.lv <= l1).map((a) => `涂装「${a.name}」已解锁`)]; this.save(); return { xp, cr, rp, l0, l1, un, got };
  }
  check() { const got = []; for (const a of ACHS) if (!this.d.ach[a.id] && a.v(this.d.st, this.d) >= a.n) { this.d.ach[a.id] = 1; this.d.cr += a.cr; got.push(a); } return got; }
}
export const prof = new Profile();
