"""Local conversion only. Never run Python, animation drivers or add-ons from an artist file."""
import sys
from pathlib import Path

import bpy


def reference(parent, raw):
    name = raw.strip().strip('"').replace('\\', '/')
    if not name or ':' in name or name.startswith('/'):
        raise ValueError('材质和贴图应当使用包内相对路径 ' + name)
    path = (parent / name).resolve()
    if not path.is_relative_to(package) or not path.is_file():
        raise ValueError('请将 OBJ、MTL 和全部贴图放在同一个子目录中，缺少 ' + name)
    return path


def check_obj():
    # The Blender OBJ loader will otherwise silently flatten a missing MTL to grey.
    with source.open(encoding='utf-8-sig', errors='replace') as obj:
        for line in obj:
            command = line.split('#', 1)[0].split(None, 1)
            if not command or command[0].lower() != 'mtllib':
                continue
            mtl = reference(source.parent, command[1] if len(command) == 2 else '')
            with mtl.open(encoding='utf-8-sig', errors='replace') as materials:
                for prop in materials:
                    fields = prop.split('#', 1)[0].split(None, 1)
                    if not fields or not fields[0].lower().startswith(('map_', 'bump', 'disp', 'decal', 'norm', 'refl')):
                        continue
                    values = fields[1].strip().split() if len(fields) == 2 else []
                    while values and values[0].startswith('-'):
                        option = values.pop(0)
                        if option in ('-o', '-s', '-t'):
                            for _ in range(3):
                                if len(values) <= 1:
                                    break
                                try:
                                    float(values[0])
                                except ValueError:
                                    break
                                values.pop(0)
                        else:
                            del values[:2 if option == '-mm' else 1]
                    reference(mtl.parent, ' '.join(values))


def extract_fitting(key):
    """Remove the guide from a disposable copy and put each mount back into its own socket."""
    scene = bpy.context.scene
    slots = ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack']
    if key not in ['suit', *slots]:
        raise ValueError('试装工程仅用于机甲。人物请使用 pilot.blend')
    rig = scene.objects.get('GuideRig')
    if not rig or rig.type != 'ARMATURE':
        raise ValueError('请保留试装工程的 GuideRig 骨架')
    # The two one-piece slots share the name "unit" across all three suits.
    scene.name = 'mech_fitting_flame'
    keep = set()
    single = key != 'suit'
    for slot in [key] if single else slots:
        group = scene.objects.get(slot)
        if not group or group.type != 'EMPTY' or group.parent or not group.children:
            raise ValueError('试装工程缺少部位分组 ' + slot)
        if not single:
            keep.add(group)
        for part in list(group.children):
            keep.update([part, *part.children_recursive])
            if single:
                part.parent = None
                if part.name == slot + '__unit':
                    part.name = 'unit'
            for mount in part.children:
                bone = next((k for k in rig.data.bones.keys() if mount.name.startswith('at_' + k)), None)
                if not bone:
                    raise ValueError('挂点名称未对应到骨骼 ' + mount.name)
                mount.constraints.clear()
                mount.location -= rig.matrix_world @ rig.data.bones[bone].head_local
    for obj in set(scene.objects) - keep:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()


args = sys.argv[sys.argv.index('--') + 1:]
source, output, package = (Path(arg).resolve() for arg in args[:3])
bpy.ops.wm.read_factory_settings(use_empty=True)
kind = source.suffix.lower()
if kind == '.blend':
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    if bpy.data.libraries:
        raise ValueError('请先将链接的库转成本地数据')
    if bpy.context.scene.get('mech_fitting') == 1:
        extract_fitting(args[3])
elif kind == '.fbx':
    if bpy.app.version >= (5, 0, 0):
        bpy.ops.wm.fbx_import(filepath=str(source), use_anim=False, use_custom_props=False)
    else:
        bpy.ops.import_scene.fbx(filepath=str(source), use_image_search=False, use_anim=False)
elif kind == '.obj':
    check_obj()
    bpy.ops.wm.obj_import(filepath=str(source))
else:
    raise ValueError('不支持的 Blender 输入格式')

for image in bpy.data.images:
    if not image.users or image.packed_file or image.source in ('GENERATED', 'VIEWER'):
        continue
    path = Path(bpy.path.abspath(image.filepath, start=str(source.parent))).resolve()
    if not path.is_relative_to(package) or not path.is_file():
        raise ValueError('请把贴图放在包内或直接打包进源文件，缺少 ' + image.name)

if not any(o.type == 'MESH' for o in bpy.context.scene.objects):
    raise ValueError('未找到可导出的网格')
bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True,
                          export_animations=False, export_cameras=False, export_lights=False,
                          export_skins=True, export_morph=True, export_extras=False)
