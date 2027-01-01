# 書架素材：共用工具（鏡頭、材質、基本形狀、直排字、輸出）。只在 Blender 裡執行。
#
# 約定：1 個單位＝網頁 100 CSS px；+x 往右、+y 往書櫃裡、+z 往上。
# 鏡頭沒有透視、正面略往下看 TILT 度 ⇒ 書擺在哪裡看起來都一樣，才能分開算圖再拼。
# 每張圖輸出 PPU 倍的像素，manifest 裡的尺寸一律是 CSS px，(ax, ay) 是原點在圖上的位置。
import bpy, colorsys, math, os
from mathutils import Matrix, Vector

TILT = math.radians(8)
COS, SIN = math.cos(TILT), math.sin(TILT)
SCALE = float(os.environ.get("SHELF_SCALE", "2"))      # 每 CSS px 幾個圖片像素
SAMPLES = int(os.environ.get("SHELF_SAMPLES", "96"))
PPU = 100 * SCALE
_group, _mats, _fonts = [], {}, {}


def lin(hx):
    h = hx.lstrip("#")
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def tone(hx, sat=1.0, lo=0.0, hi=1.0):
    """同一個色相，調彩度，明度壓進 lo～hi。"""
    h = hx.lstrip("#")
    hh, s, v = colorsys.rgb_to_hsv(*(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))
    return "#%02x%02x%02x" % tuple(round(255 * c) for c in colorsys.hsv_to_rgb(hh, min(1, s * sat), lo + (hi - lo) * v))


# ---------- 場景 ----------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear(); _fonts.clear(); _group.clear()
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    try:
        p = bpy.context.preferences.addons["cycles"].preferences
        p.compute_device_type = "METAL"
        p.get_devices()
        for d in p.devices:
            d.use = d.type == "METAL"
        sc.cycles.device = "GPU"
    except Exception as e:
        print("用 CPU 算圖：", e)
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.clip_end = 100
    cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    sc.collection.objects.link(cam)
    sc.camera = cam


def world(color, strength):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = lin(color)
    bg.inputs[1].default_value = strength


def expose(ev):
    bpy.context.scene.view_settings.exposure = ev


def unlight():
    for o in [o for o in bpy.context.scene.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(o)


def area(loc, target, size, power, color="#ffffff"):
    l = bpy.data.lights.new("a", "AREA")
    l.size, l.energy, l.color = size, power, lin(color)[:3]
    o = bpy.data.objects.new("a", l)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def point(loc, power, color, radius=.08):
    l = bpy.data.lights.new("p", "POINT")
    l.energy, l.color, l.shadow_soft_size = power, lin(color)[:3], radius
    o = bpy.data.objects.new("p", l)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------- 材質 ----------
def _new(key):
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")


def _bump(nt, bsdf, height, strength, dist=.02):
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = dist
    nt.links.new(height, b.inputs["Height"])
    nt.links.new(b.outputs[0], bsdf.inputs["Normal"])


def mat(hx, rough=.6, metal=0.0, emit=0.0, grain=None, spec=.3):
    """grain：None 平滑、'cloth' 布紋、'leather' 皮革、'paper' 紙邊。"""
    key = f"{hx}/{rough}/{metal}/{emit}/{grain}"
    if key in _mats:
        return _mats[key]
    m, nt, b = _new(key)
    b.inputs["Base Color"].default_value = lin(hx)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = spec
    if emit:
        b.inputs["Emission Color"].default_value = lin(hx)
        b.inputs["Emission Strength"].default_value = emit
    if grain:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        if grain == "leather":
            t = nt.nodes.new("ShaderNodeTexVoronoi"); t.inputs["Scale"].default_value = 34
            _bump(nt, b, t.outputs["Distance"], .2, .01)
        else:
            t = nt.nodes.new("ShaderNodeTexNoise")
            t.inputs["Scale"].default_value = 60 if grain == "cloth" else 30
            t.inputs["Detail"].default_value = 3
            _bump(nt, b, t.outputs[0], .35 if grain == "cloth" else .2, .01)
        src = tc.outputs["Object"]
        if grain == "paper":                                  # 書頁：沿書高方向拉長的細線
            mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (6, .15, .15)
            nt.links.new(src, mp.inputs[0]); src = mp.outputs[0]
        nt.links.new(src, t.inputs["Vector"])
        # 顏色也帶一點深淺，布面、皮面才不會像塑膠
        n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 2.2; n2.inputs["Detail"].default_value = 6
        nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
        hv = nt.nodes.new("ShaderNodeHueSaturation"); hv.inputs["Color"].default_value = lin(hx)
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = .3, .7
        mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = .78, 1.18
        nt.links.new(n2.outputs[0], mr.inputs["Value"]); nt.links.new(mr.outputs[0], hv.inputs["Value"])
        nt.links.new(hv.outputs[0], b.inputs["Base Color"])
    _mats[key] = m
    return m


def wood(dark, mid, light, axis="x", rough=.5):
    key = f"wood{dark}{mid}{light}{axis}{rough}"
    if key in _mats:
        return _mats[key]
    m, nt, b = _new(key)
    N, L = nt.nodes.new, nt.links.new
    tc, oi = N("ShaderNodeTexCoord"), N("ShaderNodeObjectInfo")
    off = N("ShaderNodeVectorMath"); off.operation = "MULTIPLY_ADD"     # 每塊板子的紋路錯開
    off.inputs[1].default_value = (37, 53, 71)
    L(oi.outputs["Random"], off.inputs[0]); L(tc.outputs["Object"], off.inputs[2])
    sc = {"x": (.45, 7, 7), "y": (7, .45, 7), "z": (7, 7, .45)}[axis]
    mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = sc
    L(off.outputs[0], mp.inputs[0])
    n = N("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1.1; n.inputs["Detail"].default_value = 9
    n.inputs["Roughness"].default_value = .62; n.inputs["Distortion"].default_value = .9
    L(mp.outputs[0], n.inputs["Vector"])
    f = N("ShaderNodeTexNoise"); f.inputs["Scale"].default_value = 7; f.inputs["Detail"].default_value = 4
    L(mp.outputs[0], f.inputs["Vector"])
    mx = N("ShaderNodeMath"); mx.operation = "MULTIPLY_ADD"; mx.inputs[1].default_value = .3
    L(f.outputs[0], mx.inputs[0]); L(n.outputs[0], mx.inputs[2])
    r = N("ShaderNodeValToRGB"); e = r.color_ramp.elements
    e[0].position, e[0].color = .45, lin(dark)
    e[1].position, e[1].color = .85, lin(light)
    k = e.new(.64); k.color = lin(mid)
    L(mx.outputs[0], r.inputs[0]); L(r.outputs[0], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = .35
    _bump(nt, b, mx.outputs[0], .25, .02)
    _mats[key] = m
    return m


# ---------- 形狀 ----------
def begin():
    _group.clear()


def add(o, m, smooth=False):
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    if o.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(o)
    _group.append(o)
    return o


def mesh(verts, faces, m, smooth=False, M=None):
    me = bpy.data.meshes.new("m")
    me.from_pydata(verts, [], faces)
    me.validate(); me.update()
    o = bpy.data.objects.new("m", me)
    if M is not None:
        o.matrix_world = M
    return add(o, m, smooth)


def bevel(o, w, seg=3):
    if w:
        b = o.modifiers.new("b", "BEVEL"); b.width, b.segments, b.limit_method = w, seg, "ANGLE"
    return o


def box(x0, x1, y0, y1, z0, z1, m, bev=.01):
    """原點放在中心：木紋與亂數位移才會每塊不同。"""
    c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    a, b, d = (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2
    v = [(sx * a, sy * b, sz * d) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return bevel(mesh(v, f, m, M=Matrix.Translation(c)), bev)


def prism(profile, a0, a1, m, axis="z", smooth=False, bev=0):
    """把一圈輪廓沿某軸拉長。axis='z'：輪廓是 (x, y)；axis='x'：輪廓是 (y, z)。"""
    n = len(profile)
    P = (lambda p, t: (p[0], p[1], t)) if axis == "z" else (lambda p, t: (t, p[0], p[1]))
    v = [P(p, a0) for p in profile] + [P(p, a1) for p in profile]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    o = mesh(v, f, m)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    if smooth:
        o.data.shade_smooth(); e = o.modifiers.new("e", "EDGE_SPLIT"); e.split_angle = math.radians(40)
    return bevel(o, bev)


def lathe(profile, loc, m, seg=40):
    """輪廓 (半徑, 高) 繞直軸轉一圈：花瓶、燭臺、沙漏。"""
    n = len(profile)
    v = [(r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z) for k in range(seg) for r, z in profile]
    f = [(k * n + i, ((k + 1) % seg) * n + i, ((k + 1) % seg) * n + i + 1, k * n + i + 1) for k in range(seg) for i in range(n - 1)]
    return mesh(v, f, m, True, Matrix.Translation(loc))


def ball(r, loc, m, scale=(1, 1, 1)):
    prof = [(r * math.sin(math.pi * i / 20), -r * math.cos(math.pi * i / 20)) for i in range(21)]
    o = lathe(prof, loc, m, 32)
    o.scale = scale
    return o


def tube(pts, r, m):
    c = bpy.data.curves.new("t", "CURVE"); c.dimensions = "3D"; c.bevel_depth = r; c.bevel_resolution = 6
    s = c.splines.new("POLY"); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    return add(bpy.data.objects.new("t", c), m)


# ---------- 平面圖樣（蓋在書背或封面上，座標 u 往右、v 往上） ----------
def _clip(poly, u0, v0, u1, v1):
    for ax, lim, sign in ((0, u0, 1), (0, u1, -1), (1, v0, 1), (1, v1, -1)):
        out = []
        for i, p in enumerate(poly):
            q = poly[i - 1]
            ip, iq = sign * (p[ax] - lim) >= 0, sign * (q[ax] - lim) >= 0
            if ip != iq:
                t = (lim - q[ax]) / (p[ax] - q[ax])
                out.append((q[0] + t * (p[0] - q[0]), q[1] + t * (p[1] - q[1])))
            if ip:
                out.append(p)
        poly = out
        if len(poly) < 3:
            return None
    return poly


def flat(polys, M, m, clip=None, lift=.003):
    v, f = [], []
    for p in polys:
        p = _clip(p, *clip) if clip else p
        if p:
            f.append(tuple(range(len(v), len(v) + len(p))))
            v += [(a, b, lift) for a, b in p]
    if f:
        mesh(v, f, m, M=M)


def rect(u0, v0, u1, v1):
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def disc(u, v, r, n=36):
    return [(u + r * math.cos(2 * math.pi * i / n), v + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def ring(u, v, r0, r1, a0=0.0, a1=360.0, n=48):
    A = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    return [[(u + r0 * math.cos(a), v + r0 * math.sin(a)), (u + r1 * math.cos(a), v + r1 * math.sin(a)),
             (u + r1 * math.cos(b), v + r1 * math.sin(b)), (u + r0 * math.cos(b), v + r0 * math.sin(b))] for a, b in zip(A, A[1:])]


def frame(u0, v0, u1, v1, w):
    return [rect(u0, v0, u1, v0 + w), rect(u0, v1 - w, u1, v1), rect(u0, v0, u0 + w, v1), rect(u1 - w, v0, u1, v1)]


def star(u, v, r, k=5, inner=.42):
    """拆成三角形，避免凹多邊形。"""
    P = [(u + (r if i % 2 == 0 else r * inner) * math.sin(math.pi * i / k), v + (r if i % 2 == 0 else r * inner) * math.cos(math.pi * i / k)) for i in range(2 * k)]
    return [[(u, v), P[i], P[(i + 1) % (2 * k)]] for i in range(2 * k)]


# ---------- 直排字 ----------
def font(path):
    if path not in _fonts:
        f = bpy.data.fonts.load(path)
        o = _text("國", f, 1.0, Matrix(), None)
        bpy.context.view_layer.update()
        k = .92 / o.dimensions.y                 # Blender 的字級不等於全形格，量一次換算
        bpy.data.objects.remove(o)
        _fonts[path] = (f, k)
    return _fonts[path]


def _text(s, f, size, M, m, align="LEFT"):
    c = bpy.data.curves.new("x", "FONT")
    c.body, c.font, c.size, c.align_x, c.extrude = s, f, size, align, 0
    o = bpy.data.objects.new("x", c)
    o.matrix_world = M
    bpy.context.scene.collection.objects.link(o)
    if m is not None:
        c.materials.append(m)
        _group.append(o)
    return o


def text_width(s, path):
    f, k = font(path)
    o = _text(s, f, k, Matrix(), None)
    bpy.context.view_layer.update()
    w = o.dimensions.x
    bpy.data.objects.remove(o)
    return w


def htext(s, path, size, u, v, M, m, lift=.004, align="CENTER", extrude=0):
    f, k = font(path)
    o = _text(s, f, size * k, M @ Matrix.Translation((u, v, lift)), m, align)
    o.data.extrude = extrude
    return o


_LATIN = set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789×.&'-")
_TURN = set("【】「」《》（）()～ー—")


def _tokens(s):
    out, run = [], ""
    for ch in s + "\0":
        if ch in _LATIN or (ch == "!" and run):
            run += ch
            continue
        if run:
            out.append(("run" if len(run) > 2 else "up", run)); run = ""
        if ch == " ":
            out.append(("gap", ""))
        elif ch != "\0":
            out.append(("turn" if ch in _TURN else "up", ch))
    return out


def _measure(tok, path):
    return sum({"up": 1.0, "turn": .62, "gap": .35}.get(k) or text_width(s, path) + .12 for k, s in tok)


def _split(tok, path):
    """拆兩行：挑較長那行最短的地方切，優先切在空格；收尾標點不放行首。"""
    def cost(i):
        gap = tok[i][0] == "gap"
        return max(_measure(tok[:i], path), _measure(tok[i + gap:], path)) - (.8 if gap else 0)
    i = min((i for i in range(1, len(tok)) if tok[i][1] not in tuple("】」》）！!～ー—")), key=cost)
    return [tok[:i], tok[i + (tok[i][0] == "gap"):]]


def fit(s, path, avail, maxw, lines, max_size=.30):
    """排成一行或兩行時，字最大可以多大。"""
    tok = _tokens(s)
    if lines == 1:
        return min(max_size, maxw * .86, avail / _measure(tok, path))
    return min(max_size, maxw * .47, avail / max(_measure(c, path) for c in _split(tok, path))) if len(tok) > 1 else 0


def vtext(s, path, u, v_top, v_bot, maxw, M, m, lift=.004, max_size=.30, two_below=.185, center=False, fill=0):
    """直排。單行排不下（字會小於 two_below）就拆兩行，右行先讀。fill：字距最多拉開幾個字級來用滿高度。回傳字級。"""
    avail, tok = v_top - v_bot, _tokens(s)
    size = min(max_size, maxw * .86, avail / _measure(tok, path))
    cols = [tok]
    if size < two_below:
        cols = _split(tok, path)
        size = min(max_size, maxw * .47, avail / max(_measure(c, path) for c in cols))
    f, k = font(path)
    sp = min([fill * size] + [(avail - _measure(c, path) * size) / max(1, len(c) - 1) for c in cols]) if fill else 0
    for ci, col in enumerate(cols):
        cu = u if len(cols) == 1 else u + (.52 if ci == 0 else -.52) * size
        v = v_top - ((avail - _measure(col, path) * size - sp * (len(col) - 1)) / 2 if center and len(cols) == 1 else 0)
        for kind, t in col:
            if kind == "gap":
                v -= .35 * size + sp
            elif kind == "up":
                fit = 1 if len(t) == 1 else min(1, .95 / text_width(t, path))
                _text(t, f, size * k * fit, M @ Matrix.Translation((cu, v - (.5 + .37 * fit) * size, lift)), m, "CENTER")
                v -= size + sp
            else:                                 # 英文與括號順時針轉 90 度
                L = text_width(t, path) if kind == "run" else .62
                T = Matrix.Translation((cu - .36 * size, v - (.06 if kind == "run" else -.19) * size, lift)) @ Matrix.Rotation(-math.pi / 2, 4, "Z")
                _text(t, f, size * k, M @ T, m, "LEFT")
                v -= (L + (.12 if kind == "run" else 0)) * size + sp
    return size


# ---------- 弧面 ----------
def mark():
    return len(_group)


def bend(start, R, cx, cy, cuts=28):
    """把 mark() 之後加的平面圖樣與字（座標 u、v、離面高度）包到直立圓柱面上，u 是沿弧面走的距離。"""
    import bmesh
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    for n in range(start, len(_group)):
        o = _group[n]
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        me.transform(o.matrix_world)
        bm = bmesh.new(); bm.from_mesh(me)
        us = [v.co.x for v in bm.verts]
        for i in range(1, cuts):                              # 先切成細直條，彎的時候才貼得住
            u = R * math.pi * (i / cuts - .5)
            if min(us) < u < max(us):
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(u, 0, 0), plane_no=(1, 0, 0))
        for v in bm.verts:
            u, h, l = v.co
            v.co = (cx + (R + l) * math.sin(u / R), cy - (R + l) * math.cos(u / R), h)
        bm.to_mesh(me); bm.free()
        for p in me.polygons:
            p.use_smooth = True
        d = o.data
        new = bpy.data.objects.new("w", me)
        bpy.context.scene.collection.objects.link(new)
        bpy.data.objects.remove(o)
        (bpy.data.meshes if isinstance(d, bpy.types.Mesh) else bpy.data.curves).remove(d)
        _group[n] = new


def sheet(rows, m):
    """一排一排的點連成一張平滑的面。"""
    n = len(rows[0])
    f = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n - 1)]
    return mesh([p for r in rows for p in r], f, m, True)


# ---------- 輸出 ----------
def bounds():
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    us, vs = [], []
    for o in _group:
        e = o.evaluated_get(dg)
        for c in e.bound_box:
            p = e.matrix_world @ Vector(c)
            us.append(p.x); vs.append(p.y * SIN + p.z * COS)
    return min(us), min(vs), max(us), max(vs)


def shoot(path, window=None, pad=.03):
    """window＝(u0, v0, u1, v1)，不給就剛好框住這一組。回傳 manifest 一筆（CSS px）。"""
    u0, v0, u1, v1 = window or bounds()
    if not window:
        u0, v0, u1, v1 = u0 - pad, v0 - pad, u1 + pad, v1 + pad
    W, H = math.ceil((u1 - u0) * PPU - 1e-6), math.ceil((v1 - v0) * PPU - 1e-6)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    sc.camera.data.ortho_scale = max(W, H) / PPU
    cu, cv = u0 + W / PPU / 2, v1 - H / PPU / 2
    back = Vector((0, -COS, SIN))
    sc.camera.location = Vector((cu, cv * SIN, cv * COS)) + back * 30
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return dict(w=round(W / SCALE, 2), h=round(H / SCALE, 2), ax=round(-u0 * 100, 2), ay=round(v1 * 100, 2))


def place(R):
    bpy.context.view_layer.update()
    for o in _group:
        o.matrix_world = R @ o.matrix_world


def clear():
    for o in list(_group):
        d = o.data
        bpy.data.objects.remove(o)
        (bpy.data.meshes if isinstance(d, bpy.types.Mesh) else bpy.data.curves).remove(d)
    _group.clear()
