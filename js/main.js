// 入口：启动、画面循环、联机流程
import { Engine } from './gfx/engine.js'; import { setDetail } from './gfx/planes.js'; import { loadArt } from './gfx/art.js'; import { FX } from './gfx/fx.js'; import { World } from './game/world.js'; import { Game } from './game/game.js'; import { Hud, mapImage } from './game/hud.js'; import { Input } from './game/input.js'; import { Sound } from './game/audio.js'; import { prof } from './game/profile.js'; import { Net } from './net/net.js'; import { P2P, P2PSocket } from './net/p2p.js'; import { Stage } from './ui/stage.js'; import { UI } from './ui/menu.js'; import { terrain } from './shared/terrain.js'; import { MAPS, AC } from './shared/defs.js';
const $ = (s) => document.querySelector(s), nap = (ms = 0) => new Promise((r) => setTimeout(r, ms));
class App {
  constructor() { this.state = 'boot'; this.prof = prof; this.art = {}; this.th = { ac: {}, card: {} }; this.paused = false; this.typing = false; this.solo1 = false; this.test = null; this.last = 0; this.ft = 16; }
  async boot() {
    const pr = (v, t) => { $('#boot em').style.width = v * 100 + '%'; if (t) $('#boot p').textContent = t; }; pr(.06); await nap(30);
    try { this.E = new Engine($('#gl')); } catch (e) { console.error(e); $('#boot p').textContent = '无法启动 3D 画面。请使用最新版 Chrome、Edge 或 Firefox，并开启硬件加速。'; return; }
    setDetail(this.E.detail); const art = loadArt(this.E.r, (k) => { this.dl = k; }); art.catch(() => {}); this.fx = new FX(this.E); this.world = new World(this.E); this.snd = new Sound(prof.set); this.inp = new Input($('#gl'), prof.set); this.net = new Net(P2P ? () => new P2PSocket() : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); this.hud = new Hud($('#hud'), this.E.cam, prof.set); this.game = new Game(this); this.stage = new Stage(this); this.ui = new UI(this); this.bind(); pr(.14, '正在绘制战区地图'); await nap();
    for (const [i, m] of Object.keys(MAPS).entries()) { const T = terrain(m); this.art[m] = mapImage({ map: m, ground: { at: (x, z) => T.height(x, z) }, city: {} }, 400).cv.toDataURL('image/webp', .86); pr(.14 + (i + 1) * .06); await nap(); }
    { const t = setInterval(() => pr(.32 + this.dl * .08, `正在下载模型与贴图 ${Math.round(this.dl * 100)}%`), 100); pr(.32); try { await art; } catch (e) { console.error(e); $('#boot p').textContent = '模型或贴图没有下载完整，请检查网络后刷新页面。'; return; } finally { clearInterval(t); } }
    pr(.4, '正在生成海岬都市'); await this.world.load('bay', 'dusk', (v) => pr(.4 + v * .25)); this.E.setQuality(prof.set.q || 'high'); pr(.68, '正在整备战机'); await nap(); this.th = await this.stage.thumbs((v) => pr(.68 + v * .3)); if (!prof.set.q) this.E.setQuality(this.bench()); this.apply(); this.ui.menu(); addEventListener('pointerdown', () => this.snd.start(), { capture: true }); addEventListener('keydown', () => this.snd.start(), { capture: true }); this.snd.music('menu'); requestAnimationFrame((t) => { this.last = t; this.frame(t); }); pr(1); $('#boot').classList.add('off'); setTimeout(() => $('#boot').remove(), 700); this.ready = true;
    const q = new URLSearchParams(location.search).get('room'); if (q) { history.replaceState(null, '', location.pathname); this.join(q); } else if (prof.fresh) { prof.save(); this.ui.nameBox(true); } if (!matchMedia('(any-pointer:fine)').matches) this.ui.toast('需要键盘、鼠标或手柄才能驾驶，请用电脑打开', 1);
  }
  // 按实际渲染耗时选默认画质
  bench() { const E = this.E, g = E.r.getContext(), b = new Uint8Array(4), run = (n) => { const t = performance.now(); for (let i = 0; i < n; i++) E.render(.016, {}); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, b); return (performance.now() - t) / n; }; run(2); const t = run(6); return t < 11 ? 'high' : t < 22 ? 'mid' : 'low'; }
  apply() { const s = prof.set; if (s.q && s.q !== this.E.qid) this.E.setQuality(s.q); this.snd.vol(); if (!s.voice) this.snd.hush(); }
  view(v) { if (this.state === 'play') return; if (v === 'menu') { if (this.state !== 'menu') { this.state = 'menu'; this.scene(); } else this.stage.hero(); } else { this.stage.stop(); this.state = v; } }
  scene() { if (this.world.map !== 'bay' || this.world.tod !== 'dusk') { this.state = 'wait'; this.world.load('bay', 'dusk').then(() => { if (this.state === 'wait') { this.state = 'menu'; this.stage.start(); } }); } else this.stage.start(); }
  home() { this.test = null; this.ui.menu(); }
  hangar(id) { this.ui.hangar(id); }
  full() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }
  // ---------- 联机流程 ----------
  bind() {
    const n = this.net; n.handle('room', (r) => { if (this.ui.name === 'lobby' || (r.phase === 'lobby' && this.state !== 'play')) { if (r.phase === 'lobby') { this.ui.close(); this.ui.lobby(r); } } }); n.handle('code', () => { if (this.ui.name === 'lobby') this.ui.lobby(n.room); }); n.handle('link', () => { if (this.ui.name === 'lobby' && n.room) this.ui.lobby(n.room); });
    n.handle('hey', (m) => { if (!this.solo1) this.say('', `${m.name} 加入了`); }); n.handle('bye', (m) => this.say('', `${m.name} 离开了`)); n.handle('chat', (m) => { if (this.state !== 'play') this.chat(m); }); n.handle('err', (m) => { this.ui.close(); this.ui.toast(m.m, 1); if (this.moving && !n.room) { this.moving = false; this.quit(); } }); n.handle('load', (m) => this.load(m.cfg)); n.handle('match', (m) => { this.moving = false; this.play(m); }); n.handle('back', () => { this.endPlay(); this.ui.lobby(n.room); }); n.handle('down', (e) => this.down(e));
    const I = this.inp.on; Object.assign(I, { fire: () => !this.blocked && this.game.fire(), switch: (d) => !this.blocked && this.game.sw(d), pick: (i) => !this.blocked && this.game.choose(['gun', 'msl', 'sp'][i]), vtol: () => !this.blocked && this.game.vtol(), flare: () => !this.blocked && this.game.flare(), view: () => !this.blocked && this.game.setView(), target: () => !this.blocked && this.game.nextTgt(), map: () => { this.hud.big = !this.hud.big; }, board: (v) => { this.hud.board = v; }, chat: () => { if (this.blocked || this.solo1) return; this.typing = true; this.ui.chatOpen(() => { this.typing = false; }); }, menu: () => (this.ui.modal ? this.resume() : this.pause()), unlock: () => { if (!this.typing && this.state === 'play' && !this.game.over) this.pause(); } });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.ui.modal && this.state !== 'play') this.ui.close(); });
  }
  get blocked() { return this.paused || this.typing; }
  hello() { const l = prof.hello(this.test || undefined); return l; }
  async need() { if (!this.net.ready) await this.net.connect(this.hello()); else this.net.send({ t: 'load', ...this.hello() }); }
  async ask(m, text) { this.ui.logs = []; if (text) this.ui.busy(text, () => this.quit(true)); const k = (this.op = (this.op || 0) + 1); try { await this.need(); if (k !== this.op) return; this.net.send(m); } catch (e) { this.ui.close(); this.ui.toast(e.message, 1); } }
  quick(mode) { this.solo1 = false; this.test = null; return this.ask({ t: 'quick', mode }, '正在寻找对局'); }
  create(cfg) { this.solo1 = false; this.test = null; return this.ask({ t: 'create', cfg }, '正在创建房间'); }
  join(code) { code = String(code || '').trim().toUpperCase(); if (!code) return this.ui.toast('请先输入房间号', 1); this.solo1 = false; this.test = null; return this.ask({ t: 'join', code }, `正在加入 ${code}`); }
  solo(cfg) { this.solo1 = true; return this.ask({ t: 'create', cfg, local: true, go: true }); }
  trial(id) { this.test = id; this.solo({ mode: 'mission', mission: 'air', map: 'bay', tod: 'day', diff: 0 }); }
  restart() { this.resume(true); this.net.send({ t: 'back' }); this.net.send({ t: 'start' }); }
  loadout() { this.net.send({ t: 'load', ...prof.hello() }); }
  quit(stay) { this.op = (this.op || 0) + 1; if (P2P) { this.net.close(); this.net.ready = false; this.net.room = null; } else if (this.net.room) this.net.send({ t: 'leave' }); this.net.room = null; if (!stay) { this.endPlay(); this.solo1 = false; this.ui.menu(); } }
  leave() { this.quit(); this.test = null; }
  // 断线：私人与公开房间都尝试回到原房间，直连版由剩下的人接替房主
  async down({ room }) { const was = this.state === 'play' || this.state === 'load'; if (!room || this.solo1) { this.ui.close(); if (was || this.ui.name === 'lobby') { this.ui.toast('连接已断开', 1); this.quit(); } return; } this.moving = true; this.endPlay(); this.ui.menu(); this.ui.busy(P2P ? '房主已离开，正在接替房间' : '连接中断，正在重新加入', () => { this.moving = false; this.quit(true); }); for (let i = 0; i < 6 && this.moving; i++) { try { await this.net.connect(this.hello()); if (!this.moving) return; this.net.send({ t: 'join', code: room.code, claim: true, cfg: room.cfg, mode: room.cfg.mode }); return; } catch { await nap(1500); } } if (this.moving) { this.moving = false; this.ui.close(); this.ui.toast('无法重新连接', 1); } }
  async load(cfg) { this.ui.close(); this.endPlay(true); this.stage.stop(); this.state = 'load'; this.snd.music(null); this.ui.loading(cfg); const k = (this.lk = (this.lk || 0) + 1); await nap(40); await this.world.load(cfg.map, cfg.tod, (v) => this.ui.progress(v)); if (k !== this.lk || this.state !== 'load') return; this.net.send({ t: 'loaded' }); }
  play(m) { this.ui.play(); this.state = 'play'; this.paused = this.typing = false; clearTimeout(this.et); this.game.begin(m); }
  endPlay(keep) { clearTimeout(this.et); this.paused = this.typing = false; if (this.state === 'play' || this.game.on) { this.inp.stop(); this.game.clear(); this.hud.stop(); } if (!keep) { this.snd.music('menu'); this.state = 'idle'; } }
  ending(m, win) { this.paused = this.typing = false; this.ui.close(); this.hud.big = this.hud.board = false; const g = this.game, row = m.rows.find((r) => r.id === g.meId), got = prof.settle({ row, win, mode: g.mode, humans: m.rows.filter((r) => r.human).length, stars: m.mis?.stars || 0, mission: m.mis?.id, gun: g.cnt.gun, heavy: g.cnt.heavy, streak: g.cnt.streak, time: m.time, test: !!this.test }); this.et = setTimeout(() => { if (this.game.on) this.ui.results(m, win, got); }, 3400); }
  chat(m) { this.say(m.name, m.m); } say(n, m) { this.ui.chatLine(n, m); } alive() {}
  pause() { if (this.state !== 'play' || this.game.over || this.ui.modal) return; this.paused = true; this.inp.free(); this.ui.pause(); if (this.solo1) this.net.send({ t: 'pause', on: true }); this.snd.fly({ on: 0 }, .1); }
  resume(quiet) { this.ui.close(); this.paused = false; if (this.solo1) this.net.send({ t: 'pause', on: false }); if (!quiet) this.inp.lock(); }
  // ---------- 画面循环 ----------
  frame(t) {
    requestAnimationFrame((q) => this.frame(q)); const raw = (t - this.last) / 1000, dt = Math.min(.05, Math.max(.001, raw)); this.last = t; const E = this.E; try {
      if (this.state === 'play') { if (!(this.paused && this.solo1)) { this.game.update(dt); this.fx.update(dt, E.cam.position, this.world.floor); } this.world.view(E.cam.position, E.q); E.render(this.paused && this.solo1 ? 0 : dt, this.game.rfx || {}); this.hud.draw(dt); this.ui.tick(dt); if (this.ui.hintEl) this.ui.hintEl.hidden = !(!this.inp.locked && !this.inp.usePad && !this.blocked && !this.game.over && this.ui.name === 'play'); }
      else if (this.state === 'menu') { this.stage.update(dt); this.fx.update(dt, E.cam.position, this.world.floor); this.world.view(E.cam.position, E.q); E.render(dt, {}); this.ui.tick(dt); } else if (this.state === 'hangar') this.stage.renderHangar(dt, 0);
    } catch (e) { if (!this.err || performance.now() - this.err > 3000) { this.err = performance.now(); console.error(e); } }
    // 动态分辨率：持续掉帧时降低渲染分辨率
    if (raw < .2 && (this.state === 'play' || this.state === 'menu')) { this.ft += (raw * 1000 - this.ft) * .03; this.fc = (this.fc || 0) + 1; if (this.fc > 90) { const d = E.dyn || 1; if (this.ft > 21 && d > .55) { E.resize(d * .88); this.fc = 0; this.up = (this.up || 0) + 1; } else if (this.ft < 14.5 && d < 1 && (this.up || 0) < 4) { E.resize(Math.min(1, d * 1.08)); this.fc = 0; } } }
  }
}
const app = (window.app = new App()); app.boot().catch((e) => { console.error(e); $('#boot p').textContent = '启动失败：' + e.message; }); export { AC };
