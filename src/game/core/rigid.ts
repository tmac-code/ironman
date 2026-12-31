import {
  Bone,
  Matrix4,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export interface SurfaceRange {
  start: number
  end: number
  channel: string
  color: Color
}
export interface Surface {
  mesh: Mesh<BufferGeometry, MeshStandardMaterial>
  ranges: SurfaceRange[]
}

// Keep the source PBR channels after merging. A single shader reads the original
// roughness, metalness and self-lit surfaces from each primitive's vertices.
function finishMaterial(metalness: number, roughness: number) {
  const material = new MeshStandardMaterial({ vertexColors: true, metalness, roughness, side: DoubleSide })
  material.onBeforeCompile = (program) => {
    program.vertexShader =
      'attribute vec3 finish; varying vec3 vFinish;\n' +
      program.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vFinish=finish;')
    program.fragmentShader =
      'varying vec3 vFinish;\n' +
      program.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vFinish.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vFinish.y;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vFinish.z;')
  }
  return material
}

/**
 * Bake sibling primitives in pivot space. Quantized GLBs have per-mesh scale
 * and position, so these transforms must be applied before merging geometry.
 */
export function batchRigid(root: Object3D, metal = 0.29, roughness = 0.35) {
  const parents: Object3D[] = []
  const output: Surface[] = []
  const materials = new Set<MeshStandardMaterial>()
  root.traverse((n) => {
    if (n.children.some((c) => c instanceof Mesh)) parents.push(n)
  })
  for (const pivot of parents) {
    const buffers: BufferGeometry[] = []
    const ranges: SurfaceRange[] = []
    let cursor = 0
    for (const node of [...pivot.children]) {
      if (!(node instanceof Mesh) || node.children.length || !(node.material instanceof MeshStandardMaterial))
        continue
      const mat = node.material
      if (mat.transparent) continue
      const source = node.geometry as BufferGeometry
      const geo = new BufferGeometry()
      for (const name of ['position', 'normal']) {
        const a = source.getAttribute(name)
        if (!a) continue
        const values = new Float32Array(a.count * 3)
        for (let i = 0; i < a.count; i++) {
          values[i * 3] = a.getX(i)
          values[i * 3 + 1] = a.getY(i)
          values[i * 3 + 2] = a.getZ(i)
        }
        geo.setAttribute(name, new Float32BufferAttribute(values, 3))
      }
      if (source.index) geo.setIndex(source.index.clone())
      if (!geo.hasAttribute('normal')) geo.computeVertexNormals()
      node.updateMatrix()
      geo.applyMatrix4(node.matrix)
      const count = geo.getAttribute('position').count
      const color = mat.color.clone().add(mat.emissive.clone().multiplyScalar(mat.emissiveIntensity))
      const values = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) color.toArray(values, i * 3)
      geo.setAttribute('color', new Float32BufferAttribute(values, 3))
      const finish = new Float32Array(count * 3)
      const luminous = ['lens', 'energy', 'lightning'].includes(mat.name)
      for (let i = 0; i < count; i++) {
        finish[i * 3] = mat.roughness
        finish[i * 3 + 1] = mat.metalness
        finish[i * 3 + 2] = luminous ? (mat.name === 'energy' ? 0.35 : 0.82) : 0
      }
      geo.setAttribute('finish', new Float32BufferAttribute(finish, 3))
      ranges.push({ start: cursor, end: cursor + count, channel: mat.name, color })
      cursor += count
      buffers.push(geo)
      source.dispose()
      materials.add(mat)
      node.removeFromParent()
    }
    if (!buffers.length) continue
    const geometry = mergeGeometries(buffers)!
    buffers.forEach((g) => g.dispose())
    const mesh = new Mesh(geometry, finishMaterial(metal, roughness))
    mesh.name = pivot.name + 'Surface'
    pivot.add(mesh)
    output.push({ mesh, ranges })
  }
  materials.forEach((m) => m.dispose())
  return output
}

export function recolor(surfaces: Surface[], channel: string, value?: Color) {
  for (const { mesh, ranges } of surfaces) {
    const colors = mesh.geometry.getAttribute('color')
    for (const range of ranges) {
      if (channel !== range.channel) continue
      const c = value ?? range.color
      for (let i = range.start; i < range.end; i++) colors.setXYZ(i, c.r, c.g, c.b)
      colors.needsUpdate = true
    }
  }
}

/**
 * Draw a group of articulated parts once. Every vertex belongs to exactly one
 * pivot. A rigid weight preserves hard metal edges while the joints animate.
 * Keep independently hidden panels and removable sockets outside the batch.
 */
export function skinRigid(root: Object3D, surfaces: Surface[]) {
  if (surfaces.length < 2) return surfaces
  root.updateWorldMatrix(true, true)
  const inverse = new Matrix4().copy(root.matrixWorld).invert()
  const joints: Bone[] = []
  const buffers: BufferGeometry[] = []
  const ranges: SurfaceRange[] = []
  const material = surfaces[0].mesh.material
  let cursor = 0
  for (const { mesh, ranges: pieces } of surfaces) {
    const parent = mesh.parent!
    const joint = new Bone()
    parent.add(joint)
    joint.updateWorldMatrix(true, false)
    const geo = mesh.geometry
    geo.applyMatrix4(new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld))
    const count = geo.getAttribute('position').count
    const indices = new Uint16Array(count * 4)
    const weights = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) {
      indices[i * 4] = joints.length
      weights[i * 4] = 1
    }
    geo.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    for (const r of pieces) ranges.push({ ...r, start: cursor + r.start, end: cursor + r.end })
    cursor += count
    joints.push(joint)
    buffers.push(geo)
    mesh.removeFromParent()
    if (mesh.material !== material) mesh.material.dispose()
  }
  const mesh = new SkinnedMesh(mergeGeometries(buffers)!, material)
  buffers.forEach((g) => g.dispose())
  mesh.name = root.name + 'Rig'
  root.add(mesh)
  mesh.bind(new Skeleton(joints), root.matrixWorld.clone())
  mesh.frustumCulled = false
  return [{ mesh, ranges }]
}
