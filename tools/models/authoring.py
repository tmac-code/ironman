"""Create a neutral, editable, named armature guide from the game's own bind pose."""
from pathlib import Path
import json
import bpy
from mathutils import Vector, Matrix

root = Path(__file__).resolve().parents[2]
out = root / 'design/templates'
pilot = out / 'characters/pilot-reference'
pilot.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.import_scene.gltf(filepath=str(root/'.local/models/characters/boy.glb'))
scene = bpy.context.scene
empties = {obj.name:obj for obj in scene.objects if obj.type=='EMPTY'}
meshes = [obj for obj in scene.objects if obj.type=='MESH']
coords = {name:obj.matrix_world.translation.copy() for name,obj in empties.items()}
parents = {name:obj.parent.name for name,obj in empties.items() if obj.parent}
anchors = ['pelvis','spine','head'] + [part+side for part in ['arm','fore','hand','thigh','shin','foot'] for side in 'LR']
assert all(name in coords for name in anchors)
def gltf(v):
    return [round(component, 5) for component in (v.x,v.z,-v.y)]
(out/'anchors.json').write_text(json.dumps({name:gltf(coords[name]) for name in anchors},indent=2)+'\n')
bpy.ops.object.select_all(action='DESELECT')
for obj in meshes:
    name = obj.parent.name
    transform = obj.matrix_world.copy()
    obj.parent = None
    obj.data = obj.data.copy()
    obj.data.transform(transform)
    obj.matrix_world = Matrix.Identity(4)
    group = obj.vertex_groups.new(name=name)
    group.add(range(len(obj.data.vertices)),1,'REPLACE')
    obj.select_set(True)
for empty in empties.values():
    bpy.data.objects.remove(empty,do_unlink=True)

bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
body = bpy.context.object
body.name = 'GuideBody'
body.data.name = 'GuideSurface'
body.shape_key_add(name='Basis')
blink = body.shape_key_add(name='Blink', from_mix=False)
smile = body.shape_key_add(name='Smile', from_mix=False)
# Export an open-eyed, neutral bind pose even when a viewer does not drive morph targets.
blink.value = smile.value = 0.0
body.active_shape_key_index = 0
for v in body.data.vertices:
    joint = body.vertex_groups[v.groups[0].group].name
    if joint.startswith('eye'):
        blink.data[v.index].co.z = coords[joint].z + .04*(v.co.z-coords[joint].z)
    if joint=='head':
        x,y,z = v.co-coords['head']
        if y<-.27 and .07<z<.23 and abs(x)<.175:
            smile.data[v.index].co.z += abs(x)*.13
            smile.data[v.index].co.x *= 1.08
armature=bpy.data.armatures.new('PilotSkeleton')
rig=bpy.data.objects.new('GuideRig',armature)
scene.collection.objects.link(rig)
bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
tails = {'pelvis':'spine','spine':'head'}
for side in 'LR':
    for start,end in [('arm','fore'),('fore','hand'),('hand','digits'),('thigh','shin'),('shin','foot')]:
        tails[start+side]=end+side
for name,pos in coords.items():
    bone=armature.edit_bones.new(name)
    bone.head=pos
    if name in tails:
        bone.tail=coords[tails[name]]
    elif name.startswith('foot'):
        bone.tail=pos+Vector((0,-.31,-.1))
    elif name.startswith('digits') or name.startswith('palm'):
        bone.tail=pos+Vector((0,0,-.14))
    else:
        bone.tail=pos+Vector((0,0,.83 if name=='head' else .15))
for name,parent in parents.items():
    armature.edit_bones[name].parent=armature.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
rig.show_in_front=True
armature.display_type='OCTAHEDRAL'
body.parent=rig
mod=body.modifiers.new('PilotSkin','ARMATURE')
mod.object=rig
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':
            continue
        space=area.spaces.active
        space.region_3d.view_location=(0,0,2.8)
        space.region_3d.view_distance=9
        space.region_3d.view_rotation=Vector((0,1,0)).to_track_quat('-Z','Y')
        space.region_3d.view_perspective='ORTHO'
        space.shading.color_type='MATERIAL'
bpy.ops.wm.save_as_mainfile(filepath=str(out/'pilot.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(pilot/'model.glb'),export_format='GLB',export_yup=True,
                          export_animations=False,export_skins=True,export_morph=True,
                          export_cameras=False,export_lights=False,export_extras=False)
