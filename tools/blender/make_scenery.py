# 藍軍突擊：用 Blender 產生跑道兩旁的場景裝飾（assets/scenery.glb）
# 執行：blender -b --python tools/blender/make_scenery.py -- <輸出資料夾> [預覽圖.png]
#
# 每區一種，物件名字固定（對應 config.js THEMES 的 deco）：
#   city 夜城大樓、cactus 沙漠仙人掌、tree 森林圓樹、pine 雪原松樹、lava 火山岩、
#   coral 深海珊瑚、neon 霓虹大樓、cloud 天空雲朵、ruin 廢墟斷牆、spire 魔王城尖塔
# 頂點色是真的顏色；遊戲裡再乘上每個的 decoCol 微調色（city/neon 的白色部分會被染成該色）。
# 腳底在原點、Z 朝上。city、neon 是 1×1×1 的單位方塊（遊戲裡會拉高成不同高度），其他是實際大小。
import bpy, bmesh, sys, os, math, random
from mathutils import Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '.'
PREVIEW = argv[1] if len(argv) > 1 else None
random.seed(7)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def shade(o, c):
    attr = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for d in attr.data: d.color = (*c, 1.0)

def finalize(o, loc, size, rot, c):
    o.scale = size
    o.rotation_euler = [math.radians(a) for a in rot]
    o.location = loc
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    shade(o, c)
    return o

def prim(kind, c, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), **kw):
    if kind == 'box': bpy.ops.mesh.primitive_cube_add(size=1)
    elif kind == 'ico': bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=kw.get('sub', 1), radius=0.5)
    elif kind == 'cyl': bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get('seg', 8), radius=0.5, depth=1)
    elif kind == 'cone': bpy.ops.mesh.primitive_cone_add(vertices=kw.get('seg', 7), radius1=0.5, radius2=0.5 * kw.get('top', 0), depth=1)
    o = bpy.context.active_object
    if kw.get('jitter'):   # 石頭類：頂點隨機推一推，比較自然
        for v in o.data.vertices: v.co *= 1 + (random.random() - 0.5) * kw['jitter']
    return finalize(o, loc, size, rot, c)

def loft(rings, c, seg=8):
    """rings: [(z, 半徑, x偏移, y偏移)]，半徑 0 收成尖點"""
    me = bpy.data.meshes.new('loft'); bm = bmesh.new()
    loops = []
    for (z, r, xo, yo) in rings:
        if r <= 0: loops.append([bm.verts.new((xo, yo, z))])
        else: loops.append([bm.verts.new((xo + r * math.cos(2 * math.pi * i / seg), yo + r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(loops, loops[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            elif len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    if len(loops[0]) > 1: bm.faces.new(list(reversed(loops[0])))
    if len(loops[-1]) > 1: bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('loft', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    return finalize(o, (0, 0, 0), (1, 1, 1), (0, 0, 0), c)

def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name; o.data.name = name
    for poly in o.data.polygons: poly.use_smooth = False
    bpy.ops.object.select_all(action='DESELECT')
    return o

def windows(P, w, d, h, rows, cols, lit, dark, lit_p, inset=0.501):
    """在 w×d×h 的方塊四面貼窗戶（亮/暗隨機）"""
    for face in range(4):
        ang = face * 90
        span = w if face % 2 == 0 else d
        dist = (d if face % 2 == 0 else w) * inset
        for r in range(rows):
            for k in range(cols):
                u = (k + 0.5) / cols - 0.5
                z = h * (0.12 + 0.8 * (r + 0.5) / rows)
                x, y = u * span * 0.8, -dist
                ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
                P.append(prim('box', lit if random.random() < lit_p else dark,
                              (x * ca - y * sa, x * sa + y * ca, z),
                              (span * 0.8 / cols * 0.6, 0.02, h * 0.8 / rows * 0.55), (0, 0, ang)))

# ------------------------------------------------------------ 10 種裝飾
def city():
    P = [prim('box', (0.86, 0.88, 0.92), (0, 0, 0.5), (1, 1, 1))]
    windows(P, 1, 1, 1, 5, 3, (1.0, 0.86, 0.45), (0.3, 0.36, 0.5), 0.35)
    P.append(prim('box', (0.6, 0.63, 0.7), (0, 0, 1.01), (1.06, 1.06, 0.03)))     # 屋頂邊
    P.append(prim('box', (0.7, 0.72, 0.76), (0.2, 0.15, 1.05), (0.25, 0.25, 0.07)))   # 冷氣機
    return join('city', P)

def cactus():
    G = (0.3, 0.62, 0.32)
    P = [loft([(0, 0.2, 0, 0), (1.5, 0.19, 0, 0), (1.65, 0.12, 0, 0), (1.72, 0, 0, 0)], G, seg=8)]
    for sx, h0, h1 in ((1, 0.6, 1.2), (-1, 0.85, 1.35)):
        P.append(prim('cyl', G, (sx * 0.28, 0, h0), (0.22, 0.22, 0.42), (0, 90, 0)))
        P.append(loft([(h0 - 0.08, 0.11, sx * 0.46, 0), (h1, 0.1, sx * 0.46, 0), (h1 + 0.1, 0, sx * 0.46, 0)], G, seg=7))
    P.append(prim('ico', (1.0, 0.5, 0.62), (0, 0, 1.74), (0.16, 0.16, 0.1)))   # 頂上的花
    for k in range(3):
        a = k * 2.2
        P.append(prim('ico', (0.78, 0.6, 0.42), (math.cos(a) * 0.45, math.sin(a) * 0.45, 0.06), (0.26, 0.22, 0.16), jitter=0.3))
    return join('cactus', P)

def tree():
    P = [loft([(0, 0.17, 0, 0), (0.9, 0.11, 0, 0), (1.2, 0.08, 0, 0)], (0.48, 0.32, 0.2), seg=6)]
    for (x, y, z, s, c) in ((0, 0, 1.55, 1.25, (0.32, 0.66, 0.3)), (0.35, 0.15, 1.3, 0.85, (0.38, 0.74, 0.34)),
                            (-0.3, -0.2, 1.35, 0.9, (0.27, 0.58, 0.28)), (0.05, -0.05, 2.05, 0.8, (0.42, 0.78, 0.36))):
        P.append(prim('ico', c, (x, y, z), (s, s, s * 0.9), jitter=0.15))
    return join('tree', P)

def pine():
    P = [prim('cyl', (0.42, 0.28, 0.18), (0, 0, 0.3), (0.22, 0.22, 0.6), seg=6)]
    for k, (z, r, h) in enumerate(((0.55, 0.85, 1.0), (1.15, 0.65, 0.85), (1.7, 0.45, 0.75))):
        P.append(prim('cone', (0.13, 0.4, 0.3), (0, 0, z + h / 2), (r * 2, r * 2, h)))
        P.append(prim('cone', (0.97, 0.99, 1.0), (0, 0, z + h * 0.72), (r * 1.25, r * 1.25, h * 0.58)))   # 雪
    P.append(prim('ico', (0.95, 0.97, 1.0), (0, 0, 0.02), (1.3, 1.3, 0.22), sub=1))   # 地上的雪堆
    return join('pine', P)

def lava():
    D = (0.26, 0.2, 0.2)
    P = [prim('ico', D, (0, 0, 0.45), (1.3, 1.1, 1.0), jitter=0.35),
         prim('ico', (0.32, 0.24, 0.22), (0.6, 0.3, 0.25), (0.7, 0.6, 0.55), jitter=0.35)]
    for k in range(5):   # 發光的岩漿裂縫
        a = k * 1.3
        P.append(prim('box', (1.0, 0.5, 0.1), (math.cos(a) * 0.55, math.sin(a) * 0.48, 0.35 + (k % 3) * 0.15), (0.05, 0.05, 0.4), (25, 0, math.degrees(a))))
    P.append(prim('cyl', (1.0, 0.42, 0.08), (-0.55, -0.45, 0.01), (0.7, 0.5, 0.03), seg=8))   # 岩漿池
    P.append(prim('cyl', (1.0, 0.75, 0.2), (-0.55, -0.45, 0.02), (0.4, 0.28, 0.03), seg=8))
    return join('lava', P)

def coral():
    P = []
    PINK, ORANGE, KELP = (1.0, 0.5, 0.62), (1.0, 0.62, 0.35), (0.28, 0.68, 0.5)
    for k in range(5):   # 鹿角珊瑚
        a = k * 1.25; r = 0.12 + 0.05 * (k % 2)
        x, y = math.cos(a) * 0.25, math.sin(a) * 0.25
        tip = (x * 2.2, y * 2.2, 0.75 + 0.2 * (k % 3))
        P.append(loft([(0, r, x * 0.3, y * 0.3), (tip[2] * 0.6, r * 0.7, x * 1.4, y * 1.4), (tip[2], 0.04, tip[0], tip[1])], PINK if k % 2 else ORANGE, seg=6))
    for k in range(3):   # 海草，彎彎的
        a = k * 2.1 + 0.5
        bx, by = math.cos(a) * 0.6, math.sin(a) * 0.6
        P.append(loft([(0, 0.07, bx, by), (0.5, 0.06, bx + 0.12, by), (1.0, 0.05, bx - 0.08, by), (1.5, 0.03, bx + 0.1, by), (1.8, 0, bx, by)], KELP, seg=5))
    P.append(prim('ico', (0.92, 0.84, 0.64), (0, 0, 0.02), (1.4, 1.2, 0.2), sub=1))   # 沙堆
    return join('coral', P)

def neon():
    P = [prim('box', (0.2, 0.18, 0.28), (0, 0, 0.5), (1, 1, 1))]
    for k in range(4):   # 發光橫條（白色，遊戲裡染成霓虹色）
        P.append(prim('box', (1, 1, 1), (0, 0, 0.18 + k * 0.22), (1.03, 1.03, 0.025)))
    windows(P, 1, 1, 1, 4, 2, (1, 1, 1), (0.35, 0.3, 0.45), 0.5, inset=0.503)
    P.append(prim('box', (1, 1, 1), (0, -0.53, 0.88), (0.5, 0.05, 0.16)))   # 招牌
    P.append(prim('cyl', (0.5, 0.5, 0.55), (0, 0, 1.12), (0.03, 0.03, 0.25), seg=4))   # 天線
    return join('neon', P)

def cloud():
    P = []
    for (x, y, z, s, c) in ((0, 0, 0.45, 1.1, (1, 1, 1)), (0.6, 0.1, 0.35, 0.8, (0.95, 0.97, 1)), (-0.6, -0.05, 0.35, 0.85, (0.97, 0.98, 1)),
                            (0.2, 0.35, 0.7, 0.7, (1, 1, 1)), (-0.25, -0.3, 0.6, 0.65, (0.93, 0.95, 1))):
        P.append(prim('ico', c, (x, y, z), (s, s, s * 0.75), sub=2))
    return join('cloud', P)

def ruin():
    S, S2, IVY = (0.76, 0.73, 0.66), (0.66, 0.63, 0.57), (0.36, 0.56, 0.3)
    P = []
    heights = [5, 4, 3, 4, 2]   # 斷牆：每一列的磚數，參差不齊
    for col, n in enumerate(heights):
        for r in range(n):
            P.append(prim('box', S if (col + r) % 2 else S2, ((col - 2) * 0.34 + (0.08 if r % 2 else 0), 0, 0.15 + r * 0.3), (0.32, 0.36, 0.28)))
    P.append(prim('cyl', S, (1.15, 0.35, 0.6), (0.36, 0.36, 1.2), seg=8))   # 斷掉的柱子
    P.append(prim('cyl', S2, (1.15, 0.35, 1.25), (0.42, 0.42, 0.1), seg=8))
    P.append(prim('cyl', S, (0.6, 0.75, 0.15), (0.3, 0.3, 0.8), (90, 0, 30), seg=8))   # 倒在地上的柱子
    for k in range(4):   # 藤蔓
        P.append(prim('box', IVY, (-0.6 + k * 0.3, -0.19, 0.5 + (k % 2) * 0.35), (0.22, 0.02, 0.5)))
    for k in range(3):   # 碎石
        P.append(prim('ico', S2, (-0.3 + k * 0.5, -0.45, 0.05), (0.2, 0.18, 0.12), jitter=0.4))
    return join('ruin', P)

def spire():
    ST, ROOF, WIN = (0.3, 0.22, 0.36), (0.48, 0.14, 0.32), (1.0, 0.45, 0.72)
    P = [prim('cyl', (0.24, 0.18, 0.28), (0, 0, 0.15), (1.3, 1.3, 0.3), seg=6),
         prim('cyl', ST, (0, 0, 1.25), (0.85, 0.85, 2.0), seg=6),
         prim('cone', ROOF, (0, 0, 2.75), (1.15, 1.15, 1.1), seg=6),
         prim('cyl', (0.2, 0.15, 0.22), (0, 0, 3.4), (0.03, 0.03, 0.3), seg=4),
         prim('box', (0.9, 0.2, 0.35), (0.12, 0, 3.48), (0.22, 0.02, 0.12))]   # 小旗子
    for k in range(3):
        a = k * 120 + 30
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        P.append(prim('box', WIN, (ca * 0.37, sa * 0.37, 1.0 + k * 0.45), (0.06, 0.14, 0.3), (0, 0, a)))
    for k in range(6):   # 底座的尖刺
        a = k * 60
        P.append(prim('cone', ROOF, (math.cos(math.radians(a)) * 0.62, math.sin(math.radians(a)) * 0.62, 0.45), (0.14, 0.14, 0.4), seg=4))
    return join('spire', P)

BUILDERS = [city, cactus, tree, pine, lava, coral, neon, cloud, ruin, spire]

reset()
objs = []
for b in BUILDERS:
    o = b()
    print(f'[deco] {o.name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris')
    objs.append(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'scenery.glb'), export_format='GLB', use_selection=True,
                          export_vertex_color='ACTIVE', export_materials='NONE',
                          export_normals=True, export_texcoords=False, export_yup=True)

if PREVIEW:
    mat = bpy.data.materials.new('m')
    if not mat.node_tree: mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None) or nt.nodes.new('ShaderNodeBsdfPrincipled')
    out = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    nt.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    for i, o in enumerate(objs):
        o.data.materials.append(mat)
        o.location = ((i % 5) * 3.0 - 6.0, (i // 5) * 3.5, 0)
        if o.name in ('city', 'neon'): o.scale = (1.6, 1.6, 2.6)
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(55), 0, math.radians(25)))
    bpy.context.active_object.data.energy = 3
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w
    if not w.node_tree: w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground')
    bg.inputs[0].default_value = (0.65, 0.75, 0.9, 1)
    bpy.ops.object.camera_add(location=(0, -12, 7), rotation=(math.radians(65), 0, 0))
    sc.camera = bpy.context.active_object; sc.camera.data.lens = 28
    sc.render.resolution_x, sc.render.resolution_y = 1400, 800
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
