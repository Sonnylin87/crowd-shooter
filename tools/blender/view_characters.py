# 在 Blender 視窗裡打開兩個小兵模型來看（頂點色顯示）
# 執行：blender --python tools/blender/view_characters.py -- <assets 資料夾>
import bpy, sys, os

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ASSETS = argv[0] if argv else 'assets'

for o in list(bpy.data.objects):   # 清掉預設的方塊、燈、相機
    bpy.data.objects.remove(o)
def team_mat(name, rgb):
    """頂點色 × 隊伍色，跟遊戲裡的算法一樣"""
    m = bpy.data.materials.new(name)
    if not m.node_tree:   # Blender 5 新材質預設沒有節點樹
        m.use_nodes = True
    nt = m.node_tree
    bsdf = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None) or nt.nodes.new('ShaderNodeBsdfPrincipled')
    out = next((n for n in nt.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    vc = nt.nodes.new('ShaderNodeVertexColor')
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1
    mix.inputs[7].default_value = (*rgb, 1)
    nt.links.new(vc.outputs['Color'], mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.8
    return m

# 遊戲裡的藍 0x2f7bff、紅 0xe53935（換成線性色）
for name, x, rgb in (('ally.glb', -0.4, (0.028, 0.198, 1.0)), ('enemy.glb', 0.4, (0.784, 0.033, 0.041))):
    bpy.ops.import_scene.gltf(filepath=os.path.join(ASSETS, name))
    for o in bpy.context.selected_objects:
        o.location.x = x
        if o.type == 'MESH':
            o.data.materials.clear()
            o.data.materials.append(team_mat(name, rgb))

def setup_view():
    for win in bpy.context.window_manager.windows:
        for area in win.screen.areas:
            if area.type == 'VIEW_3D':
                sp = area.spaces.active
                sp.shading.type = 'MATERIAL'   # 材質預覽：看得到藍/紅隊伍色
                r3 = sp.region_3d
                r3.view_location = (0, 0, 0.45)
                r3.view_distance = 2.2
                with bpy.context.temp_override(window=win, area=area):
                    bpy.ops.view3d.view_axis(type='FRONT')
                r3.view_distance = 2.2
    return None

bpy.app.timers.register(setup_view, first_interval=0.5)
