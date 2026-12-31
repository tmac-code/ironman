"""Re-import each standard GLB in Blender, verify posed bounds and render the lineup."""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design' / 'models-v1'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for theme, x in [('ocean', -2.94), ('flame', 0), ('thunder', 2.94)]:
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(OUT / (theme + '.glb')))
    nodes = set(scene.objects) - before
    rigs = [o for o in nodes if o.type == 'ARMATURE']
    bones = {b.name for rig in rigs for b in rig.data.bones}
    assert {'pelvis', 'spine', 'armL', 'armR', 'head', 'shinL', 'shinR'} <= bones
    assert all(any(o.name.startswith(theme + '-' + slot + '_') for o in nodes)
               for slot in ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack'])
    shapes = {b.custom_shape for rig in rigs for b in rig.pose.bones}
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    tris = 0
    pilot_tris = 0
    for node in nodes - shapes:
        if node.type != 'MESH' or node.hide_render:
            continue
        obj = node.evaluated_get(graph)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        tris += len(obj.data.loop_triangles)
        if node.data.shape_keys and 'Blink' in node.data.shape_keys.key_blocks:
            pilot_tris += len(obj.data.loop_triangles)
    lower, upper = [[round(fn(v[i] for v in points), 3) for i in range(3)] for fn in [min, max]]
    print('CHECK', theme, len(rigs), 'armatures,', tris, 'triangles, bounds', lower, upper, flush=True)
    # Check the native pilot separately from the suit. Archived rigid models
    # have no facial shape keys and retain the original combined bounds.
    if pilot_tris:
        assert pilot_tris <= 60000 and 20000 < tris - pilot_tris < 55000
    else:
        assert 35000 < tris < 90000
    assert -.15 < lower[2] < .18 and 5.4 < upper[2] < 6
    assert -1.5 < lower[0] < -.9 and .9 < upper[0] < 1.5
    group = bpy.data.objects.new(theme, None)
    scene.collection.objects.link(group)
    for node in nodes - shapes:
        if node.parent is None:
            node.parent = group
    group.location = x, .35 if x else -.12, -lower[2]
    group.rotation_euler.z = -.106*x

if '--render' in sys.argv:
    def target(obj, dest=(0, 0, 2.9)):
        obj.rotation_euler = (Vector(dest) - obj.location).to_track_quat('-Z', 'Y').to_euler()

    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.38, .47, .67)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 88
    scene.cycles.adaptive_threshold = .04
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x, scene.render.resolution_y = (1440, 1040)
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(OUT / 'lineup.webp')
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 96
    bpy.ops.object.camera_add(location=(0, -16, 4.9))
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = 9.55
    target(scene.camera)
    sweep = [(-30, -.01), (1.4, -.01), (2, .02), (2.6, .14), (3.1, .4),
             (3.5, .78), (3.8, 1.21), (4, 1.95), (4, 22)]
    data = bpy.data.meshes.new('Cyclorama')
    data.from_pydata([(x,y,z) for y,z in sweep for x in (-22,22)], [],
                     [(i, i+1, i+3, i+2) for i in range(0, 2*len(sweep)-2, 2)])
    for face in data.polygons:
        face.use_smooth = True
    wall = bpy.data.objects.new('studio', data)
    scene.collection.objects.link(wall)
    floor = bpy.data.materials.new('Studio floor')
    floor.use_nodes = True
    shader = floor.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (.055, .121, .228, 1)
    shader.inputs['Roughness'].default_value = .56
    wall.data.materials.append(floor)
    for pos, power, color, size in [
        ((-5, -7, 10), 1720, (1, .93, .82), 6), ((5, -5, 4), 880, (.7, .9, 1), 5),
        ((2, 3, 9), 2300, (.85, .95, 1), 5), ((-5, 2, 5), 850, (.5, .74, 1), 4)
    ]:
        bpy.ops.object.light_add(type='AREA', location=pos)
        light = bpy.context.object
        light.data.energy, light.data.color, light.data.size = power, color, size
        target(light)
    bpy.ops.render.render(write_still=True)
