import { Color, Mesh, MeshStandardMaterial, MeshBasicMaterial, type Object3D } from 'three'

type PaintMaterial = MeshStandardMaterial | MeshBasicMaterial
const lamps = new Set(['energy', 'lens', 'lightning'])
export interface Finish {
  material: PaintMaterial
  color: Color
  opacity: number
  transparent: boolean
  depthWrite: boolean
  paint: boolean
}

// A glTF material can be shared between left/right parts. Clone it per socket,
// retaining the PBR texture objects, UVs, tangents and transparency.
export function keepMaterials(root: Object3D, paint?: string[]) {
  const copies = new Map<PaintMaterial, PaintMaterial>()
  const finishes: Finish[] = []
  root.traverse((n) => {
    if (!(n instanceof Mesh)) return
    const clone = (src: PaintMaterial) => {
      if (!(src instanceof MeshStandardMaterial || src instanceof MeshBasicMaterial)) return src
      if (!copies.has(src)) {
        const material = src.clone()
        copies.set(src, material)
        const { color, opacity, transparent, depthWrite, name } = material
        finishes.push({
          material,
          color: color.clone(),
          opacity,
          transparent,
          depthWrite,
          paint: (paint ?? ['enamel']).includes(name),
        })
      }
      return copies.get(src)!
    }
    n.material = Array.isArray(n.material) ? n.material.map(clone) : clone(n.material)
  })
  if (!paint && !finishes.some((f) => f.paint)) {
    const primary = finishes.find((f) => !lamps.has(f.material.name) && !f.transparent)
    if (primary) primary.paint = true
  }
  return finishes
}
export function applyFinish(finishes: Finish[], color: string | undefined, ghost: boolean) {
  for (const f of finishes) {
    const m = f.material
    if (f.paint) m.color.copy(color ? new Color(color) : f.color)
    if (m.transparent !== (ghost || f.transparent)) m.needsUpdate = true
    m.transparent = ghost || f.transparent
    m.depthWrite = !ghost && f.depthWrite
    m.opacity = ghost ? f.opacity * 0.28 : f.opacity
  }
}
export function illuminate(finishes: Finish[], light: Color, lens: Color, lightning: Color) {
  for (const { material: m } of finishes) {
    if (!lamps.has(m.name)) continue
    const value = m.name === 'energy' ? light : m.name === 'lens' ? lens : lightning
    if (m instanceof MeshStandardMaterial) m.emissive.copy(value)
    else m.color.copy(value)
  }
}
