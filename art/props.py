# 舰船、房屋、树木。逐顶点颜色 + 环境遮蔽，舰艏朝 -z，水线 y = 0
# 用法 blender -b -P art/props.py -- ddg|cv|ship|town
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib; from lib import *
# 调色板：名称 -> (颜色, 类别)。类别 0 舰体钢板 1 玻璃 2 甲板 3 墙面 4 屋瓦 5 枝叶 6 灯 7 窗 8 光滑漆面
PAL = {'hull': ('#7b858b', 0), 'hull2': ('#69737a', 0), 'dark': ('#23282b', 0), 'black': ('#121416', 0), 'red': ('#5c221c', 0), 'deck': ('#474e52', 2), 'fd': ('#393e41', 2), 'fd2': ('#2f3437', 2), 'white': ('#c9cdcd', 8), 'mark': ('#c3c6c3', 2), 'yel': ('#c49a2c', 2), 'rmk': ('#9c2f26', 2), 'glass': ('#0d151b', 1), 'jet': ('#8b9295', 8), 'jet2': ('#4a5054', 8), 'org': ('#c2582a', 8), 'navy': ('#1d2c44', 0), 'rust': ('#6a3a2a', 0), 'crm': ('#c9c3b2', 8), 'c1': ('#8f3a2a', 0), 'c2': ('#2b5b78', 0), 'c3': ('#b98d37', 0), 'c4': ('#49694a', 0), 'c5': ('#8b8e8e', 0), 'c6': ('#c8c8c2', 0),
       'w1': ('#dcd3c0', 3), 'w2': ('#cbb898', 3), 'w3': ('#e6e1d6', 3), 'w4': ('#c79c7c', 3), 'con': ('#a39f95', 3), 'tile': ('#a06a4e', 4), 'tile2': ('#865844', 4), 'flat': ('#948d82', 3), 'win': ('#1c2830', 7), 'shut': ('#4b6a62', 3), 'pool': ('#3b93a4', 1), 'lf': ('#3c5426', 5), 'lf2': ('#2c4223', 5), 'bark': ('#4c3b2b', 3), 'lamp': ('#ffffff', 6), 'f1': ('#dcd3c0', 9), 'f2': ('#cbb898', 9), 'f3': ('#e6e1d6', 9)}
lib.KINDS[:] = list(PAL); I_ = {k: i for i, k in enumerate(PAL)}; HX = lambda h: [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]; COL = np.array([HX(v[0]) for v in PAL.values()]); CLS = np.array([v[1] for v in PAL.values()]); L = []; W = args()[0]; R = np.random.default_rng(12)
def add(o): L.append(o); return o
def B(w, h, d, x=0, y=0, z=0, c='hull', ry=0, rx=0, rz=0, t=(1, 1)): return add(box(w, h, d, x, y, z, I_[c], 0, ry, rx, rz, t))
def C(r0, r1, h, x=0, y=0, z=0, c='hull', seg=14, axis='y'): return add(cyl(r0, r1, h, x, y, z, I_[c], seg, axis))
def T(P, r=.12, c='hull', seg=5): return add(tube(P, r, seg, I_[c]))
def octo(w, h, d, x, y, z, c='hull', ch=.18, t=(.92, .94), top=None):  # 切角的上层建筑，可另设顶面颜色
    k = min(w, d) * ch; f = lambda sx, sz: [(sx * a * w / 2 + 0 * k, b) for a, b in ()]; ring = lambda s, u, yy: np.array([[(w / 2 * s - k) * a if q == 0 else w / 2 * s * a, yy, (d / 2 * u) * b if q == 0 else (d / 2 * u - k) * b] for a, b, q in ((1, -1, 0), (1, -1, 1), (1, 1, 1), (1, 1, 0), (-1, 1, 0), (-1, 1, 1), (-1, -1, 1), (-1, -1, 0))]) + [x, 0, z]
    o = add(loft([ring(1, 1, y), ring(t[0], t[1], y + h)], I_[c]))
    if top: m = o.data; nn = np.empty(len(m.polygons) * 3, np.float32); m.polygons.foreach_get('normal', nn); mi = np.where(nn.reshape(-1, 3)[:, 1] > .9, I_[top], I_[c]).astype(np.int32); m.polygons.foreach_set('material_index', mi)
    return o
def flat(P, y, c, h=.05):  # 任意多边形薄片
    P = np.asarray(P, float); n = len(P); V = [(p[0], y + h, p[1]) for p in P] + [(p[0], y, p[1]) for p in P]; return add(fix(obj(V, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], I_[c], smooth=False)))
def line(x0, z0, x1, z1, w, y, c='mark'): d = np.array([x1 - x0, z1 - z0], float); d /= np.linalg.norm(d); n = np.array([-d[1], d[0]]) * w / 2; return flat([(x0 + n[0], z0 + n[1]), (x1 + n[0], z1 + n[1]), (x1 - n[0], z1 - n[1]), (x0 - n[0], z0 - n[1])], y, c, .06)
def ringm(r, w, x, y, z, c='mark', seg=40): a = np.linspace(0, 2 * np.pi, seg, endpoint=False); add(loft([np.c_[x + np.cos(a) * q, y + 0 * a + .07 * (k == 1), z + np.sin(a) * q] for k, q in enumerate((r - w, r - w / 2, r))], I_[c], (False, False)))
def text(s, size, M_, p, c='mark', depth=.05):  # M_ 列向量为文字的 右、上、外 方向
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth; cu.resolution_u = 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o); d = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(d)); bpy.data.objects.remove(o); V = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', V); V = V.reshape(-1, 3) @ np.array(M_, float) + np.array(p); return add(obj(V, [tuple(q.vertices) for q in m.polygons], I_[c], smooth=False))
def hull(LEN, beam, deck, bow, c='hull', boot='black', bot='red', dk='deck', flare=1.12, tr=.86, n=44, full=.55, bh=0):  # 船体：水线面与甲板面分别给宽度
    R_ = []; U = np.linspace(0, 1, n) ** 1.15
    for u in U:
        z = -LEN / 2 + u * LEN; s = min(1, (u / full) ** .62) if u < full else 1; a = 1 if u < .72 else 1 - (1 - tr) * ((u - .72) / .28) ** 2; bd = beam / 2 * max(.035, min(1, (u / (full * .72)) ** .58)) * a * 1.0; w0 = max(.02, (u - .055) / (full * 1.08)); bw = beam / 2 / flare * (min(1, w0) ** .85) * a; y1 = deck + bow * (1 - min(1, u / .42)) ** 1.8; zb = z + (LEN * .055 * max(0, 1 - u / .13) if u < .13 else 0); k = lambda f: bw + (bd - bw) * f ** 1.5
        R_.append(np.array([[-bd, y1, z], [-k(.62), y1 * .62, z + (zb - z) * .38], [-k(.3), y1 * .3, z + (zb - z) * .7], [-bw, .9, zb], [-bw * .995, -.3, zb], [-bw * .82, -3.2, zb], [bw * .82, -3.2, zb], [bw * .995, -.3, zb], [bw, .9, zb], [k(.3), y1 * .3, z + (zb - z) * .7], [k(.62), y1 * .62, z + (zb - z) * .38], [bd, y1, z]]))
    o = loft(R_, I_[c]); m = o.data; P = np.array([q.center for q in m.polygons]); N_ = np.array([q.normal for q in m.polygons]); mi = np.full(len(P), I_[c]); mi[P[:, 1] < .5] = I_[boot]; mi[P[:, 1] < -.4] = I_[bot]; mi[(N_[:, 1] > .8) & (P[:, 1] > deck * .7)] = I_[dk]; m.polygons.foreach_set('material_index', mi.astype(np.int32)); add(o); return lambda z: deck + bow * (1 - min(1, (z + LEN / 2) / LEN / .42)) ** 1.8 if z < -LEN * .08 else deck
def dome(r, x, y, z, c='white', sy=1.): add(ball(r, x, y, z, I_[c], 14, sy))
def ciws(x, y, z): C(1.0, .9, 1.1, x, y, z, 'hull', 10); C(.62, .62, 1.3, x, y + 1.1, z, 'white', 10); dome(.62, x, y + 2.4, z); T([(x, y + 1.6, z), (x, y + 1.75, z - 2)], .1, 'dark')
def raft(x, y, z, n, dz=1.5): 
    for i in range(n): C(.36, .36, 1.2, x, y + .5, z + i * dz - .6, 'white', 8, 'z')
def rail(P, h=1.05, step=3.2):  # 栏杆
    P = np.asarray(P, float); T(P + [0, h, 0], .035, 'hull', 3); T(P + [0, h * .5, 0], .025, 'hull', 3)
    for a, b in zip(P[:-1], P[1:]):
        k = max(1, int(np.linalg.norm(b - a) // step))
        for i in range(k): q = a + (b - a) * i / k; T([q, q + [0, h, 0]], .035, 'hull', 3)
def whip(x, y, z, h=8): T([(x, y, z), (x, y + h, z)], .07, 'white', 4)
def winband(w, h, d, x, y, z, ch=.18, t=(1, 1)): octo(w + .16, h, d + .16, x, y, z, 'glass', ch, t)
def heli(x, y, z, ry=0):
    n = len(L); add(body([[-4.6, 1.7, .1, .1, .1, 2, 2], [-3.6, 1.7, .9, .7, .8, 2.2, 2.4], [-1, 1.9, 1.1, 1.0, 1.1, 2.4, 2.6], [1.6, 2.0, .9, .8, .8, 2.2, 2.2], [3, 2.3, .4, .4, .35, 2, 2], [7.6, 2.8, .18, .25, .2, 2, 2]], 16, 1.1, kind=I_['jet'])); B(.16, 2.2, 1.2, 0, 2.6, 7.4, 'jet', rx=-.4); B(3, .12, .8, 0, 2.7, 6.7, 'jet'); B(1.5, .7, .1, 0, 1.9, -4.0, 'glass', rx=-.5); C(.25, .2, .8, 0, 2.9, -.6, 'dark', 8)
    for a in range(4): B(.42, .06, 7.6, math.sin(a * 1.57 + .5) * 3.9, 3.7, -.6 + math.cos(a * 1.57 + .5) * 3.9, 'dark', a * 1.57 + .5)
    for sx in (-1, 1): C(.3, .3, .2, sx * 1.0, .3, -1.2, 'black', 8, 'x')
    c, s = math.cos(ry), math.sin(ry)
    for o in L[n:]: V = verts(o); setv(o, np.c_[V[:, 0] * c + V[:, 2] * s + x, V[:, 1] + y, -V[:, 0] * s + V[:, 2] * c + z])
def jet(x, y, z, ry, fold=True, c='jet'):  # 甲板上的舰载机
    n = len(L); add(body([[-8.6, 1.9, .05, .05, .05, 2, 2], [-6.5, 2, .5, .45, .45, 2, 2], [-3.6, 2.1, .75, .8, .7, 2, 2.4], [0, 2.1, 1.35, .8, .8, 2.6, 3], [5, 2.1, 1.3, .7, .7, 3, 3], [7.6, 2.1, 1.1, .5, .5, 2.5, 2.5]], 14, 1.6, kind=I_[c])); add(body([[-5.6, 2.75, .05, .05, .2, 2, 2], [-4.4, 2.85, .42, .5, .4, 2, 2], [-2.9, 2.9, .36, .36, .4, 2, 2], [-1.6, 2.9, .05, .05, .2, 2, 2]], 10, .6, kind=I_['glass']))
    for sx in (-1, 1):
        V = lambda P: [(p[0] * sx, p[1], p[2]) for p in P]; q = lambda P, th=.14: add(fix(obj(V(P) + [(a, b + th, d) for a, b, d in V(P)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], I_[c], smooth=False)))
        q([(.9, 2.1, -3.4), (1.6, 2.1, -.6), (4.1, 2.15, 1.0), (4.1, 2.15, 4.4)][:3] + [(1.2, 2.1, 4.6)]); q([(1.2, 2.1, 1), (4.1, 2.15, 1.0), (4.1, 2.15, 4.4), (1.2, 2.1, 4.6)])
        if fold: P = [(4.1, 2.15, 1.2), (4.3, 4.9, 2.6), (4.3, 4.9, 4.2), (4.1, 2.15, 4.4)]; add(fix(obj(V(P) + [(a + .14, b, d) for a, b, d in V(P)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], I_[c], smooth=False)))
        else: q([(4.1, 2.15, 1.0), (6.6, 2.2, 2.6), (6.6, 2.2, 4.3), (4.1, 2.15, 4.4)])
        q([(1.2, 2.1, 5.2), (3.3, 2.1, 7.0), (3.3, 2.1, 8.6), (1.2, 2.1, 7.6)]); P = [(1.0, 2.6, 3.4), (1.9, 5.1, 5.4), (1.9, 5.1, 6.9), (1.1, 2.6, 6.6)]; add(fix(obj(V(P) + [(a + .12, b, d) for a, b, d in V(P)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], I_[c], smooth=False))); C(.36, .36, .3, sx * 1.4, .36, 1.6, 'black', 8, 'x'); C(.5, .42, .8, sx * .55, 2.1, 7.4, 'dark', 10, 'z')
    T([(0, .3, -5), (0, 1.8, -4.8)], .12, 'white'); C(.3, .3, .3, -.15, .3, -5, 'black', 8, 'x'); cc, s = math.cos(ry), math.sin(ry)
    for o in L[n:]: V = verts(o); setv(o, np.c_[V[:, 0] * cc + V[:, 2] * s + x, V[:, 1] + y, -V[:, 0] * s + V[:, 2] * cc + z])
def finish(L, dice, far, ang=32, aod=7, sm=64, hw=1):
    o = join(L); fix_n(o); f = copy(o); drop(f, ('win', 'shut', 'glass') if W == 'town' else ()); f = mod(f, 'DECIMATE', decimate_type='DISSOLVE', angle_limit=.12); f = decimate(f, far); d = tri(o); b = bmesh.new(); b.from_mesh(d.data)
    for _ in range(6):
        e = [x for x in b.edges if x.calc_length() > dice]
        if not e: break
        bmesh.ops.subdivide_edges(b, edges=e, cuts=1); bmesh.ops.triangulate(b, faces=b.faces)
    b.to_mesh(d.data); b.free(); return {'a': out(d, ang, aod, sm), 'b': out(f, ang, aod, sm)}
def fix_n(o): return o
def drop(o, ks):  # 远景模型去掉窗户等贴片，避免缩小后闪成黑白噪点
    b = bmesh.new(); b.from_mesh(o.data); ids = {I_[k] for k in ks}; bmesh.ops.delete(b, geom=[q for q in b.faces if q.material_index in ids], context='FACES'); b.to_mesh(o.data); b.free()
def out(o, ang, aod, sm):
    for x in bpy.data.objects: x.hide_render = x != o
    ao = vertex_ao(o, sm, aod); T_, N, mi, lo, V = corner_normals(o, ang); return dict(P=V[T_], N=N, U=np.zeros((len(T_), 3, 2)), K=np.repeat(CLS[mi][:, None], 3, 1), O=ao[lo], C=np.sqrt(np.repeat(COL[mi][:, None], 3, 1)))
reset()
if W == 'ddg':
    dk = hull(154, 20, 7.2, 4.2); y = 7.2; Z = [(-1, 0, 0), (0, 1, 0), (0, 0, 1)]
    for s in (-1, 1):  # 舷号与舷边
        text('117', 5.2, [(0, 0, s), (0, 1, 0), (s, 0, 0)], (s * 6.75, 6.4, -56), 'white', .55); text('117', 3, [(0, 0, s), (0, 1, 0), (s, 0, 0)], (s * 8.95, 4.4, 70), 'white', .35); rail([(s * 9.0, dk(-40), -40), (s * 9.7, y, -20), (s * 9.7, y, 44)]); rail([(s * .8, dk(-75), -75), (s * 5.2, dk(-64), -64), (s * 9.0, dk(-40), -40)]); C(.5, .5, 1.6, s * 5.8, 6.6, -68, 'dark', 8)
        B(.5, 1.5, 26, s * 9.4, y - 1.6, 60, 'hull2')
    octo(17.4, 8.4, 26, 0, y, -21, 'hull', .24, (.9, .94), 'deck'); octo(14.6, 3.4, 17, 0, 15.6, -23, 'hull', .26, (.96, .96), 'deck'); winband(14.3, 1.15, 16.6, 0, 17.2, -23, .26); octo(12.4, 3.0, 13, 0, 19, -21, 'hull', .24, (.9, .9), 'deck'); octo(7, 2.6, 7, 0, 22, -19, 'hull', .2, (.85, .85), 'deck'); B(19.4, .3, 4, 0, 15.6, -26, 'deck'); 
    for s in (-1, 1):
        for q in (-1, 1): p = add(cyl(2.05, 2.05, .3, 0, 0, 0, I_['hull2'], 8)); setv(p, verts(p) @ rot(0, 0, 0).T @ rot(math.pi / 2 - .13, 0, 0).T @ rot(0, (0 if q > 0 else math.pi) + s * q * .82, 0).T + [s * 7.45, 11.8, -21 + q * 11.6])
        B(1.6, 1.2, 3.4, s * 9.2, 15.6, -26, 'hull'); raft(s * 9.0, y, -6, 7); raft(s * 8.6, 13.4, 14, 5); T([(s * 5, 22, -21), (s * 5, 25, -21)], .3); dome(1.0, s * 5, 26, -21); whip(s * 6.8, 19, -13, 9); whip(s * 6.4, 13.4, 32, 10); ciws_z = 0
        o = add(body([[-3.4, 0, .1, .3, .1, 2, 2], [-2, 0, 1.0, .5, .7, 2, 2], [2.8, 0, 1.1, .5, .7, 2.5, 2.2], [3.3, 0, 1, .5, .6, 2.5, 2.2]], 12, 1, kind=I_['org'])); move(o, s * 8.9, y + 2.2, 6); T([(s * 8.0, y, 4), (s * 8.4, y + 4.4, 4), (s * 9.8, y + 4.6, 4)], .16); T([(s * 8.0, y, 8), (s * 8.4, y + 4.4, 8), (s * 9.8, y + 4.6, 8)], .16)
    octo(13.6, 6.2, 47, 0, y, 14, 'hull', .12, (.93, .98), 'deck'); octo(14.6, 6.6, 15, 0, y, 38, 'hull', .12, (.94, .97), 'deck')
    for z0, h in ((4, 8.6), (25, 7.4)):  # 烟囱
        octo(6.8, h, 10, 0, 13.2, z0, 'hull', .26, (.72, .8)); octo(4.9, 1.2, 8, 0, 13.2 + h, z0, 'black', .26, (.96, .96))
        for s in (-1, 1): B(.25, 2.4, 5.4, s * 3.1, 15, z0, 'dark', rz=s * .11); C(.75, .75, 1.4, 0, 14.2 + h, z0 + s * 2, 'dark', 10)
    T([(0, 24, -17), (0, 45, -11)], [.62, .2], 'hull', 8); T([(-3, 22, -12), (0, 36, -13.6)], .26); T([(3, 22, -12), (0, 36, -13.6)], .26)
    for h, w in ((29, 9), (33, 11), (37, 7), (41, 3.6)): zz = -17 + (h - 24) / 21 * 6; T([(-w / 2, h, zz), (w / 2, h, zz)], .16); B(w * .5, .12, 1.8, 0, h - .3, zz, 'hull2'); [C(.22, .22, .9, s * w / 2, h, zz, 'white', 6) for s in (-1, 1)]; [dome(.5, s * w * .3, h + .6, zz) for s in (-1, 1)]
    B(5.4, 1.4, .5, 0, 34.6, -15.6, 'hull2', .2); C(1.1, .9, 1.4, 0, 45, -11, 'white', 10); B(6.6, 3.0, .6, 0, 24.4, 13.4, 'hull2', -.3); T([(0, 13, 13.4), (0, 24.4, 13.4)], .5)
    for z0, k in ((-47, 1), (34.5, 0)):  # 垂发
        yy = dk(z0) if k else 13.8; B(8.4, .5, 9.6, 0, yy, z0, 'hull2'); [B(.82, .1, .95, -3.3 + i * .94, yy + .5, z0 - 4 + j * 1.14, 'deck') for i in range(8) for j in range(8)]
    C(2.6, 2.5, .8, 0, dk(-59) - .1, -59, 'hull', 16); octo(4.2, 3.2, 6.2, 0, dk(-59) + .7, -58.6, 'hull', .22, (.62, .72)); T([(0, dk(-59) + 2.3, -61), (0, dk(-59) + 3.3, -69)], [.24, .16], 'dark', 8); ciws(0, 19, -32.5) if 0 else ciws(0, 15.6, -33); ciws(0, 13.8, 42)
    for z0, yy in ((-13.5, 22), (17, 13.4), (31, 13.8)): C(.6, .5, 1.2, 0, yy, z0, 'hull', 8); p = add(cyl(1.25, 1.15, .7, 0, 0, 0, I_['white'], 14)); setv(p, verts(p) @ rot(-1.2, 0, 0).T + [0, yy + 2, z0])
    for s in (-1, 1): B(4.6, 4.6, .2, s * 3.3, y + .3, 45.6, 'dark'); [B(4.6, .08, .1, s * 3.3, y + .9 + i * .75, 45.75, 'hull2') for i in range(6)]
    flat([(-8.3, 47), (8.3, 47), (7.7, 75), (-7.7, 75)], y, 'fd', .08); ringm(6.2, .36, 0, y + .08, 60); line(0, 48, 0, 74, .3, y + .08); line(-7.6, 60, 7.6, 60, .3, y + .08); [line(s * 7.6, 48, s * 7.2, 74, .3, y + .08) for s in (-1, 1)]; heli(0, y + .1, 61, math.pi)
    [B(1.4, .12, 24, s * 9.2, y - .3, 60, 'hull2') for s in (-1, 1)]; T([(0, y, 76), (0, y + 6, 77)], .08, 'white'); pack(finish(L, 5, 3200), os.path.join(OUT, 'props', 'ddg.bin'), {'len': 154})
elif W == 'cv':
    hull(292, 40, 12.6, 2.2, flare=1.1, full=.42, tr=.9); F = [(-13, -150), (13, -150), (17, -128), (20, -70), (31, -40), (33, 66), (29, 104), (22, 147), (-21, 147), (-23, 118), (-37, 78), (-39, 0), (-33, -30), (-19, -62), (-17, -128)]; y = 17.6; P = np.array(F, float); m0 = lambda k, yy: np.c_[P[:, 0] * k, np.full(len(P), yy), P[:, 1] * (1 - (1 - k) * .16)]; o = loft([m0(.62, 9.5), m0(.86, 12.4), m0(.985, 14.4), m0(1, 15), m0(1, y)], I_['hull']); m = o.data; nn = np.array([q.normal for q in m.polygons]); m.polygons.foreach_set('material_index', np.where(nn[:, 1] > .9, I_['fd'], I_['hull']).astype(np.int32)); add(o)
    q = [np.array([a[0] * 1.022, a[1] * 1.004]) for a in F]
    for i in range(len(F)): a, b = q[i], q[(i + 1) % len(F)]; T([(a[0], y - 1.6, a[1]), (b[0], y - 1.6, b[1])], .5, 'hull2', 6); T([(a[0], y - .5, a[1]), (b[0], y - .5, b[1])], .08, 'hull2', 4)
    for z0, s in ((-22, 1), (44, 1), (86, 1), (60, -1)): xx = s * (34 if s > 0 else 38); B(9, 1.0, 17, xx, y - 1.05, z0, 'fd2'); B(1.2, 6.6, 20, xx - s * 5.4, 8.6, z0, 'black'); [line(xx - 4.4, z0 + k, xx + 4.4, z0 + k, .35, y - .04, 'yel') for k in (-8.2, 8.2)]
    # 甲板标线：斜角着舰区、弹射轨、舷号
    A0, A1 = np.array([10., 141.]), np.array([-28., -52.]); d = (A1 - A0) / np.linalg.norm(A1 - A0); n = np.array([-d[1], d[0]])
    for k, w in ((-12, .7), (12, .7)): line(*(A0 + n * k), *(A1 + n * k), w, y)
    for i in range(16): a = A0 + d * (3 + i * 12.2); line(*a, *(a + d * 6.6), .8, y, 'yel' if i % 2 else 'mark')
    for i in range(4): a = A0 + d * (34 + i * 12); line(*(a - n * 12), *(a + n * 12), .14, y, 'black')
    for x0, z0, x1, z1 in ((-8, -146, -5, -58), (9, -146, 11, -58), (-34, -34, -22, 40), (-27, -46, -14, 26)): line(x0, z0, x1, z1, 1.1, y, 'black'); line(x0 + .9, z0, x1 + .9, z1, .18, y); line(x0 - .9, z0, x1 - .9, z1, .18, y)
    for x0, z0 in ((-5, -52), (11, -52), (-21, 47)): B(9, .22, 6, x0, y, z0, 'fd2', .1)
    for i in range(20): a = A0 + n * -13.6 + d * (i * 8.6); line(*a, *(a + d * 4.6), .5, y, 'rmk' if i % 2 else 'mark')
    text('71', 17, [(-1, 0, 0), (0, 0, 1), (0, 1, 0)], (0, y + .03, -134), 'mark', .03); X = 26.5; Q = 18
    octo(9.4, 8.6, 33, X, y, Q, 'hull', .14, (.98, .98), 'deck'); octo(8.6, 3.2, 25, X, y + 8.6, Q - 2, 'hull', .2, (1.04, 1.02), 'deck'); winband(8.7, 1.3, 25.2, X, y + 10, Q - 2, .2, (1.02, 1.01)); octo(8.2, 3.4, 20, X, y + 11.8, Q - 3, 'hull', .2, (1.04, 1.02), 'deck'); winband(8.3, 1.3, 20.2, X, y + 13.3, Q - 3, .2, (1.02, 1.01)); octo(6, 3, 12, X, y + 15.2, Q - 2, 'hull', .2, (.94, .94), 'deck'); [B(.12, 1.1, .8, X - 4.75, y + 2.4 + (i % 2) * 3, Q - 14 + i * 2.4, 'dark') for i in range(12)]; text('71', 7.4, [(0, 0, -1), (0, 1, 0), (-1, 0, 0)], (X - 4.85, y + 4.8, Q + 5), 'white', .06); text('71', 7.4, [(0, 0, 1), (0, 1, 0), (1, 0, 0)], (X + 4.85, y + 4.8, Q + 5), 'white', .06)
    T([(X, y + 18, Q - 1), (X, y + 40, Q + 1)], [.8, .25], 'hull', 8); [T([(X + s * 2.4, y + 18, Q + 3), (X, y + 32, Q)], .28) for s in (-1, 1)]
    for h, w in ((23, 10), (27, 13), (31, 9), (35, 5)): T([(X - w / 2, y + h, Q), (X + w / 2, y + h, Q)], .2); B(w * .55, .14, 2.4, X, y + h - .3, Q, 'hull2'); [C(.3, .3, 1.1, X + s * w / 2, y + h, Q, 'white', 6) for s in (-1, 1)]; [dome(.7, X + s * w * .3, y + h + .7, Q) for s in (-1, 1)]
    B(7.6, 3.6, .5, X, y + 19.4, Q - 6, 'hull2', .5); B(.5, 4.8, 6.4, X, y + 18.2, Q + 9, 'hull2', .3); T([(X, y + 8, Q + 9), (X, y + 18.4, Q + 9)], .7); dome(2.1, X + .4, y + 20, Q + 4.2); dome(1.4, X - 2.5, y + 13.3, Q + 11.4); [whip(X + s * 3.6, y + 15, Q + 6, 10) for s in (-1, 1)]; octo(5.6, 3, 7, X + .4, y + 8.6, Q + 14, 'black', .2, (.9, .9))
    for x0, z0 in ((21, -92), (-22, -92), (-29, 112), (27, 118)): B(6.5, .6, 7, x0, y - 3, z0, 'hull2'); ciws(x0 + math.copysign(1.4, x0), y - 2.4, z0)
    J = [(17, -128, 2.7), (18, -112, 2.7), (19, -96, 2.7), (20, -80, 2.7), (22, -62, 2.6), (26, -44, 2.2), (28, 52, -1.9), (27, 68, -1.9), (26, 84, -1.9), (24, 100, -1.8), (22, 116, -1.7), (19, 132, -1.6), (-33, 62, 1.3), (-33, 80, 1.3), (17, 30, 3.0), (16, 12, 3.0)]; [jet(a, y + .04, b, math.pi - c if 0 else c, True, 'jet' if i % 3 else 'jet2') for i, (a, b, c) in enumerate(J)]; jet(-6.6, y + .1, -70, 0, False); jet(10.4, y + .1, -72, 0, False); heli(17, y + .1, -14, 2.6)
    for x0, z0 in ((12, 40), (15, 60), (14, -30), (6, -44), (18, 78)): B(1.6, 1.1, 3, x0, y + .3, z0, 'yel', .4); [C(.35, .35, .3, x0 + s, y + .35, z0, 'black', 6, 'x') for s in (-.8, .8)]
    B(26, 7, .6, 0, 7.6, 145.6, 'black'); pack(finish(L, 11, 5200, 32, 9), os.path.join(OUT, 'props', 'cv.bin'), {'len': 300})
elif W == 'ship':
    dk = hull(190, 30, 11, 4.5, 'navy', 'rust', 'rust', 'rust', 1.03, .9, 40, .3); y = 11; CC = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c1', 'c2']
    for i in range(9):
        z0 = -72 + i * 14.2
        if z0 > 48: continue
        yy = max(y, dk(z0)) + .1; B(26.4, 1.8, 13, 0, yy, z0, 'dark'); hmax = [3, 5, 6, 5, 6, 6, 5, 6, 4][i]
        for j in range(10):
            for k in range(max(1, hmax - int(R.random() * 2.3))): B(2.44, 2.56, 12.2, -11.7 + j * 2.6, yy + 1.9 + k * 2.62, z0, CC[R.integers(8)])
        [T([(s * 13.2, yy, z0 + 6.9), (s * 13.2, yy + 13, z0 + 6.9)], .2, 'c5') for s in (-1, 1)]; B(26.6, .5, .5, 0, yy + 13, z0 + 6.9, 'c5')
    octo(24, 23, 13, 0, y, 66, 'crm', .06, (1, 1), 'deck'); [B(22.6, 1.1, .16, 0, y + 2 + k * 3, 59.4, 'glass') for k in range(7)]; [B(22.6, 1.1, .16, 0, y + 2 + k * 3, 72.6, 'glass') for k in range(6)]; octo(31, 3.4, 8, 0, y + 23, 63, 'crm', .1, (1, 1), 'deck'); winband(30.6, 1.5, 7.8, 0, y + 24, 63, .1); T([(0, y + 26, 64), (0, y + 37, 65)], .35, 'crm'); B(6, .5, .6, 0, y + 33, 64.6, 'crm'); dome(1.1, 5, y + 28, 65); dome(1.1, -5, y + 28, 65); octo(8, 15, 9, 0, y + 6, 80, 'c1', .2, (.9, .9)); octo(6, 1.6, 7, 0, y + 21, 80, 'black', .2)
    for s in (-1, 1): o = add(body([[-4, 0, .1, .3, .1, 2, 2], [-2.6, 0, 1.3, 1.2, 1.1, 2, 2], [3, 0, 1.3, 1.2, 1.1, 2.5, 2.2], [4, 0, .8, .8, .6, 2.5, 2.2]], 12, 1.2, kind=I_['org'])); move(o, s * 13.4, y + 9, 70); rail([(s * 14.8, y, -40), (s * 14.8, y, 90)], 1.1, 7)
    T([(0, dk(-86), -86), (0, dk(-86) + 12, -86)], .3, 'crm'); C(1.2, 1.2, 1.4, 3, dk(-84), -84, 'dark', 10); C(1.2, 1.2, 1.4, -3, dk(-84), -84, 'dark', 10); [text('PACIFIC LINE', 7, [(0, 0, s), (0, 1, 0), (s, 0, 0)], (s * 14.5, 6.2, 8), 'white', .7) for s in (-1, 1)]; pack(finish(L, 14, 2600, 32, 8), os.path.join(OUT, 'props', 'ship.bin'), {'len': 190})
elif W == 'town':  # 海边小镇：红瓦白墙的民居、公寓、酒店、厂房，以及树
    out_ = {}; q4 = lambda V, c: add(obj(V, [(0, 1, 2, 3)], I_[c], smooth=False))
    def wins(w, d, y0, nf, fh, cx=0, cz=0, nx=None, nz=None, ww=1.0, wh=1.35, sh=False, c='win'):  # 四面开窗
        nx = nx or max(1, int(w // 3)); nz = nz or max(1, int(d // 3))
        for f in range(nf):
            yy = y0 + f * fh + fh * .34
            for s in (-1, 1):
                for i in range(nx): x = cx + (i + .5 - nx / 2) * w / nx; a = ww / 2; z = cz + s * (d / 2 + .04); q4([(x - a * s, yy, z), (x + a * s, yy, z), (x + a * s, yy + wh, z), (x - a * s, yy + wh, z)], c); 
                if sh and f == nf - 1:
                    for i in range(nx): x = cx + (i + .5 - nx / 2) * w / nx; [q4([(x + e * (ww / 2 + .28) - .24 * s, yy - .05, cz + s * (d / 2 + .06)), (x + e * (ww / 2 + .28) + .24 * s, yy - .05, cz + s * (d / 2 + .06)), (x + e * (ww / 2 + .28) + .24 * s, yy + wh + .05, cz + s * (d / 2 + .06)), (x + e * (ww / 2 + .28) - .24 * s, yy + wh + .05, cz + s * (d / 2 + .06))], 'shut') for e in (-1, 1)]
                for i in range(nz): z = cz + (i + .5 - nz / 2) * d / nz; a = ww / 2; x = cx + s * (w / 2 + .04); q4([(x, yy, z + a * s), (x, yy, z - a * s), (x, yy + wh, z - a * s), (x, yy + wh, z + a * s)], c)
    def gable(w, d, h, x, y0, z, c='tile', o=.55, hip=0, wall=None): W_, D_ = w / 2 + o, d / 2 + o; k = min(hip * D_, D_ * .96); V = [(-W_, 0, -D_), (W_, 0, -D_), (W_, 0, D_), (-W_, 0, D_), (0, h, -D_ + k), (0, h, D_ - k)]; add(fix(obj([(a + x, b + y0, e + z) for a, b, e in V], [(0, 3, 5, 4), (1, 4, 5, 2), (0, 4, 1), (3, 2, 5), (0, 1, 2, 3)], [I_[c]] * 2 + [I_[wall if wall else c]] * 2 + [I_['con']], smooth=False)))
    def done(name, far, dc=7):  # far 为数字时自动减面，为函数时改用手工搭的远景模型
        global L; f_ = callable(far); r = finish(L, dc, 40 if f_ else far, 30, 3.5, 48); r['a']['O'] = .42 + .58 * r['a']['O'] if f_ else r['a']['O']; out_[name] = r['a']; out_[name + '_far'] = r['b']
        if f_: [kill(o) for o in list(bpy.data.objects)]; L = []; far(); q = out(tri(join(L)), 30, 3.5, 8); q['O'] = np.full_like(q['O'], .9); out_[name + '_far'] = q
        [kill(o) for o in list(bpy.data.objects)]; L = []
    B(9, 9, 12, 0, -3, 0, 'w1'); gable(9, 12, 2.6, 0, 6, 0, 'tile', .5, 0, 'w1'); wins(9, 12, 0, 2, 3, sh=True); B(1, 2, 1, 2.4, 7, 3, 'w2'); B(5, 6, 6, 6.6, -3, 2.4, 'w1'); gable(5, 6, 1.4, 6.6, 3, 2.4, 'tile2', .4, .6); B(5.4, .3, 4.4, -6.8, -.1, -2, 'con'); B(1.3, 2.2, .16, 0, 0, -6.05, 'bark'); done('h0', lambda: (B(9, 9, 12, 0, -3, 0, 'f1'), gable(9, 12, 2.6, 0, 6, 0, 'tile', .5, 0, 'w1'), B(5, 6, 6, 6.6, -3, 2.4, 'f1'), gable(5, 6, 1.4, 6.6, 3, 2.4, 'tile2', .4, .6)))
    B(11, 9.6, 10, 0, -3, 0, 'w3'); gable(11, 10, 2.5, 0, 6.6, 0, 'tile2', .6, .8); wins(11, 10, 0, 2, 3.2, sh=True); B(12.4, .3, 3, 0, 3.1, -6.2, 'con'); [B(.35, 3.2, .35, s * 5.6, 0, -7.4, 'w3') for s in (-1, 0, 1)]; B(4, .16, 7, 9.4, .3, 1, 'pool'); B(5.4, .4, 8.4, 9.4, -.1, 1, 'con'); B(1, 1.8, 1, -3, 8, 1, 'w3'); done('h1', lambda: (B(11, 9.6, 10, 0, -3, 0, 'f3'), gable(11, 10, 2.5, 0, 6.6, 0, 'tile2', .6, .8), B(4, .3, 7, 9.4, .1, 1, 'pool')))
    B(8, 6.2, 15, -3, -3, 0, 'w2'); gable(8, 15, 2.2, -3, 3.2, 0, 'tile', .5, .5); B(10, 9.4, 7, 5, -3, -4, 'w1'); gable(10, 7, 2, 5, 6.4, -4, 'tile', .5, .85); wins(8, 15, 0, 1, 3.2, -3, 0); wins(10, 7, 0, 2, 3.2, 5, -4, sh=True); done('h2', lambda: (B(8, 6.2, 15, -3, -3, 0, 'f2'), gable(8, 15, 2.2, -3, 3.2, 0, 'tile', .5, .5), B(10, 9.4, 7, 5, -3, -4, 'f1'), gable(10, 7, 2, 5, 6.4, -4, 'tile', .5, .85)))
    def block(w, d, nf, c, bal=True, roof='flat', nx=None):
        H = nf * 3.1; B(w, H + 4, d, 0, -4, 0, c); B(w + .5, .9, d + .5, 0, H, 0, c); B(w - .6, .3, d - .6, 0, H + .55, 0, roof); wins(w, d, 0, nf, 3.1, nx=nx or int(w // 3.4), nz=int(d // 4.2), ww=1.5, wh=1.6); B(5, 3, 4.4, w * .2, H + .6, 0, 'w3'); [C(.7, .7, 1.6, -w * .3 + i * 2, H + .8, d * .2, 'con', 8) for i in range(2)]
        if bal: [(B(w * .92, .16, 1.5, 0, f * 3.1 + 3.0, s * (d / 2 + .7), 'w3'), B(w * .92, .95, .08, 0, f * 3.1 + 3.1, s * (d / 2 + 1.42), 'con')) for f in range(nf - 1) for s in (-1, 1)]
    fb = lambda w, d, nf, c: lambda: (B(w, nf * 3.1 + 4.6, d, 0, -4, 0, c), B(5, 3, 4.4, w * .2, nf * 3.1 + .6, 0, 'w3')); block(24, 13, 5, 'w1'); done('a0', fb(24, 13, 5, 'f1'), 26); block(16, 16, 8, 'w3'); done('a1', fb(16, 16, 8, 'f3'), 26); block(42, 14, 7, 'w2', True, 'con'); done('a2', fb(42, 14, 7, 'f2'), 26)
    B(34, 11, 20, 0, -3, 0, 'con'); gable(34, 20, 2.6, 0, 8, 0, 'c5', .4, 0, 'con'); [B(5, 4.6, .2, s * 9, 0, -10.05, 'dark') for s in (-1, 0, 1)]; done('f0', 30)
    for nm, sd, sc, col in (('t0', 3, (3.0, 3.2, 3.0), 'lf'), ('t1', 8, (3.4, 2.5, 3.4), 'lf2')):  # 阔叶树与伞松
        T([(0, -1.5, 0), (.1, 2.6, 0)], [.28, .18], 'bark', 5); g = np.random.default_rng(sd)
        for i in range(6): a = i * 1.05 + g.random(); r = 0 if i == 5 else .58; o = add(ball(1, 0, 0, 0, I_[col], 9)); V = verts(o); V = V * (.62 + .5 * fbm(V * 1.9 + i * 5 + sd, 3, sd))[:, None] * (.62 if i < 5 else .78); setv(o, (V + [math.cos(a) * r, (.0 if i < 5 else .3) + .15 * g.random(), math.sin(a) * r]) * sc + [0, 4.2 if nm == 't0' else 5.4, 0])
        done(nm, 90)
    T([(0, -1.5, 0), (0, 2, 0)], .22, 'bark', 5); [C(r, .05, h, 0, yy, 0, 'lf2', 9) for r, h, yy in ((2.1, 4, 1.4), (1.7, 3.6, 3.4), (1.2, 3.4, 5.4))]; done('t2', 30); pack(out_, os.path.join(OUT, 'props', 'town.bin'))
