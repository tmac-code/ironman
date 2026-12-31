"""Small hard-surface modeling helpers. Coordinates are right, up, towards viewer."""
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / '.local' / 'models'


def xyz(p):
    x, y, z = p
    return x, -z, y


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    RAW.mkdir(parents=True, exist_ok=True)


def rgb(value):
    def linear(c):
        s = c / 255
        return s / 12.92 if s < .04045 else ((s + .055) / 1.055) ** 2.4
    return tuple(linear(int(value[i:i+2], 16)) for i in (0, 2, 4))


def material(name, color, metal=.12, rough=.32, emission=0, alpha=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    c = rgb(color) + (1,)
    mat.diffuse_color = c[:3] + (alpha,)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    for key, val in [('Base Color', c), ('Roughness', rough), ('Metallic', metal),
                     ('Alpha', alpha), ('Emission Color', c), ('Emission Strength', emission)]:
        shader.inputs[key].default_value = val
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
    return mat


def group(name, parent=None, at=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = xyz(at)
    return obj


def mesh(parent, mat, points, faces, bevel=0, smooth=False, name=None):
    data = bpy.data.meshes.new(name or mat.name)
    data.from_pydata([xyz(p) for p in points], [], faces)
    data.update()
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bevel:
        edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle() > .38]
        if edges:
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2 if bevel >= .03 else 1, affect='EDGES',
                            clamp_overlap=True, profile=.5)
    if smooth:
        for face in bm.faces:
            face.smooth = True
        bm.normal_update()
        for edge in bm.edges:
            if edge.is_manifold and edge.calc_face_angle() > .82:
                edge.smooth = False
    bm.to_mesh(data)
    bm.free()
    data.materials.append(mat)
    obj = bpy.data.objects.new(name or mat.name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def bridge(n, base=0, next_start=None):
    k = base + n if next_start is None else next_start
    return [(base+i, base+(i+1) % n, k+(i+1) % n, k+i) for i in range(n)]


def plate(parent, mat, outline, front, depth, bevel=0):
    n = len(outline)
    verts = [(x, y, z) for z in (front, front-depth) for x, y in outline]
    return mesh(parent, mat, verts, [tuple(range(n)), tuple(range(n, n*2))] + bridge(n), bevel)


def box(parent, mat, center, size, bevel=0):
    x, y, z = center
    w, h, d = (v / 2 for v in size)
    return plate(parent, mat, [(x-w,y-h),(x+w,y-h),(x+w,y+h),(x-w,y+h)], z+d, d*2, bevel)


def circle(r, n=48, origin=(0, 0), a=0):
    return [(origin[0]+r*cos(a+tau*i/n), origin[1]+r*sin(a+tau*i/n)) for i in range(n)]


def ring(parent, mat, outer, inner, front, depth, n=48, bevel=0, origin=(0, 0), a=0):
    verts = [(x, y, z) for r, z in ((outer,front), (inner,front), (inner,front-depth),
                                   (outer,front-depth)) for x,y in circle(r,n,origin,a)]
    return mesh(parent, mat, verts, sum([bridge(n,i*n,((i+1)%4)*n) for i in range(4)], []), bevel)


def rod(parent, mat, start, end, r, n=16, tip=None):
    p, q = Vector(start), Vector(end)
    t = (q-p).normalized()
    u = t.orthogonal().normalized()
    v = t.cross(u)
    verts = [center + radius*(cos(th)*u + sin(th)*v)
             for center, radius in [(p,r),(q,r if tip is None else tip)] for th in (tau*i/n for i in range(n))]
    return mesh(parent, mat, verts, [tuple(range(n)), tuple(range(n, n*2))] + bridge(n))


def ball(parent, mat, center, radius, n=20, rows=12):
    x,y,z = center
    rx,ry,rz = radius
    verts = [(x,y+ry,z), (x,y-ry,z)]
    for j in range(1, rows):
        a = pi*j/rows
        for i in range(n):
            th = tau*i/n
            verts.append((x+rx*sin(a)*cos(th), y+ry*cos(a), z+rz*sin(a)*sin(th)))
    faces = [(0,2+i,2+(i+1)%n) for i in range(n)]
    base = 2+n*(rows-2)
    faces += [(1,base+i,base+(i+1)%n) for i in range(n)]
    for j in range(rows-2):
        faces.extend(bridge(n,2+j*n))
    return mesh(parent, mat, verts, faces, smooth=True)


def export(file):
    merge_static()
    dest = RAW / file
    dest.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(dest.with_suffix('.glb')), export_format='GLB',
                              export_yup=True, export_animations=False, export_cameras=False,
                              export_lights=False, export_apply=True, export_extras=True)
    return dest


def render(file, eye, target, width, resolution=(640,640), samples=12):
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.25,.32,.46)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = 'AgX'
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(file)
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    bpy.ops.object.camera_add(location=xyz(eye))
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = width
    scene.camera.rotation_euler = (Vector(xyz(target)) - scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
    for pos,power,color,size in [((-3,4,4),620,(1,.91,.78),4), ((4,1,2),340,(.7,.9,1),3),
                                 ((2,4,-2),900,(.9,.95,1),3)]:
        bpy.ops.object.light_add(type='AREA', location=xyz(Vector(target) + Vector(pos)))
        light = bpy.context.object
        light.data.energy,light.data.color,light.data.size = power,color,size
        light.rotation_euler = (Vector(xyz(target))-light.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.render.render(write_still=True)


def loft(parent, mat, levels, n=20, power=1, smooth=True, arc=None):
    """Closed stacked oval profiles: y, width radius, depth radius, x shift, z shift."""
    pts = []
    for y, w, d, *offset in levels:
        x,z = (*offset,0,0)[:2]
        for i in range(n):
            a = tau*i/n
            sx = (abs(sin(a))**power)*(1 if sin(a)>0 else -1)
            sz = (abs(cos(a))**power)*(1 if cos(a)>0 else -1)
            pts.append((x+w*sx,y+(arc(a) if arc else 0),z+d*sz))
    end = len(pts)
    faces = [tuple(range(n)),tuple(range(end-n,end))]
    for i in range(len(levels)-1):
        faces.extend(bridge(n,n*i))
    return mesh(parent,mat,pts,faces,smooth=smooth)


def strand(parent, mat, profile, n=8, divisions=2, flatten=1):
    """Tapered interpolated sweep for seams, curls, brows and flexible hoses."""
    points=[]
    for i in range(len(profile)-1):
        a,b = Vector(profile[i]),Vector(profile[i+1])
        before = Vector(profile[max(0,i-1)])
        after = Vector(profile[min(len(profile)-1,i+2)])
        for step in range(divisions):
            t=step/divisions
            points.append((2*a+(b-before)*t+(2*before-5*a+4*b-after)*t*t+
                          (3*a-before-3*b+after)*t*t*t)*.5)
    points.append(Vector(profile[-1]))
    verts=[]
    for i,p in enumerate(points):
        axis=(points[min(i+1,len(points)-1)].xyz-points[max(0,i-1)].xyz).normalized()
        u=Vector((0,0,1)).cross(axis)
        if u.length < .001:
            u=Vector((0,1,0)).cross(axis)
        u.normalize()
        v=axis.cross(u)
        for j in range(n):
            th=tau*j/n
            verts.append(p.xyz+(u*cos(th)+v*sin(th)*flatten)*max(p.w,.0002))
    faces=[tuple(range(n)),tuple(range(len(verts)-n,len(verts)))]
    for i in range(len(points)-1):
        faces.extend(bridge(n,n*i))
    return mesh(parent,mat,verts,faces,smooth=True)


def merge_static():
    """Collapse the submeshes of each rigid assembly, keeping its pivot untouched."""
    batches={}
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH' or obj.children or not obj.parent:
            continue
        batches.setdefault((obj.parent, obj.data.materials[0]), []).append(obj)
    for (parent,mat),objects in batches.items():
        if len(objects) < 2:
            continue
        bm=bmesh.new()
        for obj in objects:
            geom=obj.data
            geom.transform(obj.matrix_basis)
            bm.from_mesh(geom)
            bpy.data.objects.remove(obj, do_unlink=True)
            if geom.users==0: bpy.data.meshes.remove(geom)
        data=bpy.data.meshes.new(parent.name+'_'+mat.name)
        bm.to_mesh(data)
        bm.free()
        data.materials.append(mat)
        obj=bpy.data.objects.new(data.name,data)
        bpy.context.collection.objects.link(obj)
        obj.parent=parent


def panel(parent, mat, outline, back, bevel=.01):
    """Front plate with arbitrary surface relief, flat interior."""
    n=len(outline)
    pts=outline+[(x,y,back) for x,y,z in outline]
    return mesh(parent,mat,pts,[tuple(range(n)),tuple(range(n,2*n))]+bridge(n),bevel)
