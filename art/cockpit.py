# 座舱内景：仪表台、平显、显示屏、前风挡弓架、后视镜、侧台、座椅头枕旁的舱沿。眼点为原点，朝 -z，单位米
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib; from lib import *
# 类别：0 哑光黑漆 1 磨损金属 2 橡胶/织物 3 按键 4 显示屏（uv 为屏内坐标，类别值 4..8 区分屏幕） 9 平显玻璃 10 镜面 11 发光标记 12 机身灰漆
PAL = {'blk': ('#1b1d1f', 0), 'blk2': ('#2a2d30', 0), 'mtl': ('#4b4f52', 1), 'rub': ('#101112', 2), 'key': ('#3a3d3f', 3), 'key2': ('#77705a', 3), 'red': ('#8c1d14', 3), 'yel': ('#b98a1d', 3), 's0': ('#000000', 4), 's1': ('#000000', 5), 's2': ('#000000', 6), 's3': ('#000000', 7), 's4': ('#000000', 8), 'hud': ('#0a1410', 9), 'mir': ('#ffffff', 10), 'lit': ('#7dffb0', 11), 'grey': ('#7e8589', 12), 'grn': ('#3f4a41', 0)}
lib.KINDS[:] = list(PAL); I_ = {k: i for i, k in enumerate(PAL)}; HX = lambda h: [((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (1, 3, 5)]; COL = np.array([HX(v[0]) for v in PAL.values()]); CLS = np.array([v[1] for v in PAL.values()]); L = []; UVQ = []; reset(); R = np.random.default_rng(4)
def add(o): L.append(o); return o
def B(w, h, d, x, y, z, c='blk', rx=0, ry=0, rz=0, bev=.004, t=(1, 1)): o = add(box(w, h, d, 0, -h / 2, 0, I_[c], bev, 0, 0, 0, t)); xform(o, lambda V: V @ rot(rx, ry, rz).T + [x, y, z]); return o
def tr(o, M_, p): xform(o, lambda V: V @ np.asarray(M_).T + p); return o
def screen(w, h, p, M_, c, bez=.018, keys=True):  # 显示屏：边框、按键、屏面
    n = len(L); add(box(w + bez * 2, h + bez * 2, .03, 0, -h / 2 - bez, 0, I_['blk2'], .005)); V = [(-w / 2, -h / 2, .0165), (w / 2, -h / 2, .0165), (w / 2, h / 2, .0165), (-w / 2, h / 2, .0165)]; o = obj(V, [(0, 1, 2, 3)], I_[c], smooth=False); add(o)
    if keys:
        for i in range(5):
            f = (i - 2) / 5; k = .0095
            for q in ((f * w, h / 2 + bez * .55), (f * w, -h / 2 - bez * .55), (-w / 2 - bez * .55, f * h), (w / 2 + bez * .55, f * h)): add(box(k, k, .008, q[0], q[1] - k / 2, .018, I_['key'], .0015))
    for o in L[n:]: tr(o, M_, p)
def bolts(P, c='mtl', r=.0045):
    for p in P: add(ball(r, *p, I_[c], 8))
# ---- 弓架（前风挡框）：截面为扁矩形，两脚落在舱沿 ----
def arch(z0, W, H, y0, lean, w_, t_, c, n=64, sq=2.06):
    A = np.linspace(-.06, math.pi + .06, n); R_ = []
    for a in A:
        ca, sa = math.cos(a), math.sin(a); r = 1 / (abs(ca) ** sq + max(sa, 0) ** sq + 1e-9) ** (1 / sq); x, y = ca * r * W, sa * r * H; nx, ny = ca / W, sa / H; l = math.hypot(nx, ny); nx, ny = nx / l, ny / l; z = z0 + lean * (y / H) ** 1.2 if y > 0 else z0; Q = [(-t_, -w_), (t_ * .4, -w_), (t_, -w_ * .55), (t_, w_ * .55), (t_ * .4, w_), (-t_, w_)]; R_.append([(x + nx * a_, y0 + y + ny * a_, z + b_) for a_, b_ in Q])
    return add(loft([np.array(r) for r in R_], I_[c]))
arch(-.80, .455, .505, -.30, .34, .021, .013, 'blk'); arch(-.80, .441, .491, -.30, .34, .010, .010, 'rub')
for i in range(17): a = math.pi * (i + .5) / 17; sq = 2.06; r = 1 / (abs(math.cos(a)) ** sq + math.sin(a) ** sq) ** (1 / sq); y = math.sin(a) * r * .505; bolts([(math.cos(a) * r * .445, -.30 + math.sin(a) * r * .494, -.80 + .34 * (y / .505) ** 1.2 + .021)], 'mtl', .0036)
# ---- 遮光罩与主仪表板 ----
def hood():
    R_ = []; S = [(-.80, .30, -.300), (-.74, .325, -.284), (-.64, .345, -.276), (-.565, .352, -.280), (-.545, .350, -.290)]; U = np.linspace(-1, 1, 41)
    for z, w, y in S: R_.append(np.r_[np.c_[U * w, y - np.abs(U) ** 3.2 * .10 + .012 * np.exp(-(U / .28) ** 2), np.full(41, z)], np.c_[U[::-1] * w * .985, y - np.abs(U[::-1]) ** 3.2 * .10 - .016, np.full(41, z + .003)]])
    add(loft(R_, I_['rub']))
hood(); PM = rot(-.24, 0, 0); pc = np.array([0, -.455, -.60])
o = add(box(.70, .36, .03, 0, -.18, -.012, I_['blk'], .012, 0, 0, 0, (1.0, 1.0))); tr(o, PM, pc)
at = lambda x, y, z=.01: pc + PM @ np.array([x, y, z])
screen(.158, .158, at(-.222, .062), PM, 's0'); screen(.158, .158, at(.222, .062), PM, 's1'); screen(.170, .185, at(0, -.052, .02), PM, 's2')
screen(.105, .040, at(0, .110, .022), PM, 's3', .012, False)
for x in np.linspace(-.075, .075, 7): o = add(cyl(.0062, .0056, .012, 0, 0, 0, I_['key'], 12, 'z', .001)); tr(o, PM, at(x, .078, .024))
for sx in (-1, 1):  # 备份仪表与旋钮
    for i, (dx, dy, r) in enumerate(((.325, -.02, .0), (.222, -.075, .030), (.290, -.075, .024), (.158, -.075, .024))):
        if r:
            o = add(cyl(r + .006, r + .005, .014, 0, 0, 0, I_['blk2'], 28, 'z', .001)); tr(o, PM, at(sx * dx, dy, .006)); o = add(cyl(r, r, .002, 0, 0, 0, I_['blk'], 28, 'z')); tr(o, PM, at(sx * dx, dy, .021)); a = R.random() * 6; o = add(box(.003, r * .9, .002, 0, 0, 0, I_['lit'], 0, 0, 0, a)); tr(o, PM, at(sx * dx, dy, .024)); [tr(add(box(.0014, r * .22, .001, 0, r * .74, 0, I_['key2'])), PM @ rot(0, 0, k * math.pi / 6), at(sx * dx, dy, .0235)) for k in range(12)]
    for i in range(9): o = add(cyl(.0055, .005, .013, 0, 0, 0, I_['key' if i % 3 else 'key2'], 10, 'z', .001)); tr(o, PM, at(sx * (.145 + (i % 5) * .042), -.122 - (i // 5) * .026, .006))
    B(.028, .028, .012, *at(sx * .322, .145, .012), 'red' if sx < 0 else 'yel', -.24)
# ---- 风挡前的机头上表面 ----
add(loft([np.array([(math.cos(a) * w, y - .30 + math.sin(a) ** .8 * .30, z) for a in np.linspace(0, math.pi, 25)]) for z, w, y in ((-.72, .46, -.345), (-1.0, .44, -.375), (-1.4, .40, -.435), (-2.0, .335, -.545), (-2.8, .245, -.70), (-3.6, .14, -.88), (-4.1, .05, -1.02))], I_['grey']))
for z, y, w in ((-1.18, -.402, .425), (-1.62, -.474, .377), (-2.3, -.60, .30)): add(tube([(math.cos(a) * w, y - .30 + math.sin(a) ** .8 * .301, z) for a in np.linspace(.25, math.pi - .25, 21)], .0035, 4, I_['blk']))
# ---- 平显：底座、两侧支架、两片斜玻璃 ----
B(.150, .078, .16, 0, -.250, -.660, 'blk', 0, 0, 0, .008, (.86, .9)); B(.120, .020, .10, 0, -.196, -.665, 'blk2', 0, 0, 0, .004)
for sx in (-1, 1):
    add(tube([(sx * .078, -.215, -.60), (sx * .083, -.135, -.655), (sx * .080, -.052, -.735)], .0058, 8, I_['mtl'])); add(tube([(sx * .078, -.215, -.735), (sx * .081, -.130, -.735), (sx * .080, -.052, -.735)], .0050, 8, I_['mtl'])); add(tube([(sx * .083, -.135, -.655), (sx * .081, -.130, -.735)], .004, 6, I_['mtl'])); bolts([(sx * .087, -.135, -.655), (sx * .086, -.205, -.605)], 'mtl', .0055)
add(tube([(-.080, -.052, -.735), (.080, -.052, -.735)], .0042, 8, I_['mtl']))
def glass(P, c='hud'): add(obj(P, [(0, 1, 2, 3)], I_[c], smooth=False))
glass([(-.078, -.205, -.612), (.078, -.205, -.612), (.078, -.056, -.732), (-.078, -.056, -.732)]); n0 = len(L)
# 平显正下方控制面板（UFC）
tr(add(box(.15, .085, .022, 0, -.0425, 0, I_['blk2'], .005)), rot(-.18, 0, 0), np.array([0, -.300, -.545]))
for i in range(12): tr(add(box(.019, .013, .008, (i % 4 - 1.5) * .028, .012 - (i // 4) * .021, .012, I_['key'], .002)), rot(-.18, 0, 0), np.array([0, -.300, -.545]))
# ---- 后视镜 ----
for sx in (-1, 1):
    M_ = rot(-.18, -sx * .50, sx * .05); p = np.array([sx * .292, .128, -.475]); tr(add(box(.122, .062, .020, 0, -.031, 0, I_['blk'], .009)), M_, p); tr(add(obj([(-.054, -.024, .0108), (.054, -.024, .0108), (.054, .024, .0108), (-.054, .024, .0108)], [(0, 1, 2, 3)], I_['mir'], smooth=False)), M_, p); add(tube([(sx * .335, .140, -.480), (sx * .372, .168, -.500)], .007, 8, I_['blk']))
# ---- 舱沿与侧台 ----
for sx in (-1, 1):
    S = [(-1.55, .20, -.56), (-1.25, .315, -.42), (-1.02, .39, -.345), (-.80, .455, -.305), (-.5, .485, -.285), (0, .50, -.275), (.45, .485, -.275)]; add(loft([np.array([(sx * (w - .035), y - .02, z), (sx * (w - .03), y + .012, z), (sx * w, y + .024, z), (sx * (w + .045), y + .010, z), (sx * (w + .06), y - .05, z), (sx * (w - .02), y - .06, z)]) for z, w, y in S], I_['blk'])); add(loft([np.array([(sx * (w - .045), y - .015, z), (sx * (w - .062), y - .10, z), (sx * (w - .09), y - .24, z), (sx * (w - .03), y - .24, z), (sx * (w - .015), y - .03, z)]) for z, w, y in S[1:]], I_['grn']))
    bolts([(sx * (.47 + .02 * math.sin(i)), -.262 + .002, -.72 + i * .085) for i in range(0)]); [bolts([(sx * (np.interp(z, [s[0] for s in S], [s[1] for s in S]) + .012), np.interp(z, [s[0] for s in S], [s[2] for s in S]) + .023, z)], 'mtl', .0042) for z in np.arange(-.76, .3, .075)]
    B(.20, .05, .66, sx * .345, -.495, -.12, 'blk2', 0, 0, 0, .008); 
    for i in range(24): c = ('key', 'key2', 'key', 'key', 'red', 'key', 'yel')[R.integers(7)]; B(.012, .016, .012, sx * (.29 + (i % 4) * .036), -.462, -.38 + (i // 4) * .085, c, 0, 0, 0, .002)
    for i in range(5): B(.15, .004, .003, sx * .345, -.468, -.42 + i * .13, 'key', bev=0)
    B(.035, .10, .012, sx * .425, -.36, -.42, 'blk2', 0, sx * .4, 0, .004); add(tube([(sx * .43, -.31, -.30), (sx * .435, -.30, .10)], .009, 8, I_['mtl']))
# 油门与操纵杆
B(.052, .11, .072, -.335, -.415, -.16, 'blk', .15, 0, 0, .014); B(.028, .02, .016, -.335, -.375, -.198, 'red', 0, 0, 0, .004); add(tube([(.335, -.48, -.14), (.332, -.40, -.155), (.328, -.35, -.165)], [.017, .015, .018], 10, I_['blk'])); B(.042, .034, .044, .328, -.338, -.168, 'blk', .2, 0, 0, .010); B(.012, .012, .01, .322, -.322, -.186, 'red', 0, 0, 0, .003)
o = join(L); T_, N, mi, lo, V = corner_normals(o, 38); ao = vertex_ao(o, 128, .22); P = V[T_]; U = np.zeros((len(T_), 3, 2))
for k in ('s0', 's1', 's2', 's3', 's4', 'mir', 'hud'):  # 屏幕坐标
    q = np.flatnonzero(mi == I_[k])
    if not len(q): continue
    p = P[q]
    for side in ((-1, 1) if k == 'mir' else (0,)):
        s = np.flatnonzero(p[:, :, 0].mean(1) * side >= 0) if side else np.arange(len(q)); r = p[s].reshape(-1, 3); y = r[:, 1]; x = r[:, 0]; U[q[s]] = np.stack([(x - x.min()) / np.ptp(x), (y - y.min()) / np.ptp(y)], -1).reshape(-1, 3, 2)
C = np.sqrt(np.repeat(COL[mi][:, None], 3, 1)); base = dict(P=P, N=N, U=U, K=np.repeat(CLS[mi][:, None], 3, 1), O=ao[lo], C=C); g = CLS[mi] == 9; f = lambda m: {k: v[m] for k, v in base.items()}
pack({'a': f(~g), 'glass': f(g)}, os.path.join(OUT, 'props', 'cockpit.bin'))
# 预览图
if os.environ.get('PREVIEW'):
    s = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; look(cam, (0, 0, 0), (0, -.13, -1), 78); cam.data.clip_start = .01; s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .7, 1, 1); s.render.resolution_x, s.render.resolution_y = 1200, 700
    for k, m in zip(PAL, o.data.materials):
        m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF'); 
        if b: b.inputs['Base Color'].default_value = (*HX(PAL[k][0]), 1); b.inputs['Roughness'].default_value = .5
    l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = 4; look(l, (1, 2, -1), (0, 0, 0)); s.collection.objects.link(l); s.cycles.samples = 48; s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'JPEG'; s.render.filepath = os.path.join(TMP, 'cockpit.jpg'); bpy.ops.render.render(write_still=True)
