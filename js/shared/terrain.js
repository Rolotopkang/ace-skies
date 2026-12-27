// 地形高度函数：同一份代码给服务器（AI、导弹触地）与浏览器（生成高度图）使用
import { MAPS, WORLD } from './defs.js';
import { smooth, clamp, lerp, rng } from './math.js';

function noiseFor(seed) {
  const R = rng(seed), p = new Uint8Array(512), g = new Float64Array(512); for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = R() * (i + 1) | 0, t = p[i]; p[i] = p[j]; p[j] = t; } for (let i = 0; i < 256; i++) { p[i + 256] = p[i]; const a = R() * 6.283185; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
  const n = (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, a = X & 255, b = Y & 255, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const h0 = p[p[a] + b] * 2, h1 = p[p[a + 1 & 255] + b] * 2, h2 = p[p[a] + (b + 1 & 255)] * 2, h3 = p[p[a + 1 & 255] + (b + 1 & 255)] * 2;
    const k0 = g[h0] * fx + g[h0 + 1] * fy, k1 = g[h1] * (fx - 1) + g[h1 + 1] * fy, k2 = g[h2] * fx + g[h2 + 1] * (fy - 1), k3 = g[h3] * (fx - 1) + g[h3 + 1] * (fy - 1);
    return (k0 + (k1 - k0) * u + (k2 - k0 + (k0 - k1 - k2 + k3) * u) * v) * 1.5;
  };
  return {
    n, fbm(x, y, o, gain = .5) { let s = 0, a = 1, m = 0; for (let i = 0; i < o; i++) { s += n(x, y) * a; m += a; a *= gain; const t = x * 1.62 - y * 1.17 + 13.7; y = x * 1.17 + y * 1.62 + 7.3; x = t; } return s / m; },
    ridge(x, y, o) { let s = 0, a = 1, m = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x, y)) * 1.35; v = Math.max(0, v) ** 2 * w; w = clamp(v * 1.8, 0, 1); s += v * a; m += a; a *= .5; const t = x * 1.62 - y * 1.17 + 3.1; y = x * 1.17 + y * 1.62 + 9.2; x = t; } return s / m; },
  };
}
const mask = (B, x, z) => { let s = 0; for (const [bx, bz, r] of B) { const dx = x - bx, dz = z - bz, k = (dx * dx + dz * dz) / (r * r); if (k < 9) s += Math.exp(-k); } return Math.min(s, 1.3); };

// 陡崖：把某一高度带压成崖壁，k 控制在哪里出现
const cliff = (h, c, W, k) => { const x = (h - c + W) / (2 * W); if (x <= 0 || x >= 1 || k <= 0) return h; return c - W + 2 * W * lerp(x, smooth(.36, .64, x), k); };
const cliffs = (N, x, z, h, B) => { if (h < 5) return h; const n = N.n(x / 1700 + 4, z / 1700), q = N.n(x / 420, z / 420 + 9); for (const [c, W, a] of B) { const t = c * (1 + .22 * N.n(x / 2600 + c, z / 2600)); h = cliff(h, t, W, clamp(a + n * 1.3 + q * .3, 0, 1)); } return h; };
// 每个战区返回 { h: 高度, moist: 植被 0..1 }
const GEN = {
  bay(N) {
    const B = [[1500, -15500, 8000], [9500, -13500, 8200], [17500, -12000, 8500], [2500, -8200, 5600], [1900, -3300, 4200], [1500, 200, 2300], [13500, -7600, 5200], [-9000, -10500, 4800], [-7800, -5600, 3000], [-16500, -13500, 6500], [-9800, 9600, 3700], [-13200, 6200, 3000], [-6200, 8000, 1900], [-14500, 13500, 3600], [7000, 9200, 1050], [10800, 3800, 1300], [15800, 11500, 2600], [4300, 14800, 1200]];
    return (x, z) => {
      const wx = x + N.fbm(x / 3800, z / 3800, 3) * 1500, wz = z + N.fbm(x / 3800 + 40, z / 3800, 3) * 1500, m = mask(B, wx, wz) - .5 + N.fbm(x / 1500, z / 1500, 4) * .16; if (m < 0) return Math.max(-120, m * 420);
      const mt = smooth(-6800, -14500, z) * smooth(.05, .6, m), hill = N.fbm(x / 2400 + 9, z / 2400, 5) * .5 + .5, pk = Math.exp(-((x - 6500) ** 2 + (z + 15800) ** 2) / 1.5e7), sw = smooth(4000, 7500, z) * smooth(0, .4, m);
      return cliffs(N, x, z, m * 170 * smooth(-.02, .2, m) + m * 24 + hill * hill * 210 * smooth(.05, .5, m) + mt * N.ridge(x / 5200, z / 5200, 6) * 1900 + pk * smooth(0, .4, m) * 1500 + sw * N.ridge(x / 2600, z / 2600, 5) * 420, [[55, 48, .35], [190, 80, .5], [430, 130, .55], [840, 190, .5]]);
    };
  },
  isles(N) {
    const R = rng(77), B = [[-5200, 7600, 2600], [300, -600, 3300], [5400, -8200, 2700], [-11200, -5200, 2500], [11200, 5200, 2500], [-900, -2600, 2300]]; for (let i = 0; i < 34; i++) B.push([(R() - .5) * 36000, (R() - .5) * 36000, 700 + R() * R() * 2300]);
    return (x, z) => {
      const wx = x + N.fbm(x / 1900, z / 1900, 3) * 800, wz = z + N.fbm(x / 1900 + 31, z / 1900, 3) * 800, m = mask(B, wx, wz) - .5 + N.fbm(x / 900, z / 900, 4) * .2; if (m < 0) return Math.max(-120, m * 260);
      return cliffs(N, x, z, m * 60 + smooth(.02, .45, m) * (60 + N.ridge(x / 2600, z / 2600, 7) * 980) * (.62 + .45 * N.n(x / 5000, z / 5000 + 5)), [[38, 34, .55], [150, 70, .55], [360, 120, .6], [700, 150, .5]]);
    };
  },
  ridge(N) {
    return (x, z) => {
      const wx = x + N.fbm(x / 5000, z / 5000, 2) * 1800, wz = z + N.fbm(x / 5000 + 17, z / 5000, 2) * 1800, base = 190 + N.fbm(x / 7000, z / 7000, 3) * 260;
      const r = N.ridge(wx / 6200, wz / 6200, 7), v = Math.abs(wz * .82 + wx * .22 + Math.sin(wx / 3300) * 1700), v2 = Math.abs(wx * .9 - wz * .3 + 2500 + Math.sin(wz / 2700) * 1300), can = Math.min(smooth(380, 2600, v), smooth(300, 2100, v2)), lake = Math.exp(-(x * x + z * z) / 5.2e6);
      return lerp(base * .25 + 30 + N.fbm(x / 900, z / 900, 3) * 40, base + r * 2350, can) * (1 - lake * .96) - lake * 120;
    };
  },
  dune(N) {
    return (x, z) => {
      const wx = x + N.fbm(x / 3000, z / 3000, 3) * 1100, wz = z + N.fbm(x / 3000 + 8, z / 3000, 3) * 1100, m = N.fbm(wx / 6500, wz / 6500, 4) * .5 + .5, d = N.fbm(x / 1400, z / 1400, 4), dune = (1 - Math.abs(N.n(x / 900 + d, z / 2300))) ** 2 * 46;
      let mesa = 0; for (const [a, h] of [[.5, 150], [.565, 210], [.64, 260], [.71, 210]]) mesa += smooth(a, a + .034, m + d * .03) * h; const riv = Math.abs(wz + Math.sin(wx / 4200) * 3300 + 900), wadi = 1 - smooth(160, 950, riv);
      const h = 70 + d * 55 + dune * (1 - smooth(.45, .55, m)) + mesa; return h * (1 - wadi * .96) - wadi * 14;
    };
  },
};
const SEED = { bay: 1907, isles: 4242, ridge: 611, dune: 2024 }, cache = {};
// 需要平整的场地：城市、指挥所、A/B/C 阵地
export function terrain(id) {
  if (cache[id]) return cache[id]; const M = MAPS[id], N = noiseFor(SEED[id]), raw = GEN[id](N), [cx, cz, cr] = M.city, sites = [...M.hq, ...M.zones.map((z) => [...z, 1])].map(([x, z, small]) => ({ x, z, r: small ? 520 : 900 }));
  for (const s of sites) { let a = 0, n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { a += Math.max(3, raw(s.x + i * 220, s.z + j * 220)); n++; } s.wet = raw(s.x, s.z) < 0; s.y = Math.min(a / n, 900); }
  const cy = Math.max(6, Math.min(140, raw(cx, cz) * .5)), flatCity = (h) => (h > 1.5 ? cy * smooth(1.5, 9, h) + h * .035 : h);
  const height = (x, z) => {
    let h = raw(x, z); const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz, R = cr * 1.5; if (d2 < R * R) h = lerp(flatCity(h), h, smooth(cr * .85, R, Math.sqrt(d2)));
    for (const s of sites) { if (s.wet) continue; const ex = x - s.x, ez = z - s.z, e2 = ex * ex + ez * ez, q = s.r * 1.9; if (e2 < q * q) h = lerp(s.y, h, smooth(s.r * .8, q, Math.sqrt(e2))); }
    return h;
  };
  // 城市与绿地分布：[城区 0..1, 植被 0..1]
  const cover = (x, z, h) => { const d = Math.hypot(x - cx, z - cz) / cr; return [h > 1 ? smooth(1.12, .82, d + N.fbm(x / 700, z / 700, 2) * .16) : 0, clamp(N.fbm(x / 1700 + 70, z / 1700, 4) * .9 + .5, 0, 1)]; };
  return cache[id] = { id, height, cover, ground: (x, z) => Math.max(0, height(x, z)), sites, N, size: WORLD };
}
// 从高度图取样（浏览器端碰撞与画面一致）
export function sampler(data, n) {
  const c = WORLD / n; return (x, z) => { const u = x / c + n / 2 - .5, v = z / c + n / 2 - .5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = (k) => { k = ((k % (2 * n)) + 2 * n) % (2 * n); return k < n ? k : 2 * n - 1 - k; }, i0 = w(i), i1 = w(i + 1), j0 = w(j) * n, j1 = w(j + 1) * n; return (data[j0 + i0] * (1 - a) + data[j0 + i1] * a) * (1 - b) + (data[j1 + i0] * (1 - a) + data[j1 + i1] * a) * b; };
}
