# Объёмные значки: каждый собирается из форм и рендерится в Cycles (Blender как модуль: pip install bpy).
# python3 art/icons3d.py <папка для png> [имя,имя|all] [размер] [сэмплы]. Потом art/icons_pack.py собирает спрайт.
# Система координат значка: x вправо, y вверх, z на зрителя, всё примерно в круге радиуса 1.
import bpy, sys, os, math, time
from mathutils import Vector, Matrix, Euler
PI = math.pi; HERE = os.path.dirname(os.path.abspath(__file__))
RED, ORG, YEL, GRN, TEAL, BLUE, SKY, PUR, PNK = '#ff2f45', '#ff7a1a', '#ffc400', '#2fbf4f', '#0fb5a5', '#1f7dff', '#5cc4ff', '#8347f5', '#ff5f9e'
WHT, CRM, NAVY, BRN, GRY, DRK, GOLD, STEEL = '#ffffff', '#fff0d2', '#2b2566', '#8a4522', '#8fa0b8', '#251a2e', '#ffbc00', '#c9d4e6'
def lin(h): h = h.lstrip('#'); f = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4; return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))
MATS = {}
def mat(c, rough=.3, metal=0., coat=.7, emit=0., alpha=1.):
    k = (c, rough, metal, coat, emit, alpha)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; I = b.inputs
    I['Base Color'].default_value = (*lin(c), 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .12
    if emit: I['Emission Color'].default_value = (*lin(c), 1); I['Emission Strength'].default_value = emit
    if alpha < 1: I['Transmission Weight'].default_value = 1 - alpha; I['IOR'].default_value = 1.25
    MATS[k] = m; return m
OBJ = []
def reg(o, c, p=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), smooth=True):
    if isinstance(s, (int, float)): s = (s,) * 3
    o.location = p; o.rotation_euler = [math.radians(a) for a in r]; o.scale = s
    o.data.materials.clear(); o.data.materials.append(c if not isinstance(c, str) else mat(c))
    if smooth and o.type == 'MESH':
        for f in o.data.polygons: f.use_smooth = True
    OBJ.append(o); return o
def last(): return bpy.context.object
def ball(p, r, c, s=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=r); return reg(last(), c, p, rot, s)
def bevel(o, w, n=5):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = n; m.limit_method = 'ANGLE'; m.angle_limit = .6; m.harden_normals = False; return o
def box(p, size, c, b=.12, r=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1); o = last(); o.data.transform(Matrix.Diagonal((*size, 1))); reg(o, c, p, r); return bevel(o, b, 6)
def cyl(p, r, h, c, b=.05, rot=(0, 0, 0), r2=None, n=64): # ось вдоль z
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h); o = reg(last(), c, p, rot); return bevel(o, b) if b else o
def ycyl(p, r, h, c, b=.05, r2=None, n=64): return cyl(p, r, h, c, b, (-90, 0, 0), r2, n)
def torus(p, R, r, c, rot=(0, 0, 0), s=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=28); return reg(last(), c, p, rot, s)
def curve(): cu = bpy.data.curves.new('c', 'CURVE'); cu.resolution_u = 12; return cu
def link(cu): o = bpy.data.objects.new('o', cu); bpy.context.collection.objects.link(o); return o
def tube(pts, r, c, closed=False, radii=None, p=(0, 0, 0), rot=(0, 0, 0), smooth=True, caps=True): # мягкая труба по точкам
    cu = curve(); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.use_fill_caps = True; pts = [(*q, 0) if len(q) == 2 else q for q in pts]
    if smooth:
        s = cu.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
        for i, (b, q) in enumerate(zip(s.bezier_points, pts)): b.co = q; b.handle_left_type = b.handle_right_type = 'AUTO'; b.radius = radii[i] if radii else 1
    else:
        s = cu.splines.new('POLY'); s.points.add(len(pts) - 1)
        for i, (b, q) in enumerate(zip(s.points, pts)): b.co = (*q, 1); b.radius = radii[i] if radii else 1
    s.use_cyclic_u = closed; reg(link(cu), c, p, rot)
    if caps and not closed:
        M = Euler([math.radians(a) for a in rot]).to_matrix()
        for i in (0, -1): ball(M @ Vector(pts[i]) + Vector(p), r * (radii[i] if radii else 1), c)
def arc(cx, cy, r, a0, a1, n=28, ry=None): ry = ry or r; return [(cx + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, cy + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * ry) for i in range(n + 1)]
def rnd(pts, r, n=8): # многоугольник со скруглёнными углами; r одно или своё для каждой вершины
    out = []; N = len(pts)
    for i in range(N):
        P, A, B = Vector(pts[i]), Vector(pts[i - 1]), Vector(pts[(i + 1) % N]); q = r[i] if isinstance(r, (list, tuple)) else r
        if q <= 0: out.append(tuple(P)); continue
        u, v = (A - P), (B - P); la, lb = u.length, v.length; u /= la; v /= lb; an = math.acos(max(-1, min(1, u.dot(v)))); d = min(q / math.tan(an / 2), la * .49, lb * .49); a, b = P + u * d, P + v * d
        for k in range(n + 1): t = k / n; out.append(tuple(a * (1 - t) ** 2 + P * 2 * t * (1 - t) + b * t * t))
    return out
def puff(outs, c, depth=.3, b=.12, p=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), res=.02): # пухлая фигура по контурам: поле расстояний даёт ровное скругление без складок
    import numpy as np; from skimage.measure import marching_cubes; from scipy.ndimage import gaussian_filter
    if not isinstance(outs[0][0], (tuple, list)): outs = [outs]
    A = np.concatenate([np.array(q, float)[:, :2] for q in outs]); B = np.concatenate([np.roll(np.array(q, float)[:, :2], -1, 0) for q in outs]); lo, hi = A.min(0) - .08, A.max(0) + .08; res = max(res, (hi - lo).max() / 150); zz = np.arange(-depth / 2 - .08, depth / 2 + .08 + res, res)
    X, Y = np.meshgrid(np.arange(lo[0], hi[0], res), np.arange(lo[1], hi[1], res), indexing='ij'); P = np.stack([X.ravel(), Y.ravel()], 1); D = np.full(len(P), 9.); W = np.zeros(len(P), bool)
    for u, v in zip(A, B):
        e = v - u; L = e @ e
        if L < 1e-12: continue
        t = np.clip((P - u) @ e / L, 0, 1); D = np.minimum(D, np.hypot(*(P - u - t[:, None] * e).T))
        if u[1] != v[1]: m = (u[1] > P[:, 1]) != (v[1] > P[:, 1]); W ^= m & (P[:, 0] < e[0] * (P[:, 1] - u[1]) / e[1] + u[0])
    d = np.where(W, -D, D).reshape(X.shape)[:, :, None]; qx, qz = d + b, np.abs(zz)[None, None] - (depth / 2 - b); f = np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - b; f = gaussian_filter(np.broadcast_to(f, (*X.shape, len(zz))), 1.1)
    V, F, _, _ = marching_cubes(f, 0); V = V * res + np.array([lo[0], lo[1], zz[0]]); me = bpy.data.meshes.new('p'); me.from_pydata(V.tolist(), [], F[:, ::-1].tolist()); me.update(); o = bpy.data.objects.new('p', me); bpy.context.collection.objects.link(o); m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 3; return reg(o, c, p, r, s)
def star(n, R, r, a0=90, sq=False): return [((R if i % 2 == 0 else r) * math.cos(math.radians(a0 + i * 180 / n)), (R if i % 2 == 0 else r) * math.sin(math.radians(a0 + i * 180 / n))) for i in range(2 * n)]
def lathe(prof, c, p=(0, 0, 0), r=(0, 0, 0), s=(1, 1, 1), n=72): # профиль (r, y), ось y
    v, f = [], []; m = len(prof)
    for i in range(n):
        a = i / n * 2 * PI
        for q in prof: v.append((q[0] * math.cos(a), q[1], -q[0] * math.sin(a)))
    for i in range(n):
        for j in range(m - 1): a, b = i * m + j, (i + 1) % n * m + j; f.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new('l'); me.from_pydata(v, [], f); me.validate(); me.update(); o = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(o); return reg(o, c, p, r, s)
def smooth(pts, n=10): # сглаженный профиль
    P = [Vector(q) for q in pts]; P = [P[0]] + P + [P[-1]]; out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(n): t = k / n; out.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    out.append(tuple(P[-2])); return out
FONT = None
def text(t, size, c, depth=.16, b=.05, p=(0, 0, 0), r=(0, 0, 0)): # буквы шрифта логотипа той же пухлой формой
    global FONT; from fontTools.ttLib import TTFont; from fontTools.pens.recordingPen import DecomposingRecordingPen; from fontTools.pens.basePen import decomposeQuadraticSegment
    if FONT is None: FONT = TTFont(os.path.join(HERE, '../node_modules/@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2'))
    gs, cm, u, x, outs = FONT.getGlyphSet(), FONT.getBestCmap(), FONT['head'].unitsPerEm, 0, []
    for ch in t:
        g = cm[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[g].draw(pen); cur = []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'qCurveTo':
                for c1, e in decomposeQuadraticSegment(a): q = cur[-1]; cur += [tuple((1 - k) ** 2 * q[i] + 2 * k * (1 - k) * c1[i] + k * k * e[i] for i in (0, 1)) for k in (.17, .34, .5, .67, .84, 1)]
            elif op == 'curveTo': q = cur[-1]; cur += [tuple((1 - k) ** 3 * q[i] + 3 * k * (1 - k) ** 2 * a[0][i] + 3 * k * k * (1 - k) * a[1][i] + k ** 3 * a[2][i] for i in (0, 1)) for k in (.17, .34, .5, .67, .84, 1)]
            elif op in ('closePath', 'endPath'): outs.append([((v[0] + x) / u * size, v[1] / u * size) for v in cur])
        x += gs[g].width
    xs, ys = [v[0] for q in outs for v in q], [v[1] for q in outs for v in q]; mx, my = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; return puff([[(a - mx, e - my) for a, e in q] for q in outs], c, depth, b, p, r)
def on(c, R, yaw, pit, sx, sy, th, col, roll=0, lift=0): # наклейка на шаре: направление в градусах
    d = Vector((math.sin(math.radians(yaw)) * math.cos(math.radians(pit)), math.sin(math.radians(pit)), math.cos(math.radians(yaw)) * math.cos(math.radians(pit)))); o = ball(Vector(c) + d * (R + lift), 1, col)
    q = Vector((0, 0, 1)).rotation_difference(d); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q @ Euler((0, 0, math.radians(roll))).to_quaternion(); o.scale = (sx, sy, th); return o
def face(c, R, mood='smile', yaw=0, pit=0, k=1.):
    e = mat(DRK, .12); w = mat(WHT, .2, emit=.6)
    for s in (-1, 1):
        if mood == 'wink' and s > 0: tube([Vector(c) + Vector((math.sin(math.radians(yaw + a)) * math.cos(math.radians(pit + b)), math.sin(math.radians(pit + b)), math.cos(math.radians(yaw + a)) * math.cos(math.radians(pit + b)))) * R * 1.01 for a, b in ((12, 9), (22, 15), (32, 9))], R * .055, e); continue
        on(c, R, yaw + s * 21, pit + 12, .155 * R * k, .215 * R * k, .07 * R, e); on(c, R, yaw + s * 21 - 4, pit + 18.5, .055 * R * k, .06 * R * k, .05 * R, w, lift=.05 * R)
    mouth = [(math.sin(math.radians(a)) * .34, -.02 - math.cos(math.radians(a)) * .3) for a in range(-90, 91, 9)] if mood != 'o' else arc(0, -.16, .15, 0, 351, 40, .19)
    P = rnd(mouth, .05, 4) if mood != 'o' else mouth
    o = puff([(x * R, y * R) for x, y in P], mat('#8a1530', .25), .09 * R, .03 * R); wrap(o, c, R * .985, yaw, pit)
    if mood != 'o': o = puff([(x * R, y * R) for x, y in arc(0, -.24, .12, 0, 351, 30, .06)], mat('#ff6f86', .3), .1 * R, .03 * R); wrap(o, c, R * 1.012, yaw, pit)
    for s in (-1, 1): on(c, R, yaw + s * 38, pit - 7, .13 * R, .085 * R, .03 * R, mat('#ff7f95', .5, coat=.2))
def wrap(o, c, R, yaw, pit): # плоскую форму натягиваем на шар
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.convert(target='MESH'); q = Euler((-math.radians(pit), math.radians(yaw), 0), 'XYZ').to_matrix(); o = bpy.context.object
    for v in o.data.vertices: a, b = v.co.x / R, v.co.y / R; d = Vector((math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b))); v.co = q @ (d * (R + v.co.z))
    for f in o.data.polygons: f.use_smooth = True
    o.location = c; OBJ[:] = [x for x in OBJ if x.name in bpy.data.objects]
    if o not in OBJ: OBJ.append(o)
def golf(c, R, col=WHT): # мяч с ямками
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=R); o = last(); n = 150; D = []
    for i in range(n): y = 1 - (i + .5) / n * 2; a = i * PI * (3 - 5 ** .5); q = (1 - y * y) ** .5; D.append(Vector((math.cos(a) * q, y, math.sin(a) * q)))
    from mathutils.kdtree import KDTree
    t = KDTree(n); [t.insert(d, i) for i, d in enumerate(D)]; t.balance(); w = .118
    for v in o.data.vertices: d = v.co.normalized(); _, _, h = t.find(d); k = max(0, 1 - (h / w) ** 2); v.co = d * R * (1 - .045 * k)
    return reg(o, mat(col, .32), c)
def check(c, sc=1., p=(0, 0, 0), w=.4, depth=.42, b=.17, m=None): # галочка
    k = w; pts = [(-.86, .02), (-.52, .36), (-.18, .02), (.52, .72), (.86, .38), (-.18, -.66)]
    return puff([(x * sc, y * sc) for x, y in rnd(pts, .11)], m or c, depth * sc, b * sc, p)
def cross(c, sc=1., p=(0, 0, 0), depth=.42, b=.17):
    a, t = .72, .23; q = []
    for i in range(4):
        R = Matrix.Rotation(i * PI / 2 + PI / 4, 2)
        for v in ((t, a), (-t, a), (-t, t)): q.append(tuple(R @ Vector(v)))
    return puff([(x * sc, y * sc) for x, y in rnd(q, [.12, .12, .03] * 4)], c, depth * sc, b * sc, p)
def arrow2(c, w, R, a0, a1, dep=.3, b=.11, head=.42, p=(0, 0, 0)): # изогнутая стрелка, a0 -> a1 градусы
    s = 1 if a1 > a0 else -1; out = arc(0, 0, R + w / 2, a0, a1, 30); inn = arc(0, 0, R - w / 2, a1, a0, 30); e = math.radians(a1); n = Vector((math.cos(e), math.sin(e))); t = Vector((-n.y, n.x)) * s; C = n * R
    tip = [tuple(C + n * head), tuple(C + t * head * 1.15), tuple(C - n * head)]; A = rnd(out[:1] + out[1:-1] + [out[-1]] + tip + [inn[0]] + inn[1:-1] + [inn[-1]], [.08] + [0] * (len(out) - 2) + [0] + [.09, .1, .09] + [0] * (len(inn) - 1) + [.08]); return puff(A, c, dep, b, p)
def cres(R, r, dx, a=0, dy=0): # полумесяц
    import cmath
    d = math.hypot(dx, dy); x = (d * d + R * R - r * r) / (2 * d); A = math.degrees(math.acos(x / R)); y = (R * R - x * x) ** .5; B = math.degrees(math.atan2(y, x - d)); o = arc(0, 0, R, A, 360 - A, 50) + arc(d, 0, r, 360 - B, B, 40)[1:-1]; an = math.radians(a); return rnd([(px * math.cos(an) - py * math.sin(an), px * math.sin(an) + py * math.cos(an)) for px, py in o], [.05] + [0] * 49 + [.05] + [0] * (len(o) - 51))
def drop(o, *a): return o

I = {}
def icon(rx=14, ry=-18, rz=0, fit=1.):
    def d(f): I[f.__name__.rstrip('_').replace('_', '-')] = (f, rx, ry, rz, fit); return f
    return d
exec(open(os.path.join(HERE, 'icons3d_set.py'), encoding='utf8').read())

def scene(px, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear(); S = bpy.context.scene; S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'CPU'; C.samples = spp; C.use_denoising = True; C.use_adaptive_sampling = True; C.adaptive_threshold = .02; C.max_bounces = 6; C.caustics_reflective = C.caustics_refractive = False
    R = S.render; R.resolution_x = R.resolution_y = px; R.film_transparent = True; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; R.threads_mode = 'FIXED'; R.threads = 2; R.use_persistent_data = False
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; N = w.node_tree; bg = N.nodes['Background']; g = N.nodes.new('ShaderNodeTexGradient'); tc = N.nodes.new('ShaderNodeTexCoord'); mp = N.nodes.new('ShaderNodeMapping'); cr = N.nodes.new('ShaderNodeValToRGB'); mp.inputs['Rotation'].default_value = (0, 0, PI / 2); mp.inputs['Location'].default_value = (.5, 0, 0); mp.inputs['Scale'].default_value = (.5, .5, .5)
    N.links.new(tc.outputs['Generated'], mp.inputs[0]); N.links.new(mp.outputs[0], g.inputs[0]); N.links.new(g.outputs[0], cr.inputs[0]); N.links.new(cr.outputs[0], bg.inputs[0]); cr.color_ramp.elements[0].color = (*lin('#8f7fc0'), 1); cr.color_ramp.elements[1].color = (*lin('#eaf4ff'), 1); bg.inputs[1].default_value = .95
    for p, sz, e, c in (((-3.6, 4.6, 5), 3.4, 420, '#fff6e8'), ((4.5, .5, 3), 2.2, 60, '#ffe0f0'), ((3, 4.5, -4), 3, 260, '#dfeaff'), ((-4, -3, 2.5), 2.5, 28, '#bcd0ff')):
        l = bpy.data.lights.new('l', 'AREA'); l.size = sz; l.energy = e; l.color = lin(c); o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector((0, 0, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.cameras.new('c'); cam.type = 'PERSP'; cam.lens = 85; o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o); o.location = (0, 0, 7.2); S.camera = o
def render(name, out, px, spp):
    f, rx, ry, rz, fit = I[name]; scene(px, spp); OBJ.clear(); f(); e = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(e)
    for o in OBJ:
        if o.name in bpy.data.objects: o.parent = e
    e.rotation_euler = Euler([math.radians(a) for a in (rx, ry, rz)], 'YXZ'); bpy.context.scene.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    A = sys.argv[1:]; out = A[0]; os.makedirs(out, exist_ok=True); names = list(I) if len(A) < 2 or A[1] == 'all' else A[1].split(','); px = int(A[2]) if len(A) > 2 else 320; spp = int(A[3]) if len(A) > 3 else 64
    fd = os.dup(1); nul = os.open(os.devnull, os.O_WRONLY)
    for n in names: t = time.time(); os.dup2(nul, 1); render(n, out, px, spp); os.dup2(fd, 1); print(n, round(time.time() - t, 1), flush=True)
