# 可平铺的地面与海面材质：在 Blender 里搭出真实的树林、灌丛、岩壁和海浪，从正上方渲染颜色、法线、高度、遮蔽
# 用法 blender -b -P art/ground.py -- forest|scrub|rock|ocean|foam
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
S = 1024; W = args()[0] if args() else 'forest'; R = np.random.default_rng({'forest': 5, 'scrub': 11, 'rock': 23, 'ocean': 7, 'foam': 3}[W]); dst = lambda n: os.path.join(OUT, 'ground', n + '.webp')
# ---------- 可平铺噪声（u、v 以整块为 1） ----------
def pn(u, v, fx, fy=None, seed=0):
    fy = fy or fx; g = np.random.default_rng(seed); a = g.random((fy, fx)) * 2 * np.pi; gx, gy = np.cos(a), np.sin(a); x, y = u * fx, v * fy; i, j = np.floor(x).astype(int), np.floor(y).astype(int); fxx, fyy = x - i, y - j; q = lambda di, dj: gx[(j + dj) % fy, (i + di) % fx] * (fxx - di) + gy[(j + dj) % fy, (i + di) % fx] * (fyy - dj); s = lambda t: t * t * t * (t * (t * 6 - 15) + 10); U, V = s(fxx), s(fyy); a0, a1 = q(0, 0) * (1 - U) + q(1, 0) * U, q(0, 1) * (1 - U) + q(1, 1) * U; return (a0 * (1 - V) + a1 * V) * 1.5
def pf(u, v, fx, o=5, fy=None, seed=0, gain=.5): fy = fy or fx; return sum(gain ** k * pn(u, v, fx * 2 ** k, fy * 2 ** k, seed + k) for k in range(o)) / sum(gain ** k for k in range(o))
def rid(u, v, fx, o=5, fy=None, seed=0): fy = fy or fx; return sum(.5 ** k * (1 - np.abs(pn(u, v, fx * 2 ** k, fy * 2 ** k, seed + k)) * 1.6) for k in range(o)) / sum(.5 ** k for k in range(o))
def vor(u, v, fx, fy=None, seed=0):  # 返回 (最近, 次近, 单元随机数)
    fy = fy or fx; g = np.random.default_rng(seed); ox, oy, rn = g.random((fy, fx)), g.random((fy, fx)), g.random((fy, fx)); x, y = u * fx, v * fy; i, j = np.floor(x).astype(int), np.floor(y).astype(int); d1 = np.full(u.shape, 9.); d2 = d1.copy(); r = np.zeros(u.shape)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): I, J = i + a, j + b; m = (J % fy, I % fx); d = np.hypot(I + ox[m] - x, J + oy[m] - y); c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); r = np.where(c, rn[m], r); d1 = np.where(c, d, d1)
    return d1, d2, r
# ---------- 场景与多通道渲染 ----------
sc = reset(); M = bpy.data.materials.new('M'); M.use_nodes = True; nt = M.node_tree; nt.nodes.clear(); N = nt.nodes.new; out = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission'); nt.links.new(em.outputs[0], out.inputs[0]); geo = N('ShaderNodeNewGeometry'); at = N('ShaderNodeAttribute'); at.attribute_name = 'col'; ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 5; oi = N('ShaderNodeObjectInfo'); vm = N('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY'; nt.links.new(at.outputs['Color'], vm.inputs[0]); nt.links.new(oi.outputs['Color'], vm.inputs[1])
def grid(X, Y, Z, C):  # 规则网格
    h, w = X.shape; m = bpy.data.meshes.new('g'); P = np.stack([X, Y, Z], -1).reshape(-1, 3).astype(np.float32); a = (np.arange(h - 1)[:, None] * w + np.arange(w - 1)).ravel(); F = np.stack([a, a + w, a + w + 1, a + 1], 1).astype(np.int32); m.vertices.add(len(P)); m.vertices.foreach_set('co', P.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 4); m.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); m.update(calc_edges=True); return paint(m, C)
def paint(m, C): c = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[np.broadcast_to(C, (len(m.vertices), 3)), np.ones(len(m.vertices))].astype(np.float32).ravel()); m.materials.clear(); m.materials.append(M); return m
def put(m, x=0, y=0, z=0, s=1, ry=0, tint=(1, 1, 1), tilt=0): o = bpy.data.objects.new('i', m); o.location = (x, y, z); o.rotation_mode = 'YXZ'; o.rotation_euler = (tilt, ry, 0); o.scale = (s, s, s) if np.isscalar(s) else s; o.color = (*tint, 1); sc.collection.objects.link(o); return o
def shoot(T, src, samples=48, dist=6):  # 正上方正交渲染；返回数组首行为 z=0、首列为 x=0
    if 'cam' not in bpy.data.objects: sc.collection.objects.link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    c = bpy.data.objects['cam']; sc.camera = c; look(c, (T / 2, 400, T / 2), (T / 2, 0, T / 2), up=(0, 0, 1)); c.data.type = 'ORTHO'; c.data.ortho_scale = T; c.data.clip_end = 900; r = sc.render; r.resolution_x = r.resolution_y = S; r.resolution_percentage = 100; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False; sc.cycles.filter_width = 1.2; sc.view_settings.view_transform = 'Raw'; f = r.image_settings; f.file_format = 'OPEN_EXR'; f.color_depth = '32'; f.color_mode = 'RGB'; ao.inputs['Distance'].default_value = dist
    for l in list(em.inputs[0].links): nt.links.remove(l)
    nt.links.new({'col': vm.outputs[0], 'nor': geo.outputs['Normal'], 'pos': geo.outputs['Position'], 'ao': ao.outputs['AO']}[src], em.inputs[0]); p = os.path.join(TMP, f'g_{W}_{src}.exr'); r.filepath = p; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(p, check_existing=False); i.colorspace_settings.name = 'Non-Color'; A = px(i)[:, ::-1, :3].copy(); bpy.data.images.remove(i); log('渲染', src); return A
def out2(name, T, dist, hr, aok=.8, ns=1.0, q=86, post=None):
    C, Nn, P, A = shoot(T, 'col'), shoot(T, 'nor', 32), shoot(T, 'pos', 32), shoot(T, 'ao', 40, dist); a = A[..., 0]; h = np.clip((P[..., 1] - hr[0]) / (hr[1] - hr[0]), 0, 1); C = post(C, h, a) if post else C; C = C * (1 - aok + aok * a[..., None]); log('平均颜色', C.reshape(-1, 3).mean(0).round(3), '遮蔽', a.mean().round(2)); save(np.sqrt(np.clip(C, 0, 1)), dst(name + '_c'), q); n = Nn / np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-6); save(np.stack([n[..., 0] * .5 * ns + .5, n[..., 2] * .5 * ns + .5, h], -1), dst(name + '_n'), q)
def scatter(T, n, rmin, dens=None):  # 平铺边界内的泊松撒点
    P = []; G = {}; k = int(T // rmin)
    for _ in range(n * 12):
        if len(P) >= n: break
        x, z = R.random(2) * T
        if dens is not None and R.random() > dens(x / T, z / T): continue
        i, j = int(x / T * k), int(z / T * k); ok = True
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for px_, pz in G.get(((i + a) % k, (j + b) % k), ()): dx, dz = abs(x - px_), abs(z - pz); dx, dz = min(dx, T - dx), min(dz, T - dz); ok = ok and dx * dx + dz * dz > rmin * rmin
        if ok: P.append((x, z)); G.setdefault((i, j), []).append((x, z))
    return P
def wrap(T, x, z, m, f):  # 跨边界的物体在对侧补一份
    for a in (-T, 0, T):
        for b in (-T, 0, T):
            if -m < x + a < T + m and -m < z + b < T + m: f(x + a, z + b)
def crown(seed, conifer=False):  # 树冠：一团带噪声的小球
    g = np.random.default_rng(seed); V, C = [], []; F = []; off = 0; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); v0 = np.array([v.co for v in bm.verts]); f0 = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); n = 1 if conifer else 11
    for i in range(n):
        if conifer: c, r = np.array([0, .9, 0]), np.array([.62, 1.35, .62])
        else: a = i * 2.4 + g.random(); d = .72 * math.sqrt(i / n); c = np.array([math.cos(a) * d, .75 + (.4 - d * .42) + g.random() * .16, math.sin(a) * d]); r = np.full(3, .3 + .16 * g.random())
        d_ = fbm(v0 * (4.2 if conifer else 2.7) + i * 9.1 + seed, 4, seed); fine = vnoise(v0 * 11 + i * 3, seed + 3); p = v0 * (r * (.62 + .62 * d_ + .3 * (fine - .5))[:, None]) + c; 
        if conifer: p[:, [0, 2]] *= np.clip(1.5 - p[:, 1:2] * .62, .04, 1.2)
        V.append(p); F.append(f0 + off); off += len(v0); C.append(np.array([.066, .098, .026]) * (.45 + .62 * d_ + .75 * fine * ss(.2, 1.3, p[:, 1]))[:, None])
    m = bpy.data.meshes.new('c'); m.from_pydata(np.concatenate(V).tolist(), [], np.concatenate(F).tolist()); m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool)); return paint(m, np.concatenate(C))
def stone(seed):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); v = np.array([x.co for x in bm.verts]); f = [[x.index for x in q.verts] for q in bm.faces]; bm.free(); d = 1.
    for k in range(9): n = np.random.default_rng(seed * 31 + k).normal(size=3); n /= np.linalg.norm(n); t = .62 + .25 * np.random.default_rng(seed * 7 + k).random(); q = v @ n; v = v - np.maximum(q - t, 0)[:, None] * n * .92
    v = v * (.9 + .25 * fbm(v * 2.4 + seed, 4, seed))[:, None] * [1, .7, 1]; m = bpy.data.meshes.new('s'); m.from_pydata(v.tolist(), [], f); m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool)); return paint(m, np.array([.36, .335, .29]) * (.62 + .7 * fbm(v * 5 + 3, 4, seed + 5))[:, None])
def rocky(seed):  # 平面切削出棱角的岩块，表面带细碎起伏
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1); v = np.array([x.co for x in bm.verts]); f = [[x.index for x in q.verts] for q in bm.faces]; bm.free(); g = np.random.default_rng(seed * 91 + 3)
    for k in range(26): n = g.normal(size=3); n /= np.linalg.norm(n); t = .56 + .3 * g.random(); q = v @ n; v = v - np.maximum(q - t, 0)[:, None] * n * .97
    st = np.abs(((v[:, 2] * 5 + 1.4 * fbm(v * 1.7 + seed, 3, seed)) % 1) - .5); v = v * (.9 + .16 * fbm(v * 3 + seed, 5, seed) + .05 * vnoise(v * 26, seed) + .035 * ss(.0, .2, st))[:, None]; c = .62 + .62 * fbm(v * 4 + 3, 5, seed + 5) + .22 * (vnoise(v * 30, seed + 9) - .5); m = bpy.data.meshes.new('s'); m.from_pydata(v.tolist(), [], f); m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool)); return paint(m, np.array([.44, .41, .35]) * c[:, None])
def ground(T, H, C, n=700): u = np.linspace(-.1, 1.1, n); U, V = np.meshgrid(u, u); put(grid(U * T, H(U, V), V * T, C(U, V).reshape(-1, 3)))
mixc = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]
if W == 'forest':
    T = 110; gap = lambda u, v: ss(-.42, -.12, pf(np.array(u), np.array(v), 4, 3, seed=70)); ground(T, lambda u, v: pf(u, v, 6, 5, seed=2) * 1.2, lambda u, v: mixc([.052, .05, .026], [.10, .088, .045], ss(-.3, .4, pf(u, v, 12, 5, seed=3))))
    A = [crown(i) for i in range(7)]; B = [crown(20 + i, True) for i in range(3)]; P = scatter(T, 1500, 2.35, lambda u, v: float(gap(u, v)) * .97 + .03); log('树', len(P))
    for x, z in P:
        k = R.random(); s = (2.0 + 2.3 * R.random() ** 1.3); c = R.random() < .14; m = (B if c else A)[R.integers(3 if c else 7)]; t = R.random(); tint = np.array([1, 1, 1]) * (.72 + .55 * R.random()) * (np.array([1.35, 1.12, .8]) if t < .2 else np.array([.78, .92, .95]) if t > .8 else np.array([1, 1, 1])); ry = R.random() * 6.28; wrap(T, x, z, 6, lambda a, b: put(m, a, -.4, b, (s, s * (1.6 if c else 1.05), s), ry, tint))
    out2('forest', T, 5, (0, 9), .86)
elif W == 'scrub':
    T = 70; dry = lambda u, v: ss(-.25, .3, pf(u, v, 5, 5, seed=1)); H = lambda u, v: pf(u, v, 5, 6, seed=2) * 1.6 + pf(u, v, 60, 3, seed=8) * .16
    def C(u, v): g = mixc([.105, .115, .035], [.24, .19, .085], dry(u, v)); g = g * (.75 + .5 * (pf(u, v, 90, 3, seed=5) + .5))[..., None]; s = ss(.24, .4, pf(u, v, 9, 6, seed=6)); return mixc(np.zeros(3), np.ones(3), 1 - s) * g + np.array([.33, .29, .22]) * (s * (.8 + .5 * pf(u, v, 70, 3, seed=7)))[..., None]
    ground(T, H, C, 1100); A = [crown(40 + i) for i in range(6)]; Q = [stone(i) for i in range(6)]; cl = lambda u, v: float(ss(-.1, .35, pf(np.array(u), np.array(v), 6, 4, seed=77)))
    for x, z in scatter(T, 620, .75, lambda u, v: cl(u, v) + .035):
        s = .45 + 1.15 * R.random() ** 2; m = A[R.integers(6)]; ry = R.random() * 6.28; tint = np.array([1.1, 1.05, .9]) * (.7 + .6 * R.random()); y = float(H(np.array(x / T), np.array(z / T))) - .3 * s; wrap(T, x, z, 3, lambda a, b: put(m, a, y, b, (s, s * .7, s), ry, tint))
    for x, z in scatter(T, 170, 1.2, lambda u, v: float(ss(.1, .3, pf(np.array(u), np.array(v), 9, 6, seed=6))) + .04):
        s = .25 + .95 * R.random() ** 3; m = Q[R.integers(6)]; ry = R.random() * 6.28; y = float(H(np.array(x / T), np.array(z / T))); wrap(T, x, z, 2, lambda a, b: put(m, a, y, b, s, ry, np.ones(3) * (.85 + .3 * R.random())))
    out2('scrub', T, 2.5, (-1.5, 2.5), .75)
elif W == 'rock':  # v 方向为竖直：竖向裂隙与沟槽，横向岩层
    T = 90; ST = [rocky(i) for i in range(14)]; ground(T, lambda u, v: -5 + 0 * u, lambda u, v: mixc([.2, .18, .15], [.3, .27, .22], ss(-.3, .3, pf(u, v, 9, 4, seed=1))), 200); big = lambda x, z: float(rid(np.array(x / T), np.array(z / T), 4, 3, 1, seed=3))
    for n, rm, s0, s1, lift in ((150, 5.2, 6.5, 12, 0), (420, 3.0, 2.8, 6.0, 1.6), (900, 1.8, .9, 2.4, 2.6)):  # 大块打底，中块、碎块嵌在缝里
        for x, z in scatter(T, n, rm):
            s = s0 + (s1 - s0) * R.random() ** 1.6; m = ST[R.integers(14)]; g = big(x, z); ry = (R.random() - .5) * .5 + (3.14 if R.random() < .5 else 0); y = (g - .5) * 11 - s * .52 + lift * R.random() - 1; sz = (s * (.6 + .3 * R.random()), s * .62, s * (1.0 + .75 * R.random())); tl = (R.random() - .5) * .5; tint = np.ones(3) * (.82 + .36 * R.random()); wrap(T, x, z, 24, lambda a, b: put(m, a, y, b, sz, ry, tint, tl))
    u = (np.arange(S) + .5) / S; U, V = np.meshgrid(u, u); s = ss(.05, .5, pf(U, V, 22, 5, 3, seed=40)); o = ss(.1, .42, pf(U, V, 9, 5, 5, seed=43)); veg = ss(.2, .36, pf(U, V, 11, 6, seed=46))
    def tint(C, h, a): C = C * (1 - .38 * s)[..., None]; C = C * (1 - .4 * o)[..., None] + C * np.array([1.25, .86, .5]) * (.4 * o)[..., None]; k = veg * ss(.42, .62, h) * ss(.35, .7, a); return C * (1 - k)[..., None] + np.array([.10, .108, .04]) * (k * (.6 + .8 * a))[..., None]
    out2('rock', T, 5, (-9, 9), .82, .95, post=tint)
elif W == 'ocean':  # Blender 海浪模拟
    T = 200; o = bpy.data.objects.new('sea', bpy.data.meshes.new('sea')); o.data.from_pydata([(0, 0, 0), (1, 0, 0), (0, 1, 0)], [], [(0, 1, 2)]); sc.collection.objects.link(o); m = o.modifiers.new('o', 'OCEAN')
    for k, v in dict(geometry_mode='GENERATE', spatial_size=T, resolution=32, viewport_resolution=32, repeat_x=2, repeat_y=2, wave_scale=1.0, wave_scale_min=.01, wind_velocity=7.4, choppiness=1.35, wave_alignment=.3, wave_direction=.5, damping=.35, depth=200, random_seed=4, time=3, size=1).items(): setattr(m, k, v)
    from mathutils import Matrix
    d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); P = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3); log('海面', len(P), P.min(0).round(2), P.max(0).round(2)); bpy.data.objects.remove(o); q = np.c_[P[:, 0], P[:, 2], P[:, 1]] - [P[:, 0].min() + T * .5, 0, P[:, 1].min() + T * .5]; me.vertices.foreach_set('co', q.astype(np.float32).ravel()); me.flip_normals(); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); paint(me, np.ones(3)); put(me)
    Nn, Po = shoot(T, 'nor', 32), shoot(T, 'pos', 32); n = Nn / np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-6); n *= np.sign(n[..., 1:2]); h = Po[..., 1]; log('浪高', h.min().round(2), h.max().round(2), '坡度', np.abs(n[..., 0]).mean().round(3)); save(np.stack([n[..., 0] * .5 + .5, n[..., 2] * .5 + .5, np.clip((h - h.min()) / np.ptp(h), 0, 1)], -1), dst('ocean_n'), 90)
elif W == 'foam':  # R 蕾丝状泡沫  G 航迹里的拉丝泡沫（v 为流向）  B 细碎噪声
    S = 512; u = np.arange(S) / S; U, V = np.meshgrid(u, u); a, b = U + pf(U, V, 5, 4, seed=1) * .05, V + pf(U, V, 5, 4, seed=2) * .05; L = np.zeros((S, S))
    for f, k, sd in ((7, .5, 1), (15, .32, 2), (31, .22, 3)): d1, d2, _ = vor(a, b, f, None, sd); L += k * np.exp(-(d2 - d1) * (7 + f * .12))
    L = np.clip(L * (.55 + 1.1 * ss(-.3, .4, pf(U, V, 4, 5, seed=5))), 0, 1); d1, d2, _ = vor(a, b * 1., 26, 6, 9); G = np.clip(np.exp(-(d2 - d1) * 6) * .7 + ss(-.05, .45, pf(U, V, 24, 4, 4, seed=8)) * .7, 0, 1); save(np.stack([L, G, np.clip(pf(U, V, 24, 5, seed=9) * .7 + .5, 0, 1)], -1), dst('foam'), 88)
