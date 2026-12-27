// 输入：键鼠（鼠标指向 / 键盘直控）与手柄
import { clamp } from '../shared/math.js';
export class Input {
  constructor(el, set) { this.el = el; this.set = set; this.k = new Set(); this.b = new Set(); this.mx = this.my = 0; this.on = {}; this.active = false; this.pad = null; this.pb = []; this.usePad = false; this.lookX = this.lookY = 0; this.tR = 0;
    addEventListener('keydown', (e) => { if (!this.active) return; if (e.target.closest?.('input,textarea')) return; if (['Tab', 'Space', 'AltLeft', 'F1', 'Slash', 'Quote', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.usePad = false; this.k.add(e.code); this.press(e.code); });
    addEventListener('keyup', (e) => { this.k.delete(e.code); if (this.active) this.release(e.code); }); addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => { if (this.active && this.locked) { this.mx += clamp(e.movementX, -400, 400); this.my += clamp(e.movementY, -400, 400); this.usePad = false; } });
    el.addEventListener('mousedown', (e) => { if (!this.active) return; e.preventDefault(); if (this.soft) this.lock(true); else if (!this.locked) { this.lock(true); return; } this.b.add(e.button); if (e.button === 2) this.emit('fire'); if (e.button === 3 || e.button === 4) this.emit('switch'); }); addEventListener('mouseup', (e) => this.b.delete(e.button)); el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('wheel', (e) => { if (this.active) { e.preventDefault(); this.emit('switch'); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; this.soft = false; if (was && !this.locked) { this.b.clear(); if (this.active) this.emit('unlock'); } }); addEventListener('gamepaddisconnected', () => { this.usePad = false; });
  }
  emit(n, v) { this.on[n]?.(v); }
  // 锁定指针；玩家点击后仍被浏览器拒绝时，改用未锁定的鼠标移动量
  lock(clicked) { const no = () => { if (clicked && this.active && !document.pointerLockElement) this.soft = this.locked = true; }; try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => { try { const q = this.el.requestPointerLock(); q?.catch?.(no); } catch { no(); } }); } catch { no(); } }
  start() { this.active = true; this.clear(); this.lock(); } stop() { this.active = false; this.clear(); if (this.soft) this.soft = this.locked = false; if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.k.clear(); this.b.clear(); this.mx = this.my = 0; }
  press(c) { const M = { KeyF: 'switch', KeyG: 'flare', KeyX: 'flare', KeyV: 'view', KeyM: 'map', KeyT: 'chat', Enter: 'chat', Escape: 'menu', KeyP: 'menu', KeyL: 'switch' }; if (c === 'KeyR') { this.tR = performance.now(); return; } if (c === 'Tab') return this.emit('board', true); if ((this.set.scheme === 'mouse' && c === 'Space') || c === 'KeyK') return this.emit('fire'); if (M[c]) this.emit(M[c]); }
  release(c) { if (c === 'KeyR' && performance.now() - this.tR < 260) this.emit('target'); if (c === 'Tab') this.emit('board', false); }
  get mouse() { return this.set.scheme === 'mouse' && !this.usePad; }
  poll(dt) {
    const K = this.k, h = (...c) => c.some((x) => K.has(x)), ax = (a, b) => (b ? 1 : 0) - (a ? 1 : 0), o = { pitch: 0, roll: 0, yaw: ax(h('KeyQ'), h('KeyE')), thr: 0, hg: false, gun: false, fire: false, aim: this.mouse, dx: this.mx, dy: this.my, look: h('KeyR') && performance.now() - this.tR > 260, free: h('KeyC') || this.b.has(1), back: h('KeyB'), lx: 0, ly: 0 }; this.mx = this.my = 0;
    if (this.set.scheme === 'mouse') { o.thr = ax(h('KeyS'), h('KeyW')); o.roll = ax(h('KeyA'), h('KeyD')); o.hg = h('ShiftLeft', 'ShiftRight'); o.gun = this.b.has(0) || h('KeyJ'); o.fire = this.b.has(2) || h('Space', 'KeyK'); }
    else { const inv = this.set.invert ? -1 : 1; o.pitch = ax(h('KeyW', 'ArrowUp'), h('KeyS', 'ArrowDown')) * inv; o.roll = ax(h('KeyA', 'ArrowLeft'), h('KeyD', 'ArrowRight')); const a = h('ShiftLeft', 'ShiftRight'), b = h('Space'); o.thr = ax(b, a); o.hg = (a && b) || h('KeyH'); if (a && b) o.thr = -.4; o.gun = h('KeyJ') || this.b.has(0); o.fire = h('KeyK') || this.b.has(2); }
    // 手柄：左杆俯仰滚转，RT/LT 油门减速，RB/LB 方向舵，A 航炮，B 导弹，Y 目标，X 干扰弹，右杆观察
    const P = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.connected && p.mapping === 'standard') : null; if (P) { const dz = (v) => (Math.abs(v) < .14 ? 0 : (v - Math.sign(v) * .14) / .86), B = (i) => P.buttons[i]?.pressed, V = (i) => P.buttons[i]?.value || 0; if (P.axes.some((v) => Math.abs(v) > .35) || P.buttons.some((b) => b.pressed)) this.usePad = true; const pr = P.buttons.map((b) => b.pressed), dn = (i) => pr[i] && !this.pb[i];
      if (this.usePad && this.active) { const cu = (v) => Math.sign(v) * Math.abs(v) ** 1.5; o.aim = false; o.pitch = cu(dz(P.axes[1])) * (this.set.invert ? -1 : 1); o.roll = cu(dz(P.axes[0])); o.yaw = ax(B(4), B(5)); const a = V(7), b = V(6); o.hg = a > .5 && b > .5; o.thr = o.hg ? -.4 : a > .1 ? a : -b; o.gun = B(0); o.fire = B(1); o.lx = dz(P.axes[2]); o.ly = dz(P.axes[3]); if (dn(1)) this.emit('fire'); if (dn(3)) this.tY = performance.now(); o.look = B(3) && performance.now() - (this.tY || 0) > 260; if (!pr[3] && this.pb[3] && performance.now() - this.tY < 260) this.emit('target'); if (dn(2)) this.emit('flare'); if (dn(15) || dn(14)) this.emit('switch'); if (dn(12)) this.emit('view'); if (dn(8)) this.emit('map'); if (dn(9)) this.emit('menu'); if (dn(11)) this.emit('view'); } this.pb = pr; }
    return o;
  }
  rumble(a, b, ms) { if (!this.usePad) return; for (const p of navigator.getGamepads()) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: a, weakMagnitude: b }).catch(() => {}); }
}
