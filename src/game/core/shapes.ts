import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  type Material,
  type Object3D,
  type Vector3Tuple,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Bake rigid, opaque details into one draw without joining any moving parts. */
export class Shapes {
  private readonly buffers: BufferGeometry[] = []
  add(buffer: BufferGeometry, color: string, xyz: Vector3Tuple, rotate: Vector3Tuple = [0, 0, 0]) {
    const geometry = buffer.index ? buffer.toNonIndexed() : buffer
    geometry.deleteAttribute('uv')
    geometry
      .rotateX(rotate[0])
      .rotateY(rotate[1])
      .rotateZ(rotate[2])
      .translate(...xyz)
    const count = geometry.getAttribute('position').count
    const values = new Float32Array(count * 3)
    const c = new Color(color)
    for (let i = 0; i < count; i++) c.toArray(values, i * 3)
    geometry.setAttribute('color', new Float32BufferAttribute(values, 3))
    this.buffers.push(geometry)
    if (geometry !== buffer) buffer.dispose()
    return this
  }
  box(color: string, center: Vector3Tuple, size: Vector3Tuple, rotation?: Vector3Tuple) {
    return this.add(new BoxGeometry(...size), color, center, rotation)
  }
  cyl(
    color: string,
    center: Vector3Tuple,
    top: number,
    bottom: number,
    depth: number,
    count = 32,
    rotation?: Vector3Tuple,
  ) {
    return this.add(new CylinderGeometry(top, bottom, depth, count), color, center, rotation)
  }
  ball(color: string, center: Vector3Tuple, radii: Vector3Tuple, count = 16) {
    return this.add(new SphereGeometry(1, count, Math.max(5, count / 2)).scale(...radii), color, center)
  }
  finish(parent: Object3D, flat = false, metal = 0.28) {
    const geometry = mergeGeometries(this.buffers)
    const material: Material = flat
      ? new MeshBasicMaterial({ vertexColors: true })
      : new MeshStandardMaterial({ vertexColors: true, metalness: metal, roughness: 0.39 })
    const mesh = new Mesh(geometry, material)
    parent.add(mesh)
    this.buffers.forEach((geo) => geo.dispose())
    this.buffers.length = 0
    return mesh
  }
}

export function group(parent: Object3D, x = 0, y = 0, z = 0) {
  const g = new Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
