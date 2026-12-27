# 战机：由外形数据生成高精度模型，烘焙蒙皮（凹槽 / 遮蔽 / 磨损 / 色差），导出 .bin 与 .webp
# 用法 blender -b --factory-startup -P art/planes.py -- 外形.json 机体id [贴图边长]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
ID = args()[1]
if ID == 'stores':  # 飞行中的导弹与炸弹，单独一个文件
    reset(); out = {}
    for name, t in (('aim9', 'aim9'), ('amraam', 'amraam'), ('agm', 'agm'), ('bomb', 'bomb'), ('sam', 'sam')): o = tri(missile(0, 0, 0, t)); ao = vertex_ao(o, 64, .4); T, N, mi, lo, V = corner_normals(o, 40); out[name] = dict(P=V[T], N=N, U=np.zeros((len(T), 3, 2)), K=np.repeat(mi[:, None], 3, 1), O=ao[lo])
    pack(out, os.path.join(OUT, 'planes', 'stores.bin')); sys.exit(0)
FR = json.load(open(args()[0], encoding='utf8')); SIZE = int(args()[2]) if len(args()) > 2 else 2048; f = FR[ID]; BIG = ID in ('bomber', 'cargo'); STL = ID in ('f22a', 'f35b', 'su57', 'j20', 'bomber'); reset()
S0 = np.array(f['fus'], float)
def prof(z): return pchip(S0[:, 0], S0[:, 1:], np.atleast_1d(np.asarray(z, float)))  # y w t b nt nb
def top(z): q = prof(z); return q[:, 0] + q[:, 2]
def rake(n):
    ky, kx = n.get('rk', [0, 0]); a = n['s'][0][0]; return lambda z: (lambda px, py: (ky * py + kx * px * (0 if n.get('one') else 1)) * min(1, max(0, 1 - (z - a) / 1.6))) if n.get('in') and z - a < 1.6 else None
def nac(n, k=1, z0=0, z1=None, kind=0, add=0):
    S = np.array(n['s'], float); z = np.unique(np.r_[np.arange(S[0, 0], S[-1, 0], .1), S[:, 0]]); z = z if z1 is None else z[z <= S[0, 0] + z1]; Q = pchip(S[:, 0], S[:, 1:], z); rk = rake(n); R = []
    if z0: q = Q[0]; R.append(sring(z[0] - z0, q[0], q[1], q[2] * k - add, q[3] * k - add, q[4] * k - add, q[5], q[5], 64, rk(z[0])))
    for a, q in zip(z, Q): u = 1 if z1 is None else 1 - .22 * ss(0, 1, (a - z[0]) / z1); R.append(sring(a, q[0], q[1], (q[2] * k - add) * u, (q[3] * k - add) * u, (q[4] * k - add) * u, q[5], q[5], 64, rk(a)))
    return loft(R, kind, name='nac')
# ---------- 机身：体素融合后把远离接缝的点贴回原曲面 ----------
fus = body(f['fus'], 96, .1); src = [fus]
for n in f['nac']: a = nac(n); src.append(a); src += [] if n.get('one') else [mirror(a)]
for b in f.get('boom', []):
    r = b['r']; o = loft([sring(z, b['x'], b['y'], q, q, q, 2.4, 2.4, 32) for z, q in ((b['z0'], .02), (b['z0'] + r, r * .75), (b['z0'] + r * 2.4, r), (b['z1'] - r * 3, r), (b['z1'], r * .35))]); src.append(o); src += [mirror(o)] if b['x'] else []
hang = [o for o in src]; trees = [bvh(o) for o in src]; vox = .07 if BIG else .032; blend = join([copy(o) for o in src], 'blend'); mod(blend, 'REMESH', mode='VOXEL', voxel_size=vox, use_smooth_shade=True); V = verts(blend).astype(np.float64); dist = np.full((len(V), len(trees)), 9.); near = np.zeros((len(V), len(trees), 3)); R = .16 if not BIG else .4
for j, t in enumerate(trees):
    for i, v in enumerate(V):
        p, _, _, d = t.find_nearest(v.tolist(), R * 2)
        if p is not None: dist[i, j] = d; near[i, j] = p
o2 = np.sort(dist, 1); first = dist.argmin(1); sec = o2[:, 1] if dist.shape[1] > 1 else np.full(len(V), 9.); w = 1 - ss(R * .35, R, sec); g = blend.vertex_groups.new(name='w')
for q in range(1, 21): g.add(np.flatnonzero((w > (q - 1) / 20) & (w <= q / 20)).tolist(), q / 20, 'REPLACE')
snap = near[np.arange(len(V)), first]; ok = o2[:, 0] < vox * 1.6; V[ok] = snap[ok]; setv(blend, V); mod(blend, 'SMOOTH', factor=.5, iterations=26, vertex_group='w'); mod(blend, 'SMOOTH', factor=.5, iterations=2); log('融合', len(V))
for o in src[1:]: kill(o)
hi = copy(blend); hi.name = 'hi'; decimate(blend, 70000)
# ---------- 进气道、座舱 ----------
def right_only(o): return o
c = f['can']; cz = lambda t: c['z0'] + (c['z1'] - c['z0']) * t; cs = lambda t: np.sin(np.pi * np.minimum(1, np.asarray(t, float) ** .8)) ** .62; cyb = lambda z: float(np.minimum(top(z), c['y'] + 9)[0]) - .1
def can(t, grow=0): s = float(cs(max(t, 1e-4))); return cz(t), cyb(cz(t)), max(.02, c['w'] * s + grow), max(.02, c['h'] * s * (1 - .25 * t) + grow)
for n in f['nac']:
    if not n.get('in'): continue
    dk = nac(n, 1, .9, 3.0 if BIG else 2.4, K['dark'], .055 if not BIG else .09); cut(dk, fus, keep=True); cut(blend, dk)
kill(fus)
if not BIG:
    R = [(lambda q: sring(q[0], 0, q[1], q[2] * .84, .7, .5 * min(1, (t - .06) * 7, (.9 - t) * 7), 2.6, 4, 40))(can(t)) for t in np.linspace(.09, .87, 22)]; cut(blend, loft(R, K['pit']))
mod(blend, 'WELD', merge_threshold=.0015); log('开口完成', ntri(blend))
center, side, moving = [], [], []
# ---------- 尾喷口 ----------
def nozzle(n):
    x, y, z, r, l = n['x'], n['y'], n['z'], n['r'], n['l']; fl = n.get('flat'); hot, dk = K['hot'], K['dark']; L = []
    if fl:  # 二元喷口：上下楔形板 + 侧壁
        w, h = r * 1.12, r * fl
        for s in (1, -1):
            V = []; 
            for q, (hh, th) in ((-.35, (h * 1.02, .05)), (.35, (h * .95, .06)), (l * .75, (h * .52, .05)), (l, (h * .3, .015))):
                for sx in (-1, 1): V += [[x + sx * w, y + s * hh, z + q], [x + sx * w, y + s * (hh - th), z + q]]
            F = []; 
            for i in range(3): a = i * 4; b = a + 4; F += [(a, a + 2, b + 2, b), (a + 1, b + 1, b + 3, a + 3), (a, b, b + 1, a + 1), (a + 2, a + 3, b + 3, b + 2)]
            F += [(0, 1, 3, 2), (12, 14, 15, 13)]; L.append(bevel(fix(obj(V, F, hot, 'plate')), .012, 1))
            for i in range(1, 6): L.append(box(.018, .02, l * .62, x - w + 2 * w * i / 6, y + s * (h * .74) - .01, z + l * .52, dk, rx=s * .28))
        for sx in (-1, 1): V = [[x + sx * w, y + b, z + a] for a, b in ((-.35, h), (-.35, -h), (l * .66, -h * .55), (l * .9, 0), (l * .66, h * .55))]; V += [[v[0] + sx * .05, v[1], v[2]] for v in V]; L.append(fix(obj(V, [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)] + [(i, i + 5, (i + 1) % 5 + 5, (i + 1) % 5) for i in range(5)], hot, 'wall')))
        R = [sring(z + q, x, y, w * k, h * k, h * k, 6, 6, 40) for q, k in ((.5, .9), (.2, .92), (-.9, .8), (-1.1, .3))]; L.append(loft(R, dk, (False, True)))
        return join(L)
    if n.get('cold'):  # 涡扇：外罩 + 中心锥
        L.append(loft([sring(z + q, x, y, r * k, r * k * (fl or 1), r * k * (fl or 1), 2, 2, 48) for q, k in ((-.1, 1.04), (l * .6, 1), (l, .93), (l * .98, .87), (l * .3, .84), (-.5, .8), (-.52, .1))], [hot] * 1 + [hot] * 1 if 0 else dk, (False, True))); L.append(loft([sring(z + q, x, y, r * k, r * k, r * k, 2, 2, 32) for q, k in ((-.5, .5), (l * .6, .44), (l * 1.5, .1))], hot)); return join(L)
    m = 18; seg = m * 8; a = np.arange(seg) / seg * 2 * np.pi; u = np.arange(seg) % 8 / 8; gap = np.where(np.arange(seg) % 8 == 0, 1., 0.); arch = np.sin(u * np.pi) * .022
    def rr(q, k, gr, ar=1): R_ = r * (k + arch * ar - gap * gr); return np.c_[x + np.cos(a) * R_, y + np.sin(a) * R_, a * 0 + z + q * l]
    Ro = [rr(-.12, 1.03, 0, 0), rr(.06, 1.05, 0, 0), rr(.1, 1.06, .012, .2), rr(.14, 1.02, .03), rr(.45, 1.0, .035), rr(.75, .92, .035), rr(.97, .835, .03), rr(1.0, .815, .03), rr(1.0, .785, .02, .3), rr(.8, .8, .03, .5), rr(.5, .84, .03, .5), rr(.3, .8, .01, 0)]; n0 = 8; N_ = seg; V = np.concatenate(Ro); F, kd = [], []
    for i in range(len(Ro) - 1):
        for j in range(N_): k_ = (j + 1) % N_; F.append((i * N_ + j, i * N_ + k_, (i + 1) * N_ + k_, (i + 1) * N_ + j)); kd.append(hot if i < n0 else dk)
    L.append(obj(V, F, kd, 'petals')); b = bmesh.new(); b.from_mesh(L[0].data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(L[0].data); b.free(); inn = loft([np.c_[x + np.cos(a) * r * k, y + np.sin(a) * r * k, a * 0 + z + q * l] for q, k in ((.32, .8), (.1, .78), (-.3, .8), (-.9, .8), (-.92, .02))], dk, (False, False)); inn.data.flip_normals(); L.append(inn)
    for k in (.62, .4, .2): t = np.linspace(0, 2 * np.pi, 33)[:-1]; L.append(loft([np.c_[x + np.cos(t) * r * q, y + np.sin(t) * r * q, t * 0 + z - .78 * l + h] for q, h in ((k, 0), (k + .05, .05), (k + .1, 0))], hot, (False, False)))
    ring = loft([np.c_[x + np.cos(a) * r * k, y + np.sin(a) * r * k, a * 0 + z + q * l] for q, k in ((-.2, 1.0), (-.18, 1.06), (-.02, 1.07), (0, 1.02))], K['metal'], (False, False)); L.append(ring); return join(L)
for n in f['noz']: (side if n['x'] else center).append(nozzle(n))
# ---------- 座舱罩与舱内 ----------
def strip(ts, angs, w_, off=.016, kind=0):  # 贴着座舱罩的框条；ts 为常数时沿角度方向，反之沿纵向
    P, Q = [], []
    for t, a in zip(ts, angs):
        for e, lst in ((0, P), (1, Q)):
            dt = w_ / (c['z1'] - c['z0']) if np.ptp(ts) < 1e-6 else 0; da = 0 if dt else w_ / max(.1, can(t)[2]); g_ = []
            for sgn in (-1, 1): z_, y_, w0, h0 = can(t + sgn * dt / 2, off if e else -.01); aa = a + sgn * da / 2; g_.append([w0 * math.cos(aa), y_ + h0 * math.sin(aa), z_])
            lst.append(g_)
    R = [np.array([q[0], q[1], p[1], p[0]]) for p, q in zip(P, Q)]; return loft(R, kind)
ts = np.linspace(0, 1, 34); G_ = [];
for t in ts: z_, y_, w0, h0 = can(t); G_.append(sring(z_, 0, y_, w0, h0, .12 * float(cs(max(t, 1e-4))) + .01, 2, 2, 56))
glass = loft(G_, K['glass'], name='glass'); two = c['z1'] - c['z0'] > 4.4; bow = {'f22a': None, 'f35b': .62, 'su57': .3, 'j20': .3, 'bomber': None, 'cargo': None}.get(ID, .29); A = np.linspace(.0, np.pi, 40); ms = K['metal']
if bow: center.append(strip(np.full(40, bow), A, .055))
if two: center.append(strip(np.full(40, .66), A, .05))
if not BIG:
    side.append(strip(np.linspace(.03, .97, 60), np.full(60, .13), .07, .02)); center.append(strip(np.full(40, .9), A, .05))
    for pz in ([.31, .6] if two else [.36]):
        z = cz(pz); y = cyb(z); P = [ball(.158, 0, y + .37, z, K['helmet'], 28, 1.05)]; P.append(loft([sring(z - .165 + q, 0, y + .37, r_, r_ * .62, r_ * .5, 2, 2, 24) for q, r_ in ((0, .02), (.02, .08), (.06, .125), (.12, .152))], K['dark'])); P.append(box(.13, .12, .1, 0, y + .2, z - .15, K['dark'], .03)); P += [box(.44, .5, .26, 0, y - .28, z + .0, K['pit'], .09), box(.4, .86, .13, 0, y - .3, z + .25, K['dark'], .04, rx=-.24), box(.26, .22, .12, 0, y + .32, z + .33, K['pit'], .035, rx=-.2), box(.62, .3, .16, 0, y - .02, z - .72, K['dark'], .07), box(.3, .1, .3, 0, y + .22, z - .78, K['dark'], .04)]; P += [tube([[sx * .23, y + .1, z], [sx * .3, y - .1, z - .2], [sx * .14, y - .12, z - .5]], [.07, .06, .05], 8, K['pit']) for sx in (1, -1)]; center += P
# ---------- 挂架与导弹 ----------
LOAD = {'fa18f': ['tank', 'amraam', 'amraam'], 'f15ex': ['tank', 'amraam', 'amraam'], 'su35': ['amraam', 'amraam', 'aim9'], 'rafale': ['tank', 'amraam'], 'typhoon': ['tank', 'amraam'], 'a10c': ['bomb', 'bomb', 'aim9', 'bomb']}.get(ID, []); wg = [w for w in f['wing'] if w['s'][-1][0] > 2]
for (x, y, z), t in zip(f.get('hp', []), LOAD):
    dy = .62 if t == 'tank' else .46; L = [wing({'x': x, 'y': y + .06, 'a': -90, 's': [[0, z - 1.0, z + 1.05, .075], [.12, z - .95, z + 1.0, .075], [.3, z - .62, z + .95, .075]]}, 0, 12, 1, .01), box(.1, .07, 1.9 if t != 'aim9' else 2.2, x, y - .3, z + .1, ms, .015), missile(x, y - dy - (.06 if t == 'tank' else 0), z + .1, t)]; side.append(join(L))
if f.get('tip'): x, y, z = f['tip']; side += [box(.1, .1, 2.5, x - .05, y - .05, z - .2, 0, .03), missile(x + .12, y, z - .45, 'aim9')]
# ---------- 天线、空速管、航行灯 ----------
z0 = S0[0, 0]; yT = lambda z: float(top(z)[0]); yB = lambda z: float((lambda q: q[0, 0] - q[0, 3])(prof(z)))
blade = lambda x, y, z, h, l, dn=0: wing({'x': x, 'y': y, 'a': -90 if dn else 90, 's': [[-.05, z - l * .5, z + l * .5, .12], [h, z - l * .05, z + l * .52, .1]]}, 0, 8, 1, .008)
if not BIG:
    zc = c['z1']; center += [blade(0, yT(zc + 1.1), zc + 1.1, .2, .3), blade(0, yB(c['z0'] + 1), c['z0'] + 1, .16, .26, 1)]
    if not STL: center += [blade(0, yT(zc + 3), zc + 3, .16, .24), blade(0, yB(-1.5), -1.5, .2, .3, 1), blade(0, yT(z0 + 1.5), z0 + 1.5, .07, .12)]; side += [tube([[float(prof(z0 + 1.6)[0, 1]) * .92, prof(z0 + 1.6)[0, 0] - .1, z0 + 1.6], [float(prof(z0 + 1.6)[0, 1]) + .1, prof(z0 + 1.6)[0, 0] - .12, z0 + 1.5], [float(prof(z0 + 1.6)[0, 1]) + .12, prof(z0 + 1.6)[0, 0] - .12, z0 + 1.15]], [.02, .016, .008], 7)]
    if ID in ('su35', 'su57', 'j20', 'rafale', 'typhoon', 'f15ex'): center.append(tube([[0, S0[0, 1], z0 + .15], [0, S0[0, 1], z0 - .3], [0, S0[0, 1], z0 - .75]], [.035, .02, .008], 8))
    if ID == 'rafale': center.append(tube([[.0, yT(-6.3) - .05, -6.2], [.0, yT(-6.3) + .16, -6.7], [0, yT(-6.3) + .2, -7.5]], [.05, .045, .03], 8, 0))
    if ID == 'a10c': center += [tube([[sx * .04, S0[0, 1] - .24 + sy * .04, -8.3], [sx * .04, S0[0, 1] - .24 + sy * .04, -9.1]], .022, 7) for sx, sy in ((1, 0), (-1, 0), (0, 1), (0, -1))] + [cyl(.13, .12, .7, 0, S0[0, 1] - .24, -8.75, ms, 16, 'z')]
for w_ in wg[-1:]: e = w_['s'][-1]; a = w_['a'] * D; side.append(ball(.05 if not BIG else .16, w_['x'] + (e[0] + .02) * math.cos(a), w_['y'] + (e[0] + .02) * math.sin(a), e[1] + (e[2] - e[1]) * .3, K['lamp'], 10))
fv = [w_ for w_ in f['fin'] if w_['a'] > 0]
if fv and not BIG:
    w_ = fv[0]; e = w_['s'][-1]; b = w_['s'][0]; a = w_['a'] * D; at = lambda d, t, o: (lambda le, te, th: [w_['x'] + d * math.cos(a) + math.sin(a) * (th * (te - le) * .45 + o), w_['y'] + d * math.sin(a) - math.cos(a) * (th * (te - le) * .45 + o), le + (te - le) * t])(*[b[i] + (e[i] - b[i]) * d / e[0] for i in (1, 2, 3)]); q0, q1 = at(e[0] * .62, .3, .0), at(e[0] * .62, .62, .0); side.append(tube([q0, q1], .022, 6, K['strip'])); zs = c['z0'] + 1.1; pr = prof(zs)[0]; side.append(tube([[pr[1] * .985, pr[0] - .02, zs - .3], [prof(zs + .3)[0, 1] * .985, prof(zs + .3)[0, 0] - .02, zs + .3]], .022, 6, K['strip'])); side.append(ball(.035, w_['x'] + e[0] * .97 * math.cos(a), w_['y'] + e[0] * .97 * math.sin(a), e[2] + .0, K['lamp'], 8))
# ---------- 翼面与舵面；删掉埋在机身里的面 ----------
def tag(o, pid): a = o.data.attributes.new('pid', 'INT', 'FACE'); a.data.foreach_set('value', np.full(len(o.data.polygons), pid, np.int32)); return o
def trim(o, t, deep=.07):
    m = o.data; V = verts(o); ins = np.zeros(len(V), bool); X = Vector((.13, .97, .2)).normalized()
    for i, v in enumerate(V):
        p, _, _, d = t.find_nearest(v.tolist())
        if d < deep: continue
        n, q = 0, Vector(v.tolist())
        while n < 40:
            h = t.ray_cast(q, X)
            if h[0] is None: break
            n += 1; q = h[0] + X * 1e-3
        ins[i] = n % 2 == 1
    b = bmesh.new(); b.from_mesh(m); b.verts.ensure_lookup_table(); bmesh.ops.delete(b, geom=[x for x in b.faces if all(ins[v.index] for v in x.verts)], context='FACES'); b.to_mesh(m); b.free(); return o
ht = bvh(hi); surf = []; W = []  # W: 部件号 → 翼面参数
fold = 40 if BIG else 22
for lst, mv_ in ((f['wing'] + f['fin'], 0), (f['mv'], 1)):
    for w_ in lst: pid = len(W) + 1; o = wing(w_, 0, fold, 5, .06 if BIG else .03); o = trim(o, ht) if not mv_ else o; ctr = w_['x'] == 0 and abs(w_['a']) == 90; W.append({**w_, 'mv': mv_, 'ctr': ctr}); tag(o, pid); (surf if not mv_ else moving).append(half(o) if w_['x'] == 0 and not ctr else (half(o) if ctr else o))
tag(blend, 0); [tag(o, 0) for o in center + side]; half(blend); log('部件完成')
det = [half(o) if o in center else o for o in center + side]; nb = ntri(blend); low = decimate(copy(blend), 15000 if BIG else 13000); lod_src = copy(blend)
# ---------- 展开 UV ----------
allp = [low] + surf + moving + det
for o in allp: tri(o)
hiN = [blend] + [copy(o) for o in surf + moving + det]; L0 = join([low] + surf + moving + det, 'plane'); m = L0.data; log('合并', ntri(L0)); uv = m.uv_layers.new(name='uv') if not m.uv_layers else m.uv_layers[0]; m.uv_layers.active = uv
np_ = len(m.polygons); pid = np.empty(np_, np.int32); m.attributes['pid'].data.foreach_get('value', pid); mi = np.empty(np_, np.int32); m.polygons.foreach_get('material_index', mi); LV = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', LV); VV = verts(L0); LP = VV[LV]; lt = np.empty(np_, np.int32); m.polygons.foreach_get('loop_total', lt); lpid = np.repeat(pid, lt); lmi = np.repeat(mi, lt); fn = np.empty(np_ * 3, np.float32); m.polygons.foreach_get('normal', fn); lfn = np.repeat(fn.reshape(-1, 3), lt, 0); UV = np.zeros((len(m.loops), 2), np.float32)
def wuv(P, w_): a = w_['a'] * D; dx, dy = P[..., 0] - w_['x'], P[..., 1] - w_['y']; return dx * math.cos(a) + dy * math.sin(a), -dx * math.sin(a) + dy * math.cos(a)  # 展向距离、法向距离
bpy.context.view_layer.objects.active = L0; sel = lambda mask: m.polygons.foreach_set('select', mask); m.uv_layers.active = uv
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT'); sel((mi == 0) & (pid == 0)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.002, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT'); m.uv_layers[0].data.foreach_get('uv', (tmp := np.empty(len(m.loops) * 2, np.float32))); UV = tmp.reshape(-1, 2)
off = 2.0
for i, w_ in enumerate(W):
    q = (lpid == i + 1) & (lmi == 0); d, h = wuv(LP, w_); a = w_['a'] * D; nn = -lfn[:, 0] * math.sin(a) + lfn[:, 1] * math.cos(a)
    for s in (1, -1): e = q & ((nn >= 0) == (s > 0)); UV[e] = np.c_[d[e] * .05 + off, LP[e, 2] * .05 * s + 5]; off += 2
m.uv_layers[0].data.foreach_set('uv', UV.ravel()); 
def islands(U):  # 每个面所属的 UV 岛
    key = np.unique(np.c_[LV.astype(np.int64), np.round(U * 1e5).astype(np.int64)], axis=0, return_inverse=True)[1].ravel(); fi = np.repeat(np.arange(np_), lt); lab = np.arange(np_)
    while 1:
        kv = np.full(key.max() + 1, np_); np.minimum.at(kv, key, lab[fi]); nl = np.full(np_, np_); np.minimum.at(nl, fi, kv[key]); nl = np.minimum(nl, lab)
        if (nl == lab).all(): return np.unique(lab, return_inverse=True)[1].ravel()
        lab = nl[nl]
isl = islands(UV); ar = np.empty(np_, np.float32); m.polygons.foreach_get('area', ar); ia = np.bincount(isl, ar * (mi == 0)); small = (mi == 0) & (ia[isl] < (.35 if BIG else .045)); log(f'UV 岛 {len(np.unique(isl[mi == 0]))}，改为逐点着色 {small.sum()} 面 {ar[small].sum():.1f} m²'); mi[small] = K['plain']; m.polygons.foreach_set('material_index', mi); lmi = np.repeat(mi, lt); q = lmi == 0; UV[~q] = 0
def pack_uv():  # 位图排布：按面积从大到小，逐个找最低的空位
    fi = np.repeat(np.arange(np_), lt); ids = [i for i in np.argsort(-ia) if (mi[isl == i] == 0).any()]; kb = None; IS = []
    for i in ids:
        l_ = np.flatnonzero((isl[fi] == i) & q); u = UV[l_]; p3 = LP[l_].reshape(-1, 3, 3); u3 = u.reshape(-1, 3, 2); k = math.sqrt(np.linalg.norm(np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]), axis=1).sum() / max(1e-9, np.abs(np.cross(u3[:, 1] - u3[:, 0], u3[:, 2] - u3[:, 0])).sum())); ext = np.linalg.norm(np.ptp(p3.reshape(-1, 3), axis=0))
        if np.ptp(u * k, axis=0).max() > ext * 1.6:  # 展开退化成一条线：沿平均法线平面投影
            nn = np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]); nn = nn * np.where((nn @ nn[np.linalg.norm(nn, axis=1).argmax()]) < 0, -1, 1)[:, None]; nn = nn.sum(0); nn /= np.linalg.norm(nn) + 1e-9; t1_ = np.cross(nn, [0, 0, 1.] if abs(nn[2]) < .8 else [0, 1., 0]); t1_ /= np.linalg.norm(t1_); u = np.c_[LP[l_] @ t1_, LP[l_] @ np.cross(nn, t1_)]; k = 1.
        bd = pid[isl == i][0] == 0; kb = kb or (k if bd else None); u = u * (min(k, kb * 1.6) if bd else k); bb = None
        for t in np.linspace(0, np.pi / 2, 31)[:-1]:
            c_, s_ = math.cos(t), math.sin(t); v = u @ np.array([[c_, -s_], [s_, c_]]).T; w = np.ptp(v, 0)
            if bb is None or w[0] * w[1] < bb[0] - 1e-6: bb = (w[0] * w[1], v)
        v = bb[1]; v = v - v.min(0); v = v[:, ::-1] if np.ptp(v[:, 0]) < np.ptp(v[:, 1]) else v; IS.append((l_, v))
    tot = sum(ar[(isl == i) & (mi == 0)].sum() for i in ids); G = 512
    def rast(v, sc, fl):  # 栅格化（含边距）
        v = v * sc * G; v = np.c_[v[:, 0].max() - v[:, 0], v[:, 1]] if fl & 1 else v; v = np.c_[v[:, 0], v[:, 1].max() - v[:, 1]] if fl & 2 else v; w = np.ceil(v.max(0)).astype(int) + 3; M = np.zeros((w[1], w[0]), bool)
        for t in (v + 1.5).reshape(-1, 3, 2):
            lo = np.maximum(np.floor(t.min(0) - 1).astype(int), 0); hi_ = np.minimum(np.ceil(t.max(0) + 1).astype(int), [w[0], w[1]]); X, Y = np.meshgrid(np.arange(lo[0], hi_[0]) + .5, np.arange(lo[1], hi_[1]) + .5); ins = np.ones(X.shape, bool); ar_ = np.cross(t[1] - t[0], t[2] - t[0])
            if abs(ar_) < 1e-9: continue
            for i in range(3): a_, b_ = t[i], t[(i + 1) % 3]; e = b_ - a_; ins &= ((e[0] * (Y - a_[1]) - e[1] * (X - a_[0])) * np.sign(ar_) / max(np.hypot(*e), 1e-9)) > -1.15
            M[lo[1]:hi_[1], lo[0]:hi_[0]] |= ins
        return M
    def attempt(sc):
        occ = np.zeros((G, G), np.float32); F_ = np.fft; res = []
        for l_, v in IS:
            fo = F_.rfft2(occ); ch = None
            for r_ in range(2):
                vv = v[:, ::-1] if r_ else v
                if r_: vv = np.c_[vv[:, 0].max() - vv[:, 0], vv[:, 1]]
                for fl in (0, 3):
                    M = rast(vv, sc, fl); h_, w_ = M.shape
                    if h_ > G or w_ > G: continue
                    C_ = F_.irfft2(fo * np.conj(F_.rfft2(M.astype(np.float32), (G, G))), (G, G))[:G - h_ + 1, :G - w_ + 1] < .5
                    if not C_.any(): continue
                    yy, xx = np.nonzero(C_); s_ = np.maximum(yy + h_, xx + w_) * 1000 + yy + xx; j = s_.argmin()
                    if ch is None or s_[j] < ch[0]: ch = (s_[j], xx[j], yy[j], M, vv, fl)
            if ch is None: return None
            _, x_, y_, M, vv, fl = ch; occ[y_:y_ + M.shape[0], x_:x_ + M.shape[1]] += M; a_ = vv * sc * G; a_ = np.c_[a_[:, 0].max() - a_[:, 0], a_[:, 1]] if fl & 1 else a_; a_ = np.c_[a_[:, 0], a_[:, 1].max() - a_[:, 1]] if fl & 2 else a_; res.append((l_, (a_ + 1.5 + [x_, y_]) / G))
        return res
    for u in (.74, .66, .58, .5, .42, .34, .26, .18, .1) if not os.environ.get('DBG') else (.01,):
        r_ = attempt(math.sqrt(u / tot))
        if r_:
            for l_, v in r_: UV[l_] = v
            return
    for (l_, v), i in list(zip(IS, ids))[:12]: log('岛', i, 'pid', pid[isl == i][0], '面积', round(float(ia[i]), 2), '尺寸', np.ptp(v, 0).round(2), '面', len(l_) // 3)
    raise Exception(f'UV 排布失败 总面积 {tot:.0f}')
pack_uv(); m.uv_layers[0].data.foreach_set('uv', UV.astype(np.float32).ravel()); q = lmi == 0; tri_uv = UV[q].reshape(-1, 3, 2); auv = np.abs(np.cross(tri_uv[:, 1] - tri_uv[:, 0], tri_uv[:, 2] - tri_uv[:, 0])).sum() / 2; tp = LP[q].reshape(-1, 3, 3); am = np.linalg.norm(np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0]), axis=1).sum() / 2; texm = SIZE * math.sqrt(auv / am); log(f'UV 利用率 {auv:.0%}，每米 {texm:.0f} 像素，半机面积 {am:.0f} m²')
# ---------- 烘焙位置、法线、部件号、遮蔽 ----------
other = mirror(L0); ca = m.color_attributes.new('pc', 'FLOAT_COLOR', 'CORNER'); ca.data.foreach_set('color', np.c_[lpid / 64, lpid * 0, lpid * 0, lpid * 0 + 1].astype(np.float32).ravel())
hide = [o for o in bpy.data.objects if o not in (L0, other)]
for o in hide: o.hide_render = True
only = copy(L0); b = bmesh.new(); b.from_mesh(only.data); bmesh.ops.delete(b, geom=[x for x in b.faces if x.material_index != 0], context='FACES'); b.to_mesh(only.data); b.free(); rest = copy(L0); b = bmesh.new(); b.from_mesh(rest.data); bmesh.ops.delete(b, geom=[x for x in b.faces if x.material_index == 0], context='FACES'); b.to_mesh(rest.data); b.free(); L0.hide_render = True
P = bake(only, SIZE, src='pos')[..., :3]; Nn = bake(only, SIZE, src='nor')[..., :3]; PI = np.round(bake(only, SIZE, src='pc')[..., 0] * 64).astype(np.int32); AO = bake(only, SIZE, 'AO', samples=96, dist=3.2 if BIG else 1.5)[..., 0]; ln = np.linalg.norm(Nn, axis=2, keepdims=True); mask = ln[..., 0] > .1; Nn = Nn / np.maximum(ln, 1e-6); log('烘焙完成', f'{mask.mean():.0%}')
rest.hide_render = False; only.hide_render = False; vao_s = vertex_ao(L0, 48, 1.5) if False else None; kill(rest); kill(only); L0.hide_render = False; vao = vertex_ao(L0, 48, 1.2); 
# ---------- 蒙皮：面板布局在展开的参数平面里生成，按像素解析计算接缝 ----------
rg_ = np.random.default_rng(sum(map(ord, ID)) * 7); H = np.zeros_like(AO); TN = np.zeros_like(AO); WR = np.zeros_like(AO); tria = lambda x: np.abs((x % 1) - .5) * 4 - 1
def paint(sel_, p, q, met, p0, p1, cells, hat, zig=None):  # p 沿主轴（米），q 0..1，met 该处 q 方向的米数
    C = np.array(cells, np.float32); hr, wr = 1400, max(64, int((p1 - p0) * 90)); idm = np.zeros((hr, wr), np.int32); X = lambda v: int(np.clip(round((v - p0) / (p1 - p0) * wr), 0, wr)); Y = lambda v: int(np.clip(round(v * hr), 0, hr)); pz = p + (zig if zig is not None else 0)
    for i, (a, b_, c_, d_, *_) in enumerate(cells): idm[Y(c_):Y(d_), X(a):X(b_)] = i
    ii = idm[np.clip((q * hr).astype(int), 0, hr - 1), np.clip(((pz - p0) / (p1 - p0) * wr).astype(int), 0, wr - 1)]; c_ = C[ii]; dp = np.minimum(np.abs(pz - c_[:, 0]), np.abs(c_[:, 1] - pz)); dq = np.minimum(np.abs(q - c_[:, 2]), np.abs(c_[:, 3] - q)) * met; d = np.minimum(dp, dq); al = np.where(dp < dq, q * met, pz); lw = .0075 if not BIG else .018; gr = np.exp(-(d / lw) ** 2); rn = rg_.random(len(cells))[ii]; h = -gr * .8; t = (rn - .5) * .55; w = -np.exp(-(d / .045) ** 2) * .22
    if not STL: rv = np.exp(-(((d - .022) / .0045) ** 2 + (((al / .042) % 1 - .5) * .042 / .0045) ** 2)); h -= rv * .32; w += rv * .12
    else: tape = ss(.05, .04, d); t += tape * .3; h += tape * .06
    if len(hat):
        hm = np.zeros((hr, wr), np.int32); HA = np.array([[0, 0, 1, 1, .02, 0]] + hat, np.float32)  # 中心 p,q，半宽（米），圆角，色差
        for i, (a, b_, u_, v_, r_, k_) in enumerate(hat): mm = float(np.interp(a, MP, MG)) if MP is not None else 1; hm[Y(b_ - v_ * 1.3 / mm):Y(b_ + v_ * 1.3 / mm), X(a - u_ * 1.3):X(a + u_ * 1.3)] = i + 1
        ii = hm[np.clip((q * hr).astype(int), 0, hr - 1), np.clip(((p - p0) / (p1 - p0) * wr).astype(int), 0, wr - 1)]; c_ = HA[ii]; zg = tria(((q - c_[:, 1]) * met) / .16) * .03 if STL else 0; ex = np.abs(p + zg - c_[:, 0]) - c_[:, 2] + c_[:, 4]; ey = np.abs(q - c_[:, 1]) * met - c_[:, 3] + c_[:, 4]; sd = np.hypot(np.maximum(ex, 0), np.maximum(ey, 0)) + np.minimum(np.maximum(ex, ey), 0) - c_[:, 4]; on = ii > 0; g2 = np.exp(-(sd / lw) ** 2) * on; ins = (sd < 0) & on; h = np.where(ins, -g2 * .8, np.minimum(h, -g2 * .8)); t = np.where(ins, t * .5 + c_[:, 5], t); dots = np.exp(-(((sd + .02) / .005) ** 2 + ((((np.where(ex > ey, q * met, p)) / .05) % 1 - .5) * .05 / .005) ** 2)) * on; h -= dots * .45; w -= np.exp(-(sd / .04) ** 2) * on * .25
        if STL: t = np.where(ins & (sd > -.035), t + .22, t)
    H[sel_] = h; TN[sel_] = t; WR[sel_] = w; return d
MP = MG = None
# 机身：q 为从机腹中线到背脊的弧长比例
sB = mask & (PI == 0); zz = np.linspace(S0[0, 0] - .8, S0[-1, 0] + 2, 260); an = np.linspace(-np.pi / 2, np.pi / 2, 121); pz_ = prof(np.clip(zz, S0[0, 0], S0[-1, 0])); RR = np.zeros((len(zz), len(an)), np.float32)
for i, z in enumerate(zz):
    yc = pz_[i, 0]
    for j, a in enumerate(an): dr = Vector((math.cos(a), math.sin(a), 0)); hit = ht.ray_cast(Vector((0, yc, z)) + dr * 14, -dr, 14); RR[i, j] = (Vector(hit[0]) - Vector((0, yc, z))).length if hit[0] is not None else .05
ex = RR * np.cos(an); ey = RR * np.sin(an); sg = np.minimum(np.hypot(np.diff(ex, axis=1), np.diff(ey, axis=1)), .5); SS = np.c_[np.zeros(len(zz)), np.cumsum(sg, 1)]; GT = np.maximum(SS[:, -1], .05); SS /= GT[:, None]; p = P[sB]; yc = np.interp(p[:, 2], zz, pz_[:, 0]); aa = np.arctan2(p[:, 1] - yc, np.maximum(p[:, 0], 0)); fz = (p[:, 2] - zz[0]) / (zz[1] - zz[0]); q = sample(SS.astype(np.float32), (aa + np.pi / 2) / np.pi * 120, fz); gm = np.interp(p[:, 2], zz, GT); MP, MG = zz, GT; cells, hat = [], []; z = zz[0]; a0, a1 = S0[0, 0], S0[-1, 0]; k = 3.0 if BIG else 1; rad = a0 + (1.5 if not BIG else 2.6); cells.append([z, rad, 0, 1]); z = rad; base = [0, .13, .27, .4, .5, .62, .75, .88, 1]
while z < zz[-1]:
    l = rg_.uniform(.55, 1.35) * k; g_ = float(np.interp(z + l / 2, zz, GT)); lv = base if g_ > 2.6 * k else base[::2] if g_ > 1.3 * k else [0, .5, 1]; i = 0
    while i < len(lv) - 1:
        j = min(len(lv) - 1, i + 1 + (rg_.random() < .3)); u0, u1 = lv[i], lv[j]
        if rg_.random() < .3 and l > .8 * k: zm = z + l * rg_.uniform(.35, .65); cells += [[z, zm, u0, u1], [zm, z + l, u0, u1]]
        else: cells.append([z, z + l, u0, u1])
        if rg_.random() < .62: hw, hh = rg_.uniform(.09, .26) * k, rg_.uniform(.07, .2) * k; hh = min(hh, (u1 - u0) * g_ * .36); hw = min(hw, l * .36); hat.append([z + l * rg_.uniform(.35, .65), (u0 + u1) / 2, hw, hh, min(hw, hh) * rg_.choice([.25, .5, .98]), rg_.uniform(-.22, .22)])
        i = j
    z += l
for z_, l_, v_ in ((a0 + (a1 - a0) * .27, .85 * k, .09), (a0 + (a1 - a0) * .53, 1.05 * k, .2)): g_ = float(np.interp(z_, zz, GT)); hat.append([z_, v_, l_, .3 * k, .05, .0])  # 起落架舱门
d = paint(sB, p[:, 2], q, gm, zz[0], zz[-1], cells, hat, .05 * tria(q * gm / .42) * ss(.2, .6, vnoise(np.c_[p[:, 2] * .5, q * 0, q * 0], 5)) if STL else None); t = TN[sB]; t = np.where(p[:, 2] < rad - .01, .28 if not STL else .16, t); TN[sB] = t
for i, w_ in enumerate(W):
    s_ = mask & (PI == i + 1); p = P[s_]
    if not len(p): continue
    d, h = wuv(p, w_); S = np.array(w_['s'], float); le, te = np.interp(d, S[:, 0], S[:, 1]), np.interp(d, S[:, 0], S[:, 2]); ch = np.maximum(te - le, .05); tt = np.clip((p[:, 2] - le) / ch, 0, .9999); a = w_['a'] * D; up = -Nn[s_][:, 0] * math.sin(a) + Nn[s_][:, 1] * math.cos(a) > 0; sp = S[-1, 0]; big_ = sp > 3 and not w_['mv']; qv = np.where(up, tt * .5, .5 + tt * .5); MP = S[:, 0]; MG = (S[:, 2] - S[:, 1]) * 2; k = 3. if BIG else 1.; ribs = [0]; cells, hat = [], []; hinge = .76 if big_ else .7 if not w_['mv'] else 1.
    while ribs[-1] < sp: ribs.append(ribs[-1] + rg_.uniform(.45, 1.0) * k * (1 if big_ else .8))
    ribs[-1] = sp + .2; C0 = float(np.mean(S[:, 2] - S[:, 1])); nc = max(2, int(C0 / (.75 * k))); ch_ = [0, .055] + list(.055 + (hinge - .055) * np.arange(1, nc + 1) / nc) + ([1] if hinge < 1 else []); ch_[-1] = 1
    for side_ in (0, .5):
        for u0, u1 in zip(ribs[:-1], ribs[1:]):
            j = 0
            while j < len(ch_) - 1:
                n_ = min(len(ch_) - 1, j + 1 + int(0 < j < len(ch_) - 3 and rg_.random() < .35)); cells.append([u0, u1, side_ + ch_[j] * .5, side_ + ch_[n_] * .5]); cm = (ch_[n_] - ch_[j]) * C0
                if 0 < j < len(ch_) - 2 and rg_.random() < (.5 if side_ else .22): hw = min((u1 - u0) * .34, rg_.uniform(.08, .22) * k); hh = min(cm * .34, rg_.uniform(.06, .16) * k); hat.append([(u0 + u1) / 2, side_ + (ch_[j] + ch_[n_]) * .25, hw, hh, min(hw, hh) * rg_.choice([.3, .6, .98]), rg_.uniform(-.15, .15)])
                j = n_
    dd = paint(s_, np.clip(d, 0, sp + .15), qv, ch * 2, 0, sp + .2, cells, hat, .035 * tria(tt * ch / .5) * (sp > 2) if STL else None); hh, tn, wr = H[s_], TN[s_], WR[s_]
    if hinge < 1:  # 襟翼、副翼、方向舵的分离缝
        e = (tt - hinge) * ch; g_ = np.exp(-(e / .014) ** 2); a_, b_ = (.08, .93) if big_ else (.12, .9); on = (d > sp * a_) & (d < sp * b_); hh = np.where(on, np.minimum(hh, -g_), hh); wr -= np.exp(-(np.maximum(e, 0) / .12) ** 2) * (e > 0) * on * .3
        for u_ in ([a_, .52, b_] if big_ else [a_, b_]): g2 = np.exp(-((d - sp * u_) / .012) ** 2) * (tt > hinge); hh = np.minimum(hh, -g2)
        tn = np.where(on & (tt > hinge), tn * .4 + .1, tn)
    ed = tt * ch; tn = np.where(ed < .055 * ch * 1.0, -.12 if not STL else .2, tn); chip = ss(.55, .8, fbm(p * [14, 14, 14], 3, 3)) * np.exp(-ed / .05); wr += chip * .9
    if not w_['mv'] and w_['a'] > 40: tn = np.where(d > sp * .9, .3, tn)  # 翼尖介质罩
    H[s_], TN[s_], WR[s_] = hh, tn, wr
# 顺气流的污痕、油渍、细划痕
p = P[mask]; n1 = fbm(p * np.array([7, 7, .55]), 4, 11); n2 = fbm(p * np.array([26, 26, 1.1]), 3, 12); n3 = fbm(p * 1.1, 4, 13); n4 = fbm(p * 9, 4, 14); w = WR[mask]; w -= ss(.52, .78, n1) * .34 * ss(.3, .6, n3); w -= ss(.6, .85, n2) * .2; w += ss(.7, .92, vnoise(p * np.array([70, 70, 2.2]), 15)) * .16; w += (n4 - .5) * .3; WR[mask] = w; t = TN[mask]; t += (n3 - .5) * .5 + (n4 - .5) * .12; TN[mask] = t
for n in f['noz']: r2 = np.hypot(P[..., 0] - n['x'], P[..., 1] - n['y']); WR -= mask * ss(1.9, .3, n['z'] - P[..., 2]) * ss(n['r'] * 2.6, n['r'] * 1.1, r2) * .55
def fill(A, d=.5): return np.where(mask, A, d)
AO = np.where(mask, AO, 1); HH = fill(np.clip(.7 + H * .62, 0, 1), .7); WW = fill(np.clip(.5 + WR * .6, 0, 1)); TT = fill(np.clip(.5 + TN * .55, 0, 1)); log('蒙皮完成')
half_ = lambda A: (A[::2, ::2] + A[1::2, ::2] + A[::2, 1::2] + A[1::2, 1::2]) / 4; h2 = SIZE // 2; sm = np.zeros((h2, SIZE), np.float32); sm[:, :h2] = half_(AO); sm[:, h2:] = half_(TT); atlas = np.concatenate([HH, WW, sm], 0); save(atlas, os.path.join(OUT, 'planes', ID + '.webp'), 80)
# ---------- 导出：近景与远景两级 ----------
def grp(o, highs, ao_, name):
    T, N, mi_, lo, V = hi_normals(o, highs, 40) if highs else corner_normals(o, 40); me = o.data; tp_ = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get('polygon_index', tp_); pd = np.empty(len(me.polygons), np.int32); me.attributes['pid'].data.foreach_get('value', pd); pd = pd[tp_]; uvv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uvv); uvv = uvv.reshape(-1, 2)[lo]; Pp = V[T]; Kk = np.repeat(mi_[:, None], 3, 1); O = ao_[lo] if ao_ is not None else np.ones_like(Kk, float); uvv = np.where((Kk == 0)[..., None], uvv, 0); out = {}; mvs = [i + 1 for i, w_ in enumerate(W) if w_['mv']]; q = ~np.isin(pd, mvs); out[name] = dict(P=Pp[q], N=N[q], U=uvv[q], K=Kk[q], O=O[q])
    for j, i in enumerate(mvs): q = pd == i; w_ = W[i - 1]; piv = np.array([w_['x'], w_['y'], w_['pz']]); out[f'{name}mv{j}'] = dict(P=Pp[q] - piv, N=N[q], U=uvv[q], K=Kk[q], O=O[q])
    return out
parts = grp(L0, hiN, vao, 'a'); far = copy(L0); b = bmesh.new(); b.from_mesh(far.data); bmesh.ops.delete(b, geom=[x for x in b.faces if x.material_index in (K['pit'], K['strip'], K['lamp']) or (x.material_index == K['dark'] and x.calc_area() < .0006)], context='FACES'); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.004); b.to_mesh(far.data); b.free(); mod(far, 'DECIMATE', ratio=min(1, 5200 / ntri(far)), use_collapse_triangulate=True); fc = np.empty(len(far.data.loops) * 4, np.float32); far.data.color_attributes['ao'].data.foreach_get('color', fc); parts.update(grp(far, None, fc.reshape(-1, 4)[:, 0], 'b')); T, N, mi_, lo, V = corner_normals(glass, 80); q = np.ones(len(T), bool); parts['glass'] = dict(P=V[T], N=N, U=np.zeros((len(T), 3, 2)), K=np.full((len(T), 3), K['glass']), O=np.ones((len(T), 3)))
pack(parts, os.path.join(OUT, 'planes', ID + '.bin'), {'size': SIZE, 'ppm': round(texm)})
