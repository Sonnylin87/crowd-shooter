# 藍軍突擊：用 Blender 產生魔王零件庫（assets/boss_parts.glb）
# 執行：blender -b --python tools/blender/make_boss_parts.py -- <輸出資料夾> [預覽圖.png]
#
# 魔王每關依 config 的 look 組裝（game.js 的 buildBoss），這裡做的是「零件」，每個零件一個物件、名字固定：
#   body_box / body_round / body_capsule / belt / head_box / head_round / head_cone / horn / crown /
#   arm / fist_box / fist_round / fist_spike / pad / back_spike / tail / tail_tip
# 每個零件的大小跟 game.js 原本的幾何體一樣（參數 = 1 時），中心在原點，臉朝 Blender -Y（three.js +Z），
# 遊戲裡再依 look 縮放。顏色 = 頂點色（灰階）× 材質色（魔王主色／深色／皇冠金）。
import bpy, bmesh, sys, os, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '.'
PREVIEW = argv[1] if len(argv) > 1 else None

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def shade(o, v):
    attr = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for d in attr.data: d.color = (v, v, v, 1.0)

def finalize(o, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), v=1.0, bevel=0):
    o.scale = size
    o.rotation_euler = [math.radians(a) for a in rot]
    o.location = loc
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if bevel:
        m = o.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = 1; m.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier='bev')
    shade(o, v)
    return o

def prim(kind, v=1.0, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), bevel=0, **kw):
    if kind == 'box': bpy.ops.mesh.primitive_cube_add(size=1)
    elif kind == 'sphere': bpy.ops.mesh.primitive_uv_sphere_add(segments=kw.get('seg', 12), ring_count=kw.get('rings', 8), radius=0.5)
    elif kind == 'ico': bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=kw.get('sub', 2), radius=0.5)
    elif kind == 'cyl': bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get('seg', 12), radius=0.5, depth=1)
    elif kind == 'cone': bpy.ops.mesh.primitive_cone_add(vertices=kw.get('seg', 8), radius1=0.5, radius2=kw.get('top', 0), depth=1)
    elif kind == 'torus': bpy.ops.mesh.primitive_torus_add(major_segments=kw.get('seg', 16), minor_segments=6, major_radius=0.5, minor_radius=kw.get('minor', 0.08))
    return finalize(bpy.context.active_object, loc, size, rot, v, bevel)

def loft(rings, seg=10, v=1.0, cap_bottom=True):
    """rings: [(z, 半徑, x偏移, y偏移), ...] 由下往上；半徑 0 的一端收成尖點"""
    me = bpy.data.meshes.new('loft'); bm = bmesh.new()
    loops = []
    for (z, r, xo, yo) in rings:
        if r <= 0:
            loops.append([bm.verts.new((xo, yo, z))])
        else:
            loops.append([bm.verts.new((xo + r * math.cos(2 * math.pi * i / seg), yo + r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(loops, loops[1:]):
        if len(a) == 1 and len(b) == 1: continue
        for i in range(seg):
            j = (i + 1) % seg
            if len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
            elif len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
            else: bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom and len(loops[0]) > 1: bm.faces.new(list(reversed(loops[0])))
    if len(loops[-1]) > 1: bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('loft', me)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    return finalize(o, v=v)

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

FRONT = -1   # 臉朝 -Y

# ------------------------------------------------------------ 身體
def body_box():   # 1.7 × 1.3 × 2.2（寬、厚、高）
    P = [prim('box', 1.0, size=(1.7, 1.3, 2.2), bevel=0.14)]
    for sx in (-1, 1):   # 胸肌
        P.append(prim('box', 0.85, loc=(sx * 0.4, FRONT * 0.62, 0.55), size=(0.72, 0.16, 0.6), bevel=0.06))
    for r in range(3):   # 腹肌 2×3
        for sx in (-1, 1):
            P.append(prim('box', 0.8, loc=(sx * 0.2, FRONT * 0.62, 0.0 - r * 0.32), size=(0.32, 0.1, 0.26), bevel=0.04))
    P.append(prim('box', 0.7, loc=(0, 0.05, 1.12), size=(1.2, 0.9, 0.14), bevel=0.04))   # 脖子護圈
    return join('body_box', P)

def body_round():   # 直徑 2.2 的胖肚子
    P = [prim('ico', 1.0, size=(2.2, 2.2, 2.2), sub=2)]
    P.append(prim('ico', 0.82, loc=(0, FRONT * 0.62, -0.25), size=(1.3, 0.8, 1.2), sub=2))   # 肚皮
    P.append(prim('sphere', 0.5, loc=(0, FRONT * 1.0, -0.3), size=(0.14, 0.08, 0.14), seg=6, rings=4))   # 肚臍
    for k in range(3):   # 背上鱗片
        P.append(prim('cone', 0.7, loc=(0, 0.95 - k * 0.05, 0.5 - k * 0.45), size=(0.4, 0.4, 0.35), rot=(-70, 0, 0), seg=4))
    return join('body_round', P)

def body_capsule():   # 半徑 0.9、總高 3.0
    rings = [(-1.5, 0, 0, 0), (-1.35, 0.5, 0, 0), (-1.1, 0.8, 0, 0), (-0.6, 0.9, 0, 0), (0.0, 0.86, 0, 0),
             (0.6, 0.92, 0, 0), (1.1, 0.8, 0, 0), (1.35, 0.5, 0, 0), (1.5, 0, 0, 0)]
    P = [loft(rings, seg=12, v=1.0)]
    for k in range(3):   # 胸前肋骨甲片
        P.append(prim('box', 0.72, loc=(0, FRONT * (0.8 - abs(k - 1) * 0.02), 0.55 - k * 0.38), size=(1.0 - abs(k - 1) * 0.15, 0.2, 0.2), bevel=0.05))
    return join('body_capsule', P)

def belt():   # 半徑 0.95、高 0.25
    P = [prim('cyl', 1.0, size=(1.9, 1.9, 0.25), seg=16)]
    P.append(prim('box', 0.45, loc=(0, FRONT * 0.97, 0), size=(0.42, 0.1, 0.32), bevel=0.03))   # 皮帶扣
    for k in range(6):   # 鉚釘
        a = math.radians(-90 + (k - 2.5) * 28)
        P.append(prim('sphere', 0.5, loc=(math.cos(a) * 0.97, math.sin(a) * 0.97, 0), size=(0.07, 0.07, 0.07), seg=6, rings=4))
    return join('belt', P)

# ------------------------------------------------------------ 頭（hs = 1）
def brow_and_jaw(P, front, w, browZ, jawZ):
    P.append(prim('box', 0.6, loc=(0, FRONT * front, browZ), size=(w, 0.22, 0.16), rot=(0, 0, 0), bevel=0.04))   # 眉骨
    P.append(prim('box', 0.25, loc=(0, FRONT * (front - 0.02), jawZ), size=(w * 0.6, 0.12, 0.1)))               # 嘴縫
    for sx in (-1, 1):   # 獠牙（往上）
        P.append(prim('cone', 0.55, loc=(sx * w * 0.24, FRONT * (front + 0.02), jawZ + 0.12), size=(0.12, 0.12, 0.26), seg=5))

def head_box():   # 1.7 × 1.5 × 1.5
    P = [prim('box', 1.0, size=(1.7, 1.5, 1.5), bevel=0.12)]
    P.append(prim('box', 0.9, loc=(0, FRONT * 0.6, -0.55), size=(1.3, 0.5, 0.5), bevel=0.06))   # 下巴往前凸
    brow_and_jaw(P, 0.78, 1.3, 0.38, -0.42)
    for sx in (-1, 1): P.append(prim('box', 0.75, loc=(sx * 0.9, 0, 0), size=(0.14, 0.4, 0.5), bevel=0.04))   # 耳朵
    return join('head_box', P)

def head_round():   # 半徑 1
    P = [prim('ico', 1.0, size=(2, 2, 2), sub=2)]
    P.append(prim('ico', 0.9, loc=(0, FRONT * 0.55, -0.5), size=(1.2, 0.8, 0.7), sub=1))   # 嘴巴前凸
    brow_and_jaw(P, 0.86, 1.2, 0.32, -0.5)
    for sx in (-1, 1): P.append(prim('cone', 0.75, loc=(sx * 0.95, 0, 0.15), size=(0.35, 0.35, 0.5), rot=(0, sx * 70, 0), seg=4))   # 尖耳
    return join('head_round', P)

def head_cone():   # 底半徑 1.05、高 2.1（中心在原點）
    P = [prim('cone', 1.0, size=(2.1, 2.1, 2.1), seg=10)]
    P.append(prim('cyl', 0.6, loc=(0, 0, 0.05), size=(1.3, 1.3, 0.14), seg=10))   # 眉環
    P.append(prim('box', 0.25, loc=(0, FRONT * 0.82, -0.6), size=(0.8, 0.12, 0.1)))
    for sx in (-1, 1):
        P.append(prim('cone', 0.55, loc=(sx * 0.3, FRONT * 0.88, -0.5), size=(0.12, 0.12, 0.24), seg=5))
    return join('head_cone', P)

# ------------------------------------------------------------ 頭飾
def horn():   # 高 1、底半徑 0.13，中心在原點，往 +X 彎（左邊的遊戲裡轉 180°）
    n = 6
    rings = [(-0.5 + t / n, 0.13 * (1 - t / n) ** 0.9, 0.22 * (t / n) ** 2, 0) for t in range(n + 1)]
    P = [loft(rings, seg=8, v=1.0)]
    P.append(prim('torus', 0.6, loc=(0, 0, -0.38), size=(0.3, 0.3, 0.6), minor=0.12, seg=10))   # 底部環
    return join('horn', P)

def crown():   # 環半徑 0.75、高 0.22，五根尖（遊戲裡用金色材質）
    P = [prim('cyl', 1.0, size=(1.5, 1.5, 0.22), seg=15)]
    P.append(prim('torus', 0.7, loc=(0, 0, -0.1), size=(1.55, 1.55, 0.6), minor=0.05, seg=20))
    for k in range(5):
        a = k / 5 * math.pi * 2
        x, y = math.sin(a) * 0.7, -math.cos(a) * 0.7
        P.append(prim('cone', 1.0, loc=(x, y, 0.28), size=(0.2, 0.2, 0.38), seg=6))
        P.append(prim('ico', 0.55, loc=(x * 1.08, y * 1.08, 0.0), size=(0.12, 0.12, 0.12), sub=1))   # 寶石
    return join('crown', P)

# ------------------------------------------------------------ 手
def arm():   # 半徑約 0.3、總高 1.7（遊戲裡依 armL 拉長）
    rings = [(-0.85, 0, 0, 0), (-0.8, 0.2, 0, 0), (-0.62, 0.27, 0, 0), (-0.35, 0.3, 0, 0.02), (-0.08, 0.23, 0, 0),
             (0.15, 0.29, 0, -0.03), (0.42, 0.34, 0, -0.04), (0.65, 0.3, 0, 0), (0.8, 0.2, 0, 0), (0.85, 0, 0, 0)]
    P = [loft(rings, seg=10, v=1.0)]
    P.append(prim('cyl', 0.55, loc=(0, 0, -0.55), size=(0.62, 0.62, 0.22), seg=10, bevel=0.02))   # 護腕
    return join('arm', P)

def fist_box():   # 0.7 立方
    P = [prim('box', 1.0, size=(0.7, 0.7, 0.7), bevel=0.08)]
    for sx in (-1, 1):
        for sz in (-1, 1):
            P.append(prim('cone', 0.55, loc=(sx * 0.17, FRONT * 0.36, sz * 0.17), size=(0.14, 0.14, 0.2), rot=(90 * FRONT * -1, 0, 0), seg=4))
    return join('fist_box', P)

def fist_round():   # 半徑 0.42
    P = [prim('ico', 1.0, size=(0.84, 0.84, 0.84), sub=1)]
    for k in range(4):   # 指節
        P.append(prim('ico', 0.75, loc=((k - 1.5) * 0.17, FRONT * 0.34, 0.12), size=(0.2, 0.2, 0.2), sub=1))
    return join('fist_round', P)

def fist_spike():   # 半徑 0.46 的狼牙球
    P = [prim('ico', 1.0, size=(0.92, 0.92, 0.92), sub=1)]
    for v in bpy.data.objects[P[0].name].data.vertices:   # 每個頂點長一根刺
        d = v.co.normalized()
        P.append(prim('cone', 0.6, loc=tuple(d * 0.5), size=(0.16, 0.16, 0.32),
                      rot=tuple(math.degrees(a) for a in d.to_track_quat('Z', 'Y').to_euler()), seg=4))
    return join('fist_spike', P)

def pad():   # 肩甲：半球半徑 0.45，底面在原點、往上鼓；往 +X 那側有尖刺
    rings = [(0, 0.45, 0, 0), (0.12, 0.43, 0, 0), (0.24, 0.38, 0, 0), (0.34, 0.28, 0, 0), (0.42, 0.15, 0, 0), (0.45, 0, 0, 0)]
    P = [loft(rings, seg=12, v=1.0)]
    P.append(prim('torus', 0.6, loc=(0, 0, 0.03), size=(0.95, 0.95, 0.8), minor=0.06, seg=14))
    P.append(prim('cone', 0.5, loc=(0.18, 0, 0.5), size=(0.16, 0.16, 0.4), rot=(0, 25, 0), seg=5))
    return join('pad', P)

# ------------------------------------------------------------ 背刺、尾巴
def back_spike():   # 底半徑 0.16、高 0.55，中心在原點，稍微往後彎
    n = 4
    rings = [(-0.275 + 0.55 * t / n, 0.16 * (1 - t / n), 0, 0.08 * (t / n) ** 2) for t in range(n + 1)]
    return join('back_spike', [loft(rings, seg=6, v=1.0)])

def tail():   # 半徑 0.16、總長 1.42（中心在原點，沿 Z），一節一節
    rings = [(-0.71, 0, 0, 0)]
    for k in range(6):
        z = -0.6 + k * 0.24
        rings += [(z, 0.17 - k * 0.012, 0, 0), (z + 0.12, 0.13 - k * 0.012, 0, 0)]
    rings += [(0.71, 0, 0, 0)]
    return join('tail', [loft(rings, seg=8, v=1.0)])

def tail_tip():   # 箭頭形，半徑 0.2、高 0.4
    P = [prim('cone', 1.0, size=(0.4, 0.14, 0.4), seg=4)]
    return join('tail_tip', P)

BUILDERS = [body_box, body_round, body_capsule, belt, head_box, head_round, head_cone, horn, crown,
            arm, fist_box, fist_round, fist_spike, pad, back_spike, tail, tail_tip]

reset()
objs = []
for b in BUILDERS:
    o = b()
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f'[part] {o.name}: {tris} tris')
    objs.append(o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'boss_parts.glb'), export_format='GLB', use_selection=True,
                          export_vertex_color='ACTIVE', export_materials='NONE',
                          export_normals=True, export_texcoords=False, export_yup=True)

# ------------------------------------------------------------ 預覽圖：所有零件排一排，套魔王紅
if PREVIEW:
    mat = bpy.data.materials.new('m')
    if not mat.node_tree: mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None) or nt.nodes.new('ShaderNodeBsdfPrincipled')
    out = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    vc = nt.nodes.new('ShaderNodeVertexColor')
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1; mix.inputs[7].default_value = (0.56, 0.02, 0.02, 1)
    nt.links.new(vc.outputs['Color'], mix.inputs[6]); nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    for i, o in enumerate(objs):
        o.data.materials.append(mat)
        o.location = ((i % 6) * 2.6 - 6.5, 0, 5 - (i // 6) * 2.8)
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(60), 0, math.radians(20)))
    bpy.context.active_object.data.energy = 3
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w
    if not w.node_tree: w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground')
    bg.inputs[0].default_value = (0.6, 0.7, 0.85, 1)
    bpy.ops.object.camera_add(location=(0, -16, 2.2), rotation=(math.radians(90), 0, 0))
    sc.camera = bpy.context.active_object; sc.camera.data.type = 'ORTHO'; sc.camera.data.ortho_scale = 16.5
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
