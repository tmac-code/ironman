"""Editable world-space fitting copy. Conversion back to the local sockets lives in tools/import/convert.py."""
import json
import re
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[2]
out = root / 'design/templates'
models = root / '.local/models/equipment/flame'
bpy.ops.wm.open_mainfile(filepath=str(out / 'pilot.blend'), use_scripts=False)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene['mech_fitting'] = 1
rig = bpy.data.objects['GuideRig']
rig.show_in_front = False
anchors = json.loads((out / 'anchors.json').read_text())
points = {k: Vector((x, -z, y)) for k, (x, y, z) in anchors.items()}


def collection(name):
    child = bpy.data.collections.new(name)
    scene.collection.children.link(child)
    return child


def move(obj, dest):
    for parent in list(obj.users_collection):
        parent.objects.unlink(obj)
    dest.objects.link(obj)


def empty(name, dest, parent=None):
    obj = bpy.data.objects.new(name, None)
    dest.objects.link(obj)
    obj.empty_display_size = .06
    obj.parent = parent
    obj.lock_rotation = obj.lock_scale = obj.lock_location = (True, True, True)
    return obj


def follow(obj, key):
    bone = rig.pose.bones[key]
    rest = rig.matrix_world @ bone.matrix
    assert (rest.translation - points[key]).length < .0001, key
    obj.location += points[key]
    link = obj.constraints.new('CHILD_OF')
    link.name = 'Fit_' + key
    link.target = rig
    link.subtarget = key
    link.inverse_matrix = rest.inverted()


def load(slot, dest):
    existing = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(models / (slot + '.glb')))
    items = set(scene.objects) - existing
    for obj in items:
        move(obj, dest)
        if obj.type == 'EMPTY':
            obj.empty_display_size = .04
        if obj.type != 'MESH':
            continue
        for ref in obj.material_slots:
            mat = ref.material
            shared = bpy.data.materials.get(re.sub(r'\.\d{3}$', '', mat.name))
            if shared and shared != mat and shared.diffuse_color[:] == mat.diffuse_color[:]:
                ref.material = shared
    return sorted([obj for obj in items if obj.parent is None], key=lambda ob: ob.name)


guide = collection('00 · Pilot   |   人台')
for material in bpy.data.materials:
    material.name = 'Guide_' + material.name
for obj in list(scene.objects):
    move(obj, guide)
    obj.hide_select = obj.type == 'MESH'
for key in ['palmL', 'palmR', 'hairAccessory']:
    if key in rig.pose.bones:
        rig.pose.bones[key].scale = (.001,) * 3
if 'hair' in rig.pose.bones:
    rig.pose.bones['hair'].scale = (.87, .65, .85)
bpy.context.view_layer.update()
names = ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack']
for i, (slot, label) in enumerate(zip(names, ['头盔', '胸甲', '手臂', '腿甲', '战靴', '背包']), 1):
    dest = collection(f'{i:02} · {slot}   |   {label}')
    parent = empty(slot, dest)
    for part in load(slot, dest):
        # Blender object names are unique across collections. Keep both "unit" roots distinct.
        if re.fullmatch(r'unit(\.\d{3})?', part.name):
            part.name = slot + '__unit'
        part.parent = parent
        part.lock_rotation = part.lock_scale = part.lock_location = (True,) * 3
        for mount in part.children:
            key = next(k for k in points if mount.name.startswith('at_' + k))
            follow(mount, key)
            bpy.context.view_layer.update()
            assert (mount.matrix_world.translation - mount.location).length < .0001

# The shared lightning module is a preview only. It is never bundled into a delivered suit.
core = collection('07 · Core   |   共用核心参考')
pivot = empty('GuideCore', core)
pivot.location = (0, -.521, .778)
follow(pivot, 'spine')
for part in load('lightning', core):
    part.scale = (.18,) * 3
    part.parent = pivot
for obj in core.objects:
    obj.hide_select = True
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = None
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.overlay.show_extras = False
            space.overlay.show_bones = False
            space.overlay.show_relationship_lines = False
            space.overlay.show_floor = space.overlay.show_axis_x = space.overlay.show_axis_y = False
            space.region_3d.view_location = (0, 0, 2.86)
            space.region_3d.view_distance = 10.2
            space.shading.color_type = 'MATERIAL'
            space.shading.show_cavity = True
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'fitting.blend'), compress=True)
