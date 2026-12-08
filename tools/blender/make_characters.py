# 藍軍突擊：用 Blender 產生小兵模型（低多邊形、頂點色）
# 執行：blender -b --python tools/blender/make_characters.py -- <輸出資料夾> [預覽圖.png]
#
# 顏色規則：遊戲裡每隻小兵的顏色 = 頂點色 × 隊伍顏色（藍/紅、受擊白、倒地灰）
#   頂點色 1.0（白）= 完整隊伍色；0.6 = 深一點的隊伍色；0.1 = 接近黑（槍、靴子、面罩）
# 座標：腳底在原點，身高約 0.85（跟原本膠囊小人一樣），臉朝 Blender -Y（匯出後是 three.js +Z）
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else '.'
PREVIEW = argv[1] if len(argv) > 1 else None
H = 0.85   # 目標身高

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def shade(obj, v):
    """整個物件塗上頂點色：v 是灰階數字，或 (r, g, b)（阿布用真的顏色）"""
    me = obj.data
    attr = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    c = (v, v, v) if isinstance(v, (int, float)) else v
    for d in attr.data:
        d.color = (*c, 1.0)

def part(kind, v, loc, size, rot=(0, 0, 0), limb=0, pivot=0.0, **kw):
    """kind: box / sphere / cyl / cone；size 是 (x, y, z) 尺寸
    limb：走路動畫用，±1＝左右腿、±2＝左右手臂（正負＝哪一邊），pivot＝擺動的關節高度（髖、肩）"""
    if kind == 'box':
        bpy.ops.mesh.primitive_cube_add(size=1)
    elif kind == 'sphere':
        bpy.ops.mesh.primitive_uv_sphere_add(segments=kw.get('seg', 8), ring_count=kw.get('rings', 5), radius=0.5)
    elif kind == 'ico':
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.5)
    elif kind == 'cyl':
        bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get('seg', 6), radius=0.5, depth=1)
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=kw.get('seg', 5), radius1=0.5, radius2=0.5 * kw.get('top', 0), depth=1)
    o = bpy.context.active_object
    o.scale = size
    o.rotation_euler = [math.radians(a) for a in rot]
    o.location = loc
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    shade(o, v)
    # 自訂屬性（底線開頭才會匯出到 glTF）：three.js 讀成 _limb、_pivot，shader 用來擺動手腳
    for name, val in (('_LIMB', float(limb)), ('_PIVOT', float(pivot))):
        a = o.data.attributes.new(name, 'FLOAT', 'POINT')
        for d in a.data: d.value = val
    return o

def finish(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    # 縮到目標身高、腳底貼地
    zs = [v.co.z for v in o.data.vertices]
    s = H / (max(zs) - min(zs))
    o.data.transform(Matrix.Translation((0, 0, -min(zs))))
    o.data.transform(Matrix.Scale(s, 4))
    # 關節高度跟著一起縮放
    for d in o.data.attributes['_PIVOT'].data: d.value = (d.value - min(zs)) * s
    # 平面著色（低多邊形風格）
    for poly in o.data.polygons: poly.use_smooth = False
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f'[model] {name}: {tris} triangles')
    return o

def export(o, path):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True,
                              export_vertex_color='ACTIVE', export_materials='NONE', export_attributes=True,
                              export_normals=True, export_texcoords=False, export_yup=True)

# ------------------------------------------------------------ 藍軍士兵
def build_ally():
    P = []
    # 靴子、腿
    for sx in (-1, 1):
        P.append(part('box', 0.12, (sx * 0.13, -0.03, 0.08), (0.17, 0.26, 0.16), limb=sx, pivot=0.7))
        P.append(part('box', 0.55, (sx * 0.13, 0, 0.42), (0.17, 0.19, 0.56), limb=sx, pivot=0.7))
    # 身體（防彈背心）＋腰帶
    P.append(part('box', 1.0, (0, 0, 0.98), (0.5, 0.32, 0.6)))
    P.append(part('box', 0.35, (0, 0, 0.72), (0.52, 0.34, 0.09)))
    P.append(part('box', 0.82, (0, -0.17, 1.02), (0.34, 0.04, 0.3)))   # 胸前護甲
    # 背包
    P.append(part('box', 0.5, (0, 0.24, 1.0), (0.36, 0.16, 0.42)))
    # 手臂（兩手往前握槍）
    P.append(part('box', 0.85, (-0.31, -0.12, 1.06), (0.13, 0.36, 0.14), rot=(-25, 0, 10)))
    P.append(part('box', 0.85, (0.31, -0.14, 1.04), (0.13, 0.4, 0.14), rot=(-15, 0, -12)))
    # 步槍
    P.append(part('box', 0.1, (0.05, -0.42, 1.0), (0.08, 0.72, 0.12)))
    P.append(part('box', 0.1, (0.05, -0.2, 0.9), (0.06, 0.1, 0.16), rot=(15, 0, 0)))   # 彈匣
    # 頭＋頭盔＋面罩
    P.append(part('sphere', 0.75, (0, 0, 1.48), (0.34, 0.34, 0.34), seg=8, rings=5))
    P.append(part('sphere', 1.0, (0, 0.02, 1.56), (0.42, 0.42, 0.34), seg=8, rings=4))
    P.append(part('box', 0.08, (0, -0.16, 1.48), (0.3, 0.06, 0.1)))
    return finish('ally', P)

# ------------------------------------------------------------ 紅軍小怪
def build_enemy():
    P = []
    # 短粗腿＋爪
    for sx in (-1, 1):
        P.append(part('box', 0.6, (sx * 0.17, 0, 0.22), (0.2, 0.22, 0.4), limb=sx, pivot=0.42))
        P.append(part('box', 0.15, (sx * 0.17, -0.06, 0.04), (0.22, 0.3, 0.1), limb=sx, pivot=0.42))
    # 圓胖身體（八角柱）＋肚子
    P.append(part('cyl', 1.0, (0, 0, 0.78), (0.66, 0.54, 0.76), seg=8))
    P.append(part('box', 0.7, (0, -0.24, 0.66), (0.36, 0.08, 0.36)))
    # 肩上尖刺
    for sx in (-1, 1):
        P.append(part('cone', 0.15, (sx * 0.3, 0.05, 1.2), (0.12, 0.12, 0.22), rot=(0, sx * 35, 0)))
    # 手臂垂到前面
    P.append(part('box', 0.85, (-0.4, -0.06, 0.78), (0.16, 0.18, 0.5), rot=(15, 0, -10), limb=-2, pivot=1.0))
    P.append(part('box', 0.85, (0.4, -0.12, 0.84), (0.16, 0.18, 0.46), rot=(40, 0, 10), limb=2, pivot=1.0))
    # 狼牙棒（右手）
    P.append(part('cyl', 0.2, (0.42, -0.38, 0.98), (0.07, 0.07, 0.5), rot=(55, 0, 0), seg=5, limb=2, pivot=1.0))
    P.append(part('ico', 0.12, (0.42, -0.58, 1.14), (0.22, 0.22, 0.22), limb=2, pivot=1.0))
    # 頭（方頭、往前伸）＋角＋眼睛＋嘴
    P.append(part('box', 1.0, (0, -0.1, 1.32), (0.44, 0.38, 0.34)))
    for sx in (-1, 1):
        P.append(part('cone', 0.15, (sx * 0.17, -0.06, 1.6), (0.11, 0.11, 0.3), rot=(-15, sx * 25, 0)))
        P.append(part('box', 0.03, (sx * 0.1, -0.29, 1.37), (0.1, 0.03, 0.06), rot=(0, sx * -15, 0)))
    P.append(part('box', 0.25, (0, -0.29, 1.22), (0.26, 0.03, 0.05)))
    return finish('enemy', P)

# ------------------------------------------------------------ 副官阿布（劇情主角，真的顏色，不乘隊伍色）
def build_abu():
    SKIN, NAVY, BLUE, BOOT = (0.98, 0.8, 0.66), (0.12, 0.2, 0.45), (0.22, 0.45, 0.95), (0.18, 0.12, 0.08)
    P = []
    for sx in (-1, 1):
        P.append(part('box', BOOT, (sx * 0.13, -0.03, 0.08), (0.17, 0.26, 0.16), limb=sx, pivot=0.7))
        P.append(part('box', NAVY, (sx * 0.13, 0, 0.42), (0.17, 0.19, 0.56), limb=sx, pivot=0.7))
    P.append(part('box', BLUE, (0, 0, 0.98), (0.5, 0.32, 0.6)))
    P.append(part('box', (0.35, 0.22, 0.12), (0, 0, 0.72), (0.52, 0.34, 0.09)))     # 皮帶
    P.append(part('box', (1.0, 0.82, 0.25), (0, -0.165, 0.72), (0.1, 0.03, 0.07)))  # 皮帶扣
    P.append(part('box', (0.95, 0.8, 0.25), (-0.13, -0.165, 1.12), (0.08, 0.02, 0.08)))   # 胸前徽章
    # 背上的無線電＋天線（紅色球）
    P.append(part('box', (0.32, 0.38, 0.22), (0, 0.24, 1.0), (0.36, 0.16, 0.44)))
    P.append(part('box', (0.12, 0.12, 0.12), (0.08, 0.33, 1.06), (0.08, 0.02, 0.1)))
    P.append(part('cyl', (0.15, 0.15, 0.15), (0.12, 0.26, 1.48), (0.02, 0.02, 0.6), seg=5))
    P.append(part('sphere', (0.95, 0.2, 0.2), (0.12, 0.26, 1.8), (0.06, 0.06, 0.06), seg=6, rings=4))
    # 左手放下、右手舉起拿珍奶
    P.append(part('box', BLUE, (-0.32, 0, 0.98), (0.13, 0.15, 0.42), rot=(0, 8, 0)))
    P.append(part('sphere', SKIN, (-0.35, 0, 0.74), (0.12, 0.12, 0.12), seg=6, rings=4))
    P.append(part('box', BLUE, (0.33, -0.08, 1.12), (0.13, 0.15, 0.4), rot=(-35, 0, -20)))
    P.append(part('sphere', SKIN, (0.4, -0.2, 1.3), (0.12, 0.12, 0.12), seg=6, rings=4))
    # 珍奶：杯子（上寬下窄）、黑珍珠、白蓋、粉紅吸管
    P.append(part('cone', (0.86, 0.68, 0.48), (0.42, -0.24, 1.4), (0.17, 0.17, 0.3), rot=(180, 0, 0), seg=8, top=0.75))
    for k in range(5):
        a = k * 1.256
        P.append(part('sphere', (0.06, 0.04, 0.04), (0.42 + math.cos(a) * 0.05, -0.24 + math.sin(a) * 0.05, 1.3), (0.045, 0.045, 0.045), seg=5, rings=3))
    P.append(part('cyl', (0.97, 0.97, 0.97), (0.42, -0.24, 1.56), (0.18, 0.18, 0.03), seg=8))
    P.append(part('cyl', (0.95, 0.35, 0.5), (0.45, -0.24, 1.68), (0.025, 0.025, 0.26), rot=(0, 15, 0), seg=5))
    # 頭：臉、眼睛、腮紅、笑嘴
    P.append(part('sphere', SKIN, (0, 0, 1.48), (0.36, 0.34, 0.36), seg=10, rings=6))
    for sx in (-1, 1):
        P.append(part('box', (0.05, 0.05, 0.08), (sx * 0.08, -0.165, 1.5), (0.04, 0.02, 0.07)))
        P.append(part('box', (1.0, 0.55, 0.55), (sx * 0.13, -0.15, 1.43), (0.06, 0.02, 0.03)))
    P.append(part('box', (0.45, 0.12, 0.12), (0, -0.17, 1.4), (0.08, 0.02, 0.025)))
    # 貝雷帽（深藍、歪一邊）＋金色帽徽
    P.append(part('cyl', (0.1, 0.18, 0.5), (0.04, 0.0, 1.64), (0.42, 0.4, 0.08), rot=(0, -12, 0), seg=10))
    P.append(part('sphere', (0.1, 0.18, 0.5), (0.08, 0.0, 1.68), (0.36, 0.34, 0.1), rot=(0, -12, 0), seg=10, rings=4))
    P.append(part('box', (1.0, 0.8, 0.2), (-0.08, -0.17, 1.66), (0.07, 0.02, 0.07), rot=(0, 45, 0)))
    return finish('abu', P)

# ------------------------------------------------------------ 輸出
import os
reset()
a = build_ally()
export(a, os.path.join(OUT, 'ally.glb'))
reset()
e = build_enemy()
export(e, os.path.join(OUT, 'enemy.glb'))
reset()
ab = build_abu()
export(ab, os.path.join(OUT, 'abu.glb'))

# ------------------------------------------------------------ 預覽圖（藍 x3、紅 x3）
if PREVIEW:
    reset()
    sc = bpy.context.scene
    for path, col, xs, rotz in ((os.path.join(OUT, 'ally.glb'), (0.18, 0.48, 1.0), (-1.5, -1.0, -0.5), 180),
                                (os.path.join(OUT, 'enemy.glb'), (0.9, 0.22, 0.21), (0.5, 1.0, 1.5), 0)):
        bpy.ops.import_scene.gltf(filepath=path)
        src = bpy.context.selected_objects[0]
        mat = bpy.data.materials.new('m')
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes['Principled BSDF']
        vc = nt.nodes.new('ShaderNodeVertexColor')
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        mix.inputs[7].default_value = (*col, 1)
        nt.links.new(vc.outputs['Color'], mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.8
        src.data.materials.clear(); src.data.materials.append(mat)
        for i, x in enumerate(xs):
            o = src if i == 0 else src.copy()
            if i: sc.collection.objects.link(o)
            o.location = (x, (i % 2) * 0.3, 0)
            o.rotation_euler = (0, 0, math.radians(rotz + (i - 1) * 25))
    bpy.ops.mesh.primitive_plane_add(size=20)
    bpy.ops.object.light_add(type='SUN', rotation=(math.radians(50), 0, math.radians(30)))
    bpy.context.active_object.data.energy = 3
    w = bpy.data.worlds.new('w'); sc.world = w
    w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.85, 1, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    bpy.ops.object.camera_add(location=(0, -3.6, 1.5), rotation=(math.radians(78), 0, 0))
    sc.camera = bpy.context.active_object
    sc.camera.data.lens = 40
    sc.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1200, 600
    sc.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
