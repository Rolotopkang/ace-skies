// 数值总表：机体 / 武器 / 战区 / 模式。服务器与浏览器共用
export const MAX_HUMANS = 16, TEAM_SIZE = 8, WORLD = 40960, BOUND = 15500, CEIL = 12000;
export const TEAM_NAMES = ['苍穹', '赤旌'], DIFFS = ['新兵', '老兵', '精英', '王牌'];

// dmg 对机体伤害；gnd 对地倍率；fov 锁定半角；turn 每秒转角；n 每次可同时锁定数；slots 挂架数
export const WEAPONS = {
  gun: { name: '航炮', dmg: 3.4, gnd: 1, range: 1700, rof: 20, speed: 1500 },
  msl: { name: '标准导弹', tag: 'MSL', dmg: 50, gnd: 1.1, range: 2900, fov: 20, speed: 820, turn: 52, life: 6.5, slots: 2, reload: 4.2, ammo: 90, n: 1, air: 1, sea: 1, lock: .45 },
  hvaa: { name: '高速空空弹', tag: 'HVAA', dmg: 56, gnd: 0, range: 5200, fov: 16, speed: 1250, turn: 40, life: 7, slots: 2, reload: 7, ammo: 22, n: 1, air: 1, lock: .7, desc: '弹速最快，适合中距离抢先手' },
  qaam: { name: '高机动空空弹', tag: 'QAAM', dmg: 56, gnd: 0, range: 1900, fov: 34, speed: 780, turn: 118, life: 6, slots: 2, reload: 9, ammo: 16, n: 1, air: 1, lock: .5, desc: '几乎无法甩脱的格斗弹' },
  aam4: { name: '四目标空空弹', tag: '4AAM', dmg: 46, gnd: 0, range: 4200, fov: 26, speed: 900, turn: 50, life: 7, slots: 4, reload: 9, ammo: 32, n: 4, air: 1, lock: .55, desc: '同时攻击 4 架敌机' },
  laam: { name: '远程空空弹', tag: 'LAAM', dmg: 72, gnd: 0, range: 9000, fov: 14, speed: 1150, turn: 36, life: 12, slots: 2, reload: 11, ammo: 14, n: 1, air: 1, lock: 1.1, desc: '超视距截击，威力大' },
  agm4: { name: '四目标对地弹', tag: '4AGM', dmg: 60, gnd: 2.4, range: 5200, fov: 26, speed: 640, turn: 48, life: 13, slots: 4, reload: 9, ammo: 32, n: 4, sea: 1, lock: .5, desc: '同时攻击 4 个地面或海上目标' },
  ugb: { name: '自由落体炸弹', tag: 'UGB', dmg: 100, gnd: 5, range: 0, fov: 0, speed: 0, turn: 0, life: 40, slots: 2, reload: 6, ammo: 26, n: 0, bomb: 1, blast: 130, lock: 0, desc: '大范围爆炸，按落点指示投弹' },
  eml: { name: '电磁炮', tag: 'EML', dmg: 90, gnd: 3, range: 7000, fov: 0, speed: 0, turn: 0, life: 0, slots: 1, reload: 5.5, ammo: 20, n: 0, rail: 1, lock: 0, desc: '瞬间命中，需要手动瞄准' },
  sam: { name: '防空导弹', tag: 'SAM', dmg: 34, gnd: 0, range: 5000, fov: 180, speed: 700, turn: 34, life: 9, slots: 1, reload: 11, n: 1, air: 1 },
};
export const SP_IDS = ['hvaa', 'qaam', 'aam4', 'laam', 'agm4', 'ugb', 'eml'];

// spd 最大速度 m/s；acc 加速；turn 俯仰角速度 °/s；roll 滚转 °/s；yaw 偏航 °/s；st 隐身（缩短被锁定距离）；vtol 能垂直起降；lv 解锁等级；cost 价格
const A = (id, name, cn, role, o) => ({ id, name, cn, role, hp: 100, st: 0, agm: 1, size: 9, ...o });
export const AIRCRAFT = [
  A('fa18f', 'F/A-18F', '超级大黄蜂', '多用途舰载', { spd: 520, acc: 46, turn: 41, roll: 175, yaw: 13, hp: 108, sp: ['aam4', 'agm4', 'ugb'], lv: 1, cost: 0, bars: [58, 66, 70, 64, 68, 62] }),
  A('rafale', 'Rafale', '阵风', '战术侦察', { spd: 535, acc: 48, turn: 44, roll: 200, yaw: 13, st: .08, sp: ['qaam', 'agm4', 'hvaa'], lv: 1, cost: 0, bars: [62, 74, 72, 68, 66, 56] }),
  A('typhoon', 'Typhoon', '台风', '制空格斗', { spd: 565, acc: 56, turn: 45, roll: 205, yaw: 12, st: .05, sp: ['hvaa', 'aam4', 'agm4'], lv: 3, cost: 12000, bars: [74, 77, 66, 72, 55, 54] }),
  A('a10c', 'A-10C', '雷电 II', '对地攻击', { spd: 330, acc: 34, turn: 37, roll: 140, yaw: 16, hp: 180, agm: 1.5, size: 11, sp: ['agm4', 'ugb', 'hvaa'], lv: 4, cost: 15000, bars: [22, 52, 84, 34, 98, 98] }),
  A('f15ex', 'F-15EX', '鹰 II', '重型截击', { spd: 610, acc: 60, turn: 40, roll: 165, yaw: 12, hp: 115, size: 10, sp: ['aam4', 'laam', 'ugb'], lv: 6, cost: 24000, bars: [84, 62, 64, 82, 62, 66] }),
  A('su35', 'Su-35S', '侧卫 E', '超机动格斗', { spd: 580, acc: 54, turn: 48, roll: 180, yaw: 17, hp: 110, size: 10.5, sp: ['qaam', 'aam4', 'agm4'], lv: 8, cost: 32000, bars: [76, 86, 58, 80, 56, 64] }),
  A('f35b', 'F-35B', '闪电 II', '支援打击', { vtol: 1, spd: 500, acc: 50, turn: 42, roll: 175, yaw: 14, hp: 112, st: .3, agm: 1.25, sp: ['agm4', 'ugb', 'hvaa'], lv: 10, cost: 42000, bars: [52, 70, 82, 70, 88, 64] }),
  A('j20', 'J-20', '威龙', '制空拦截', { spd: 620, acc: 60, turn: 45, roll: 175, yaw: 13, st: .32, size: 10, sp: ['laam', 'hvaa', 'aam4'], lv: 13, cost: 58000, bars: [88, 78, 74, 90, 50, 62] }),
  A('su57', 'Su-57', '重犯', '多用途战机', { spd: 610, acc: 60, turn: 49, roll: 185, yaw: 18, st: .26, size: 10, sp: ['qaam', 'laam', 'agm4'], lv: 16, cost: 72000, bars: [86, 91, 66, 88, 64, 62] }),
  A('f22a', 'F-22A', '猛禽', '隐身空优', { spd: 625, acc: 64, turn: 50, roll: 195, yaw: 16, st: .36, sp: ['aam4', 'qaam', 'eml'], lv: 20, cost: 95000, bars: [90, 94, 78, 96, 48, 60] }),
];
// 仅 AI 使用的大型机
export const HEAVIES = [
  A('bomber', 'B-9 夜枭', '战略轰炸机', '轰炸机', { spd: 230, acc: 8, turn: 7, roll: 24, yaw: 4, hp: 260, size: 24, heavy: 1 }),
  A('cargo', 'C-31 信天翁', '战术运输机', '运输机', { spd: 220, acc: 8, turn: 7, roll: 24, yaw: 4, hp: 420, size: 24, heavy: 1 }),
];
export const AC = Object.fromEntries([...AIRCRAFT, ...HEAVIES].map((a, i) => [a.id, Object.assign(a, { ix: i })])), AC_LIST = [...AIRCRAFT, ...HEAVIES];
export const BAR_NAMES = ['速度', '机动', '稳定', '对空', '对地', '防御'];

// c1/c2/c3 涂装三色；k 迷彩样式 0 纯色 1 分块 2 数码 3 条纹 4 机翼色带
export const PAINTS = [
  { id: 'std', name: '制式灰', c: ['#747c84', '#5f676f', '#8d959c'], k: 1, lv: 1 },
  { id: 'sea', name: '海盾蓝', c: ['#5d7f9c', '#2f4f6d', '#8fb0c4'], k: 1, lv: 1 },
  { id: 'sand', name: '赤砂', c: ['#b49468', '#7c5c3c', '#cfb68c'], k: 1, lv: 2 },
  { id: 'wood', name: '林莽', c: ['#5f6b48', '#38432f', '#8a8a66'], k: 1, lv: 3 },
  { id: 'snow', name: '霜岭', c: ['#d8dfe4', '#8fa0ad', '#f2f5f7'], k: 2, lv: 5 },
  { id: 'night', name: '夜航黑', c: ['#23272d', '#16191d', '#343a42'], k: 0, lv: 7 },
  { id: 'digi', name: '数码风暴', c: ['#6c7f92', '#33475c', '#a9bac8'], k: 2, lv: 9 },
  { id: 'crow', name: '灰鸦', c: ['#3a3f47', '#b3202c', '#23262b'], k: 4, lv: 12 },
  { id: 'azure', name: '苍穹特技', c: ['#1f63c8', '#f4f6f8', '#0d2f6e'], k: 4, lv: 14 },
  { id: 'tiger', name: '虎纹', c: ['#d98a24', '#191715', '#f0b04c'], k: 3, lv: 18 },
  { id: 'gold', name: '王牌金', c: ['#c89a3a', '#5b4217', '#f0d58a'], k: 4, lv: 25 },
];
export const TEAM_PAINT = [{ c: ['#7c8791', '#566470', '#9aa7b0'], k: 1 }, { c: ['#6a5550', '#3c2f2e', '#8d736a'], k: 1 }];

export const TODS = { dawn: '破晓', day: '白昼', dusk: '黄昏', storm: '风暴', night: '月夜' };
// base: 两队出生点 [x, z, 朝向]；zones: A/B/C 空域；hq: 战略目标；city: [x, z, 半径]
export const MAPS = {
  bay: { name: '海岬都市', sub: '城市 · 港口 · 雪峰', tod: ['day', 'dusk', 'dawn', 'night'], base: [[-13000, 11500], [13000, -11500]], zones: [[-9300, 9200], [-7600, -5200], [8800, 6600]], hq: [[-12300, 5800], [9800, -8600]], city: [1700, -2500, 3300], mid: [1300, 900] },
  isles: { name: '风暴群岛', sub: '岛链 · 舰队 · 钻井平台', tod: ['storm', 'day', 'dusk', 'dawn'], base: [[-13500, 2500], [13500, -2500]], zones: [[-5200, 7600], [300, -600], [5400, -8200]], hq: [[-11200, -5200], [11200, 5200]], city: [-900, -2600, 1300], mid: [300, -600] },
  ridge: { name: '霜岭峡谷', sub: '雪山 · 冰湖 · 雷达阵地', tod: ['dawn', 'day', 'storm', 'night'], base: [[-13500, 9000], [13500, -9000]], zones: [[-6800, -4600], [0, 0], [6900, 5200]], hq: [[-9800, 9400], [9800, -9400]], city: [600, 2600, 1100], mid: [0, 0] },
  dune: { name: '赤砂荒原', sub: '台地 · 绿洲 · 炼油城', tod: ['dusk', 'day', 'dawn', 'night'], base: [[-13500, -8500], [13500, 8500]], zones: [[-7200, 5200], [600, -400], [7400, -6000]], hq: [[-11000, -9400], [11000, 9400]], city: [900, 1900, 1900], mid: [600, -400] },
};
export const MODES = {
  zone: { name: '制空争夺', short: '争夺', desc: '占领 A / B / C 空域并摧毁敌方战略设施，先到 1000 分', limit: 1000, time: 600, team: 1 },
  tdm: { name: '团队歼灭', short: '歼灭', desc: '8v8 纯空战，先击落 50 架', limit: 50, time: 600, team: 1 },
  ffa: { name: '王牌乱斗', short: '乱斗', desc: '没有队友，先拿到 15 次击落', limit: 15, time: 480, team: 0 },
  mission: { name: '任务', short: '任务', desc: '剧情战役与单项任务，可 1–4 人合作', limit: 0, time: 0, team: 1 },
};
export const ZONE_R = 2300;

// 地面 / 海上目标：r 命中半径，h 高度，pts 得分
export const GROUND = {
  sam: { name: '防空导弹车', hp: 60, r: 14, h: 6, pts: 12, sam: 1 },
  aaa: { name: '高射炮', hp: 50, r: 12, h: 5, pts: 10, aaa: 1 },
  radar: { name: '雷达站', hp: 80, r: 18, h: 22, pts: 15 },
  fuel: { name: '储油罐', hp: 70, r: 26, h: 16, pts: 12 },
  hangar: { name: '机库', hp: 110, r: 30, h: 14, pts: 15 },
  hq: { name: '战略指挥所', hp: 420, r: 46, h: 40, pts: 100, big: 1 },
  ddg: { name: '驱逐舰', hp: 240, r: 60, h: 24, pts: 40, sam: 1, aaa: 1, sea: 1 },
  cv: { name: '航空母舰', hp: 620, r: 130, h: 40, pts: 120, aaa: 1, sea: 1, big: 1 },
  rig: { name: '钻井平台', hp: 260, r: 50, h: 60, pts: 40, sea: 1 },
};
export const RANKS = ['列兵', '青铜僚机', '白银飞手', '黄金战鹰', '铂金猎手', '钻石空骑', '星耀先锋', '王牌飞行员', '传奇王牌'];
export const rankOf = (rp) => Math.min(RANKS.length - 1, Math.floor(rp / 300));
export const levelOf = (xp) => { let l = 1, n = 800; while (xp >= n && l < 60) { xp -= n; l++; n = Math.round(800 + l * 260); } return { l, xp, n }; };
