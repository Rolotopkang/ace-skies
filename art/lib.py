# Blender 建模与烘焙公用库。坐标直接沿用游戏里的约定：x 右、y 上、z 后，单位米
import bpy, bmesh, numpy as np, math, json, os, sys, struct, time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'public', 'assets'); TMP = os.path.join(ROOT, '.tmp', 'art')
os.makedirs(TMP, exist_ok=True); T0 = time.time()
KINDS = ['skin', 'dark', 'hot', 'store', 'pit', 'helmet', 'lamp', 'metal', 'glass', 'strip', 'plain']; K = {k: i for i, k in enumerate(KINDS)}; D = math.pi / 180  # 材质类别，与 planes.js 里的 vK 一致
def log(*a): print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)
def args(): return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try: p.compute_device_type = t; p.get_devices()
        except Exception: continue
        if any(d.type == t for d in p.devices):
            for d in p.devices: d.use = d.type == t
            s.cycles.device = 'GPU'; break
    s.world = bpy.data.worlds.new('w'); s.view_settings.view_transform = 'Standard'; return s
def mats():
    for k in KINDS:
        if k not in bpy.data.materials: bpy.data.materials.new(k)
    return [bpy.data.materials[k] for k in KINDS]
def obj(V, F, kind=0, name='o', smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F])
    for x in mats(): m.materials.append(x)
    m.polygons.foreach_set('material_index', np.full(len(m.polygons), kind, np.int32) if np.isscalar(kind) else np.asarray(kind, np.int32)); m.polygons.foreach_set('use_smooth', np.full(len(m.polygons), smooth)); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def fix(o):  # 法线统一朝外
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def apply(o):
    d = bpy.context.evaluated_depsgraph_get(); d.update(); m = bpy.data.meshes.new_from_object(o.evaluated_get(d), preserve_all_data_layers=True, depsgraph=d); old = o.data; o.modifiers.clear(); o.data = m; bpy.data.meshes.remove(old); return o
def mod(o, t, **k):
    m = o.modifiers.new('m', t)
    for a, b in k.items(): setattr(m, a, b)
    return apply(o)
def kill(o): m = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
def join(L, name=None):
    L = [o for o in L if o]; bpy.ops.object.select_all(action='DESELECT')
    for o in L: o.select_set(True)
    bpy.context.view_layer.objects.active = L[0]
    if len(L) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    if name: o.name = name
    return o
def copy(o): n = o.copy(); n.data = o.data.copy(); bpy.context.scene.collection.objects.link(n); return n
def cut(a, b, op='DIFFERENCE', keep=False):
    r = mod(a, 'BOOLEAN', object=b, operation=op, solver='EXACT', use_self=False)
    if not keep: kill(b)
    return r
def xform(o, f): V = verts(o); setv(o, f(V)); return o
def move(o, x=0, y=0, z=0): return xform(o, lambda V: V + np.array([x, y, z]))
def mirror(o):  # 复制并沿 x 镜像
    n = copy(o); V = verts(n); V[:, 0] *= -1; setv(n, V); n.data.flip_normals(); return n
def verts(o): a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def setv(o, V): o.data.vertices.foreach_set('co', np.asarray(V, np.float32).ravel()); o.data.update()
def half(o, eps=1e-4):  # 只留 x >= 0 的一半
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=eps, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True); b.to_mesh(o.data); b.free(); return o
def tri(o): return mod(o, 'TRIANGULATE')
def ntri(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def decimate(o, n):
    k = n / max(1, ntri(o)); return mod(o, 'DECIMATE', ratio=k, use_collapse_triangulate=True) if k < 1 else tri(o)
def bevel(o, w=.02, seg=2, ang=35): return mod(o, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=math.radians(ang))
def bvh(o): return BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
# ---------- 基本形体 ----------
def pchip(x, Y, q):  # 单调三次插值，剖面平顺且不过冲
    x = np.asarray(x, float); Y = np.asarray(Y, float); h = np.diff(x)[:, None]; d = np.diff(Y, axis=0) / h; m = np.zeros_like(Y); m[0] = d[0]; m[-1] = d[-1]
    if len(x) > 2:
        a, b, h0, h1 = d[:-1], d[1:], h[:-1], h[1:]; w1, w2 = 2 * h1 + h0, h1 + 2 * h0; s = a * b > 0; m[1:-1] = np.where(s, (w1 + w2) / (w1 / np.where(s, a, 1) + w2 / np.where(s, b, 1)), 0)
    i = np.clip(np.searchsorted(x, q, 'right') - 1, 0, len(x) - 2); t = ((q - x[i]) / h[i, 0])[:, None]; H = h[i]; return (1 + 2 * t) * (1 - t) ** 2 * Y[i] + t * (1 - t) ** 2 * H * m[i] + t * t * (3 - 2 * t) * Y[i + 1] + t * t * (t - 1) * H * m[i + 1]
def sring(z, x, y, w, t, b, nt, nb, seg=64, fz=None):  # 超椭圆剖面，按弧长均匀布点
    a = np.linspace(0, 2 * np.pi, seg * 8 + 1); c, s = np.cos(a), np.sin(a); e = np.where(s >= 0, nt, nb); px = w * np.sign(c) * np.abs(c) ** (2 / e); py = np.where(s >= 0, t, b) * np.sign(s) * np.abs(s) ** (2 / e); L = np.r_[0, np.cumsum(np.hypot(np.diff(px), np.diff(py)))]; q = np.linspace(0, L[-1], seg, endpoint=False); px, py = np.interp(q, L, px), np.interp(q, L, py)
    return np.c_[x + px, y + py, z + (fz(px, py) if fz else 0 * px)]
def loft(R, kind=0, cap=(True, True), name='loft', closed=True):
    n = len(R[0]); V = np.concatenate(R); F = []; m = n if closed else n - 1
    for i in range(len(R) - 1):
        for j in range(m): k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    if cap[0]: F.append(tuple(range(n))[::-1])
    if cap[1]: F.append(tuple((len(R) - 1) * n + j for j in range(n)))
    return fix(obj(V, F, kind, name)) if closed else obj(V, F, kind, name)
def body(S, seg=72, step=.12, name='body', x=0, rk=None, kind=0):  # S: [z, y, w, t, b, nt, nb]
    S = np.asarray(S, float); z = np.unique(np.r_[np.arange(S[0, 0], S[-1, 0], step), S[:, 0], S[0, 0] + np.array([.03, .08, .16])]); Q = pchip(S[:, 0], S[:, 1:], z); return loft([sring(a, x, q[0], *np.maximum(q[1:4], .008), q[4], q[5], seg, rk and rk(a)) for a, q in zip(z, Q)], kind, name=name)
def tube(P, r, seg=10, kind=7, cap=(True, True)):  # 沿折线的圆管
    P = np.asarray(P, float); r = np.broadcast_to(np.asarray(r, float), len(P)); R = []
    for i, p in enumerate(P):
        d = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; d /= np.linalg.norm(d); u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); a = np.linspace(0, 2 * np.pi, seg, endpoint=False)[:, None]; R.append(p + (u * np.cos(a) + v * np.sin(a)) * r[i])
    return loft(R, kind, cap)
def box(w, h, d, x=0, y=0, z=0, kind=0, bev=0, ry=0, rx=0, rz=0, taper=(1, 1)):  # y 为底面高度；taper 顶面缩放
    V = np.array([[sx * w / 2 * (taper[0] if sy else 1), sy * h, sz * d / 2 * (taper[1] if sy else 1)] for sx in (-1, 1) for sy in (0, 1) for sz in (-1, 1)], float); F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    if rx or ry or rz: V = V @ rot(rx, ry, rz).T
    o = fix(obj(V + np.array([x, y, z]), F, kind, 'box', False)); return bevel(o, bev, 1) if bev else o
def cyl(r0, r1, h, x=0, y=0, z=0, kind=0, seg=20, axis='y', bev=0):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False); R = [np.c_[np.cos(a) * r, a * 0 + t, np.sin(a) * r] for r, t in ((r0, 0), (r1, h))]; o = loft(R, kind); V = verts(o)
    if axis == 'z': V = np.c_[V[:, 0], V[:, 2], V[:, 1]]
    if axis == 'x': V = np.c_[V[:, 1], V[:, 0], V[:, 2]]
    setv(o, V + np.array([x, y, z])); fix(o); return bevel(o, bev, 1) if bev else o
def ball(r, x, y, z, kind=0, seg=20, sy=1, half_=False): P = [(math.sin(t) * r, -math.cos(t) * r * sy) for t in np.linspace(.02, math.pi - .02, max(6, seg // 2))]; a = np.linspace(0, 2 * np.pi, seg, endpoint=False); return loft([np.c_[x + np.cos(a) * q, y + a * 0 + h, z + np.sin(a) * q] for q, h in P], kind)
def rot(rx=0, ry=0, rz=0): c, s = np.cos, np.sin; X = np.array([[1, 0, 0], [0, c(rx), -s(rx)], [0, s(rx), c(rx)]]); Y = np.array([[c(ry), 0, s(ry)], [0, 1, 0], [-s(ry), 0, c(ry)]]); Z = np.array([[c(rz), -s(rz), 0], [s(rz), c(rz), 0], [0, 0, 1]]); return Y @ X @ Z
# 翼面：s = [[展向, 前缘 z, 后缘 z, 相对厚度]]，a 上反角；翼尖收圆
def foil(n=22): t = .5 - .5 * np.cos(np.linspace(0, np.pi, n)); h = 5 * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1015 * t ** 4); return t, h / h.max() * .5
def wing(w, kind=0, n=22, sub=5, tip=.035, name='wing'):
    a = math.radians(w['a']); ca, sa = math.cos(a), math.sin(a); S = [list(map(float, s)) for s in w['s']]; Q = []
    for i in range(len(S) - 1):
        for j in range(sub): t = j / sub; Q.append([S[i][k] * (1 - t) + S[i + 1][k] * t for k in range(4)] + [1])
    e = S[-1]; Q.append(e + [1])
    for u in (.35, .7, .92, 1): Q.append([e[0] + tip * u, e[1] + tip * u * .6, e[2] - tip * u * .2, e[3], max(.06, math.sqrt(1 - u * u))])
    t, h = foil(n); R = []
    for d, le, te, th, k in Q:
        c = te - le; y = (h * th * c + .004) * k; z = le + t * c; up = np.c_[w['x'] + d * ca - y * sa, w['y'] + d * sa + y * ca, z]; lo = np.c_[w['x'] + d * ca + y * sa, w['y'] + d * sa - y * ca, z]; R.append(np.r_[up, lo[::-1][:-1]])
    return loft(R, kind, name=name)
# ---------- 导弹 ----------
def fins(L, x, y, z0, r, sp, ch, sw, a0=45, k=K['store']): 
    for i in range(4): L.append(wing({'x': x + math.cos((a0 + i * 90) * D) * r * .9, 'y': y + math.sin((a0 + i * 90) * D) * r * .9, 'a': a0 + i * 90, 's': [[0, z0, z0 + ch, .05], [sp, z0 + sw, z0 + ch, .06]]}, k, 7, 1, .004))
def missile(x, y, z, t='amraam'):
    st, dk, mt = K['store'], K['dark'], K['metal']; L = []; rg = lambda P, k: loft([sring(z + q, x, y, r, r, r, 2, 2, 20) for q, r in P], k)
    if t == 'aim9': r = .07; L += [rg([(-1.5, .004), (-1.48, .03), (-1.44, .05), (-1.38, .06)], dk), rg([(-1.38, .062), (-1.3, r), (1.42, r), (1.45, .05)], st), rg([(-.72, r + .003), (-.66, r + .003)], mt), rg([(.35, r + .003), (.4, r + .003)], mt)]; fins(L, x, y, z - 1.16, r, .15, .2, .15); fins(L, x, y, z + 1.02, r, .24, .4, .2)
    elif t == 'tank': L += [rg([(-2.5, .01), (-2.3, .12), (-1.8, .25), (-1.1, .325), (0, .34), (1.1, .32), (1.8, .22), (2.4, .05)], 0), rg([(-.4, .345), (-.37, .345)], mt), rg([(.6, .343), (.63, .343)], mt)]; fins(L, x, y, z + 1.75, .2, .28, .5, .22, 0, 0)
    elif t == 'bomb': L += [rg([(-1.3, .01), (-1.2, .06), (-.8, .16), (-.3, .2), (.4, .2), (.9, .13), (1.1, .1)], st), rg([(-1.02, .13), (-.96, .141)], mt)]; fins(L, x, y, z + .75, .11, .2, .5, .16)
    elif t == 'agm': r = .15; L += [rg([(-1.3, .01), (-1.27, .07), (-1.18, .12), (-1.08, r)], dk), rg([(-1.08, r), (1.2, r), (1.25, .1)], st), rg([(-.3, r + .003), (-.24, r + .003)], mt), rg([(.5, r + .003), (.56, r + .003)], mt)]; fins(L, x, y, z - .35, r, .22, 1.35, 1.0); fins(L, x, y, z + 1.02, r, .2, .2, .06)
    elif t == 'sam': r = .13; L += [rg([(-2.3, .004), (-2.2, .04), (-1.9, .09), (-1.6, r)], st), rg([(-1.6, r), (2.2, r), (2.25, .09)], st), rg([(-1.5, r + .003), (-1.42, r + .003)], mt)]; fins(L, x, y, z - .1, r, .16, 1.7, .5); fins(L, x, y, z + 1.85, r, .28, .34, .16)
    else: r = .09; L += [rg([(-1.8, .004), (-1.74, .03), (-1.55, .062), (-1.35, .08), (-1.2, .089)], st), rg([(-1.2, r), (1.72, r), (1.76, .06)], st), rg([(-1.2, r + .003), (-1.15, r + .003)], mt), rg([(-.45, r + .003), (-.4, r + .003)], mt)]; fins(L, x, y, z - .12, r, .2, .32, .28); fins(L, x, y, z + 1.36, r, .22, .3, .18)
    return join(L)
# ---------- 法线、导出 ----------
def corner_normals(o, ang=40):  # 按折角分组的平滑法线（逐角）
    m = o.data; m.calc_loop_triangles(); n = len(m.loop_triangles); T = np.empty(n * 3, np.int32); m.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3); V = verts(o).astype(np.float64); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); L = np.linalg.norm(fn, axis=1, keepdims=True); u = fn / np.maximum(L, 1e-12)
    key = np.unique(np.round(V * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); C = key[T].ravel(); f = np.repeat(np.arange(n), 3); od = np.argsort(C, kind='stable'); C, f = C[od], f[od]; st = np.r_[0, np.flatnonzero(np.diff(C)) + 1, len(C)]; N = np.zeros((n * 3, 3)); cs = math.cos(math.radians(ang))
    for a, b in zip(st[:-1], st[1:]):
        g = f[a:b]
        if b - a > 200: N[od[a:b]] = u[g]; continue
        N[od[a:b]] = ((u[g] @ u[g].T) >= cs) @ fn[g]
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); mi = np.empty(n, np.int32); m.loop_triangles.foreach_get('material_index', mi); lo = np.empty(n * 3, np.int32); m.loop_triangles.foreach_get('loops', lo); return T, N.reshape(-1, 3, 3), mi, lo.reshape(-1, 3), V
def hi_normals(low, highs, ang=40, reach=.12):  # 低模取高模的平滑法线
    T, N, mi, lo, V = corner_normals(low, ang); A, B, off = [], [], 0
    for h in highs: t, n, _, _, v = corner_normals(h, ang); A.append((v, t)); B.append(n)
    VV = np.concatenate([a[0] for a in A]); o = 0; TT = []
    for v, t in A: TT.append(t + o); o += len(v)
    TT = np.concatenate(TT); NN = np.concatenate(B); tree = BVHTree.FromPolygons(VV.tolist(), TT.tolist()); P = V[T]; c = P.mean(1, keepdims=True); Q = P + (c - P) * .04; out = N.copy(); u = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-12)
    for i in range(len(T)):
        if mi[i] not in (0, 7, 10): continue
        for j in range(3):
            p, _, f, _ = tree.find_nearest(Q[i, j].tolist(), reach)
            if p is None: continue
            a, b, d = VV[TT[f]]; e0, e1, e2 = b - a, d - a, np.array(p) - a; d00, d01, d11, d20, d21 = e0 @ e0, e0 @ e1, e1 @ e1, e2 @ e0, e2 @ e1; k = d00 * d11 - d01 * d01
            if k < 1e-14: continue
            v, w = (d11 * d20 - d01 * d21) / k, (d00 * d21 - d01 * d20) / k; q = NN[f][0] * (1 - v - w) + NN[f][1] * v + NN[f][2] * w; l = np.linalg.norm(q)
            if l > .1 and (q @ u[i]) / l > .6: out[i, j] = q / l
    return T, out, mi, lo, V
def pack(parts, path, meta=None):  # parts: {名称: dict(P,N,U,K,O)}，逐角数组；写成去重后的二进制
    blob, head = b'', {'meta': meta or {}, 'parts': {}}
    for name, d in parts.items():
        P = d['P'].reshape(-1, 3); lo = P.min(0); sz = np.maximum(P.max(0) - lo, 1e-6); p = np.round((P - lo) / sz * 65535).astype(np.uint16); n = np.round(d['N'].reshape(-1, 3) * 127).astype(np.int8); u = np.round(np.clip(d['U'].reshape(-1, 2), 0, 1) * 65535).astype(np.uint16); k = d['K'].reshape(-1).astype(np.uint8); o = np.round(np.clip(d['O'].reshape(-1), 0, 1) * 255).astype(np.uint8); c = np.round(np.clip(d['C'].reshape(-1, 3), 0, 1) * 255).astype(np.uint8) if 'C' in d else None
        rec = np.concatenate([p.view(np.uint8).reshape(-1, 6), n.view(np.uint8), u.view(np.uint8).reshape(-1, 4), k[:, None], o[:, None]] + ([c] if c is not None else []), 1); uq, ix, inv = np.unique(rec, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); first = np.full(len(uq), 1 << 30); np.minimum.at(first, inv, np.arange(len(inv))); od = np.argsort(first); rk = np.empty_like(od); rk[od] = np.arange(len(od)); I = rk[inv]; s = ix[od]; t = I.reshape(-1, 3); I = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])].ravel(); nv = len(s); arr = [('p', p[s]), ('n', n[s]), ('u', u[s]), ('k', k[s]), ('o', o[s])] + ([('c', c[s])] if c is not None else []) + [('i', I.astype(np.uint16 if nv < 65536 else np.uint32))]; h = {'nv': nv, 'ni': len(I), 'lo': [round(float(v), 5) for v in lo], 'sz': [round(float(v), 5) for v in sz]}
        for q, a in arr: h[q] = len(blob); b = a.tobytes(); blob += b + b'\0' * (-len(b) % 4)
        head['parts'][name] = h
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(os.path.dirname(path), exist_ok=True); import gzip; z = gzip.compress(struct.pack('<II', 0x31454341, len(j)) + j + blob, 9, mtime=0); open(path, 'wb').write(z); log('写出', os.path.relpath(path, ROOT), len(z) // 1024, 'KB', {k: v['ni'] // 3 for k, v in head['parts'].items()})
# ---------- 烘焙 ----------
def img(name, w, h, flt=True): i = bpy.data.images.new(name, w, h, alpha=False, float_buffer=flt, is_data=True); return i
def px(i): a = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)
def save(A, path, q=84):  # A: [h, w] 或 [h, w, 3]，0..1，首行在下
    h, w = A.shape[:2]; B = np.ones((h, w, 4), np.float32); B[..., :3] = A[..., None] if A.ndim == 2 else A; i = bpy.data.images.new('save', w, h, alpha=False, float_buffer=False, is_data=True); i.pixels.foreach_set(np.clip(B, 0, 1).ravel()); s = bpy.context.scene; f = s.render.image_settings; f.file_format = {'webp': 'WEBP', 'png': 'PNG', 'jpg': 'JPEG'}[path.rsplit('.', 1)[1]]; f.color_depth = '8'; f.color_mode = 'BW' if A.ndim == 2 and not path.endswith('webp') else 'RGB'; f.quality = q; s.view_settings.view_transform = 'Raw'; os.makedirs(os.path.dirname(path), exist_ok=True); i.save_render(path, scene=s); bpy.data.images.remove(i); log('写出', os.path.relpath(path, ROOT), os.path.getsize(path) // 1024, 'KB')
def bake(o, size, kind='EMIT', src=None, samples=1, margin=6, uv=None, dist=None):  # src: 'pos' / 'nor' / 属性名
    s = bpy.context.scene; s.cycles.samples = samples; s.cycles.use_denoising = False; s.render.bake.margin = margin; s.render.bake.margin_type = 'EXTEND'; s.render.bake.use_clear = True; im = img('bake', size, size); keep = [x for x in o.data.materials]; m = bpy.data.materials.new('bk'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t; out = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission' if kind == 'EMIT' else 'ShaderNodeBsdfDiffuse'); nt.links.new(e.outputs[0], out.inputs[0])
    if kind == 'EMIT':
        if src in ('pos', 'nor'): g = nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(g.outputs['Position' if src == 'pos' else 'Normal'], e.inputs[0])
        else: g = nt.nodes.new('ShaderNodeAttribute'); g.attribute_name = src; nt.links.new(g.outputs['Color'], e.inputs[0])
    if dist: s.world.light_settings.distance = dist
    for i in range(len(o.data.materials)): o.data.materials[i] = m
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type=kind); A = px(im).copy()
    for i, k in enumerate(keep): o.data.materials[i] = k
    bpy.data.images.remove(im); bpy.data.materials.remove(m); return A
def vertex_ao(o, samples=64, dist=2.5):  # 返回逐角环境光遮蔽
    s = bpy.context.scene; s.cycles.samples = samples; s.world.light_settings.distance = dist; m = o.data; c = m.color_attributes.get('ao') or m.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER'); m.color_attributes.active_color = c; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    for x in m.materials: x.use_nodes = True
    s.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='AO'); s.render.bake.target = 'IMAGE_TEXTURES'; a = np.empty(len(m.loops) * 4, np.float32); m.color_attributes['ao'].data.foreach_get('color', a); return a.reshape(-1, 4)[:, 0]
# ---------- 噪声与滤波 ----------
def vnoise(P, seed=0):  # 三维值噪声，P: [..., 3]
    R = np.random.default_rng(seed); L = R.random(65536).astype(np.float32); i = np.floor(P).astype(np.int64); f = (P - i).astype(np.float32); f = f * f * (3 - 2 * f); h = lambda a, b, c: L[(a * 73856093 ^ b * 19349663 ^ c * 83492791) & 65535]; x, y, z = i[..., 0], i[..., 1], i[..., 2]; u, v, w = f[..., 0], f[..., 1], f[..., 2]; m = lambda a, b, t: a + (b - a) * t
    return m(m(m(h(x, y, z), h(x + 1, y, z), u), m(h(x, y + 1, z), h(x + 1, y + 1, z), u), v), m(m(h(x, y, z + 1), h(x + 1, y, z + 1), u), m(h(x, y + 1, z + 1), h(x + 1, y + 1, z + 1), u), v), w)
def fbm(P, o=4, seed=0): s = 0; a = 1; m = 0; Q = np.asarray(P, np.float32); return sum((a_ * vnoise(Q * 2 ** k + 7.3 * k, seed + k) for k, a_ in ((k, .5 ** k) for k in range(o)))) / sum(.5 ** k for k in range(o))
def blur(A, r):  # 近似高斯
    def one(A, ax):
        n = max(1, int(round(r))); p = [(0, 0)] * A.ndim; p[ax] = (n + 1, n); c = np.cumsum(np.pad(A, p, 'edge'), axis=ax, dtype=np.float64); s0 = [slice(None)] * A.ndim; s1 = list(s0); s0[ax] = slice(2 * n + 1, None); s1[ax] = slice(None, -(2 * n + 1)); return ((c[tuple(s0)] - c[tuple(s1)]) / (2 * n + 1)).astype(np.float32)
    for _ in range(2): A = one(one(A, 0), 1)
    return A
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def sample(C, u, v):  # 双线性取样，u 列 v 行，单位像素
    h, w = C.shape[:2]; u = np.clip(u, 0, w - 1.001); v = np.clip(v, 0, h - 1.001); i = u.astype(np.int32); j = v.astype(np.int32); a = (u - i).astype(np.float32); b = (v - j).astype(np.float32); return (C[j, i] * (1 - a) + C[j, i + 1] * a) * (1 - b) + (C[j + 1, i] * (1 - a) + C[j + 1, i + 1] * a) * b
# ---------- 预览 ----------
def look(cam, p, t, fov=40, up=(0, 1, 0)):
    p, t, up = map(np.array, (p, t, up)); f = (t - p) / np.linalg.norm(t - p); r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f); from mathutils import Matrix; cam.matrix_world = Matrix([[r[0], u[0], -f[0], p[0]], [r[1], u[1], -f[1], p[1]], [r[2], u[2], -f[2], p[2]], [0, 0, 0, 1]]); cam.data.angle = math.radians(fov)
