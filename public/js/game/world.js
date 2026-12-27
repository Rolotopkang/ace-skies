// 战区：地形 + 城市 + 场景物件，菜单与对局共用一份
import { Ground, buildHeights } from '../gfx/ground.js'; import { City } from '../gfx/city.js'; import { Props } from '../gfx/props.js'; import { MAPS } from '../shared/defs.js';
const nap = () => new Promise((r) => setTimeout(r, 16));
export class World {
  constructor(E) { this.E = E; this.ground = new Ground(E); this.city = new City(E); this.props = new Props(E); E.scene.add(this.ground.group, this.city.group, this.props.group); this.map = this.tod = null; this.cache = new Map(); this.q = Promise.resolve(); }
  load(map, tod, prog = () => {}) { return (this.q = this.q.catch(() => {}).then(() => this.build(map, tod, prog))); }
  async build(map, tod, prog) {
    if (this.map === map && this.tod === tod) { prog(1); return; } prog(.05); let H = this.cache.get(map); if (!H) { H = await buildHeights(map, (v) => prog(.05 + v * .6)); if (this.cache.size > 1) this.cache.delete(this.cache.keys().next().value); this.cache.set(map, H); } prog(.7); await nap(); this.E.time(tod, map); if (this.map !== map) this.ground.set(map, H); else this.ground.bakeSun(); prog(.8); await nap(); if (this.map !== map) { this.city.set(map, this.ground); prog(.9); await nap(); this.props.scenery(map, this.ground.at); } else this.city.bake(this.ground); this.map = map; this.tod = tod; this.E.cold = 2; prog(1);
  }
  view(c, q) { this.ground.update(c); this.city.view(c, q); }
  // 地表高度（海面为 0）
  floor = (x, z) => Math.max(0, this.ground.at(x, z));
  wet(x, z) { return this.ground.at(x, z) < .5; }
  hit(x, y, z, r) { return this.city.hit(x, y, z, r); }
  get cityAt() { return MAPS[this.map].city; }
}
