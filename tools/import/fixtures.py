"""Write two simple authoring-format samples for the isolated import tests."""
from pathlib import Path
import sys
import bpy

out = Path(sys.argv[sys.argv.index('--') + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.39)
obj = bpy.context.object
obj.location.z=.38
obj.name = 'shell'
mat = bpy.data.materials.new('enamel')
mat.diffuse_color = (.04, .68, .32, 1)
mat.use_nodes = True
mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = mat.diffuse_color
obj.data.materials.append(mat)
# Use the bundled FBX writer directly, so the test doesn't rely on the UI operator registration.
from io_scene_fbx.export_fbx_bin import save
class Log:
    def report(self, flags, message):
        print(flags, message)
save(Log(), bpy.context, filepath=str(out/'fbx-guide.fbx'), bake_anim=False)
bpy.ops.wm.obj_export(filepath=str(out/'obj-guide.obj'), export_materials=False)
