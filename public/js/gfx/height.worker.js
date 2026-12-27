// 在 Worker 里分块计算高度图
import { terrain } from '../shared/terrain.js'; import { WORLD } from '../shared/defs.js';
onmessage = ({ data: { map, n, a, b } }) => { const T = terrain(map), c = WORLD / n, H = new Float32Array((b - a) * n), A = new Uint8Array((b - a) * n * 2); let k = 0; for (let j = a; j < b; j++) { const z = (j + .5 - n / 2) * c; for (let i = 0; i < n; i++, k++) { const x = (i + .5 - n / 2) * c, h = H[k] = T.height(x, z), v = T.cover(x, z, h); A[k * 2] = v[0] * 255; A[k * 2 + 1] = v[1] * 255; } } postMessage({ a, H, A }, [H.buffer, A.buffer]); };
