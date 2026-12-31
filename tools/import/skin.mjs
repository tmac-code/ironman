import { getBounds } from '@gltf-transform/core'
import { Box3, Matrix4, Vector3 } from 'three'

// glTF skins derive their world position from the joint palette. Multiplying by
// the skinned mesh parent's transform instead can give the wrong height and floor.
export function restBounds(doc) {
  const root = doc.getRoot()
  const scene = root.listScenes()[0]
  if (!root.listSkins().length) return getBounds(scene)
  const bounds = new Box3()
  const point = new Vector3(),
    vertex = new Vector3(),
    weighted = new Vector3()
  const vec = [],
    ids = [],
    weights = [],
    inverse = []
  scene.traverse((node) => {
    if (!node.getMesh()) return
    const matrix = new Matrix4().fromArray(node.getWorldMatrix())
    const skin = node.getSkin()
    const bind = skin?.getInverseBindMatrices()
    const palette = skin?.listJoints().map((joint, i) => {
      const pose = new Matrix4().fromArray(joint.getWorldMatrix())
      if (bind) pose.multiply(new Matrix4().fromArray(bind.getElement(i, inverse)))
      return pose
    })
    for (const prim of node.getMesh().listPrimitives()) {
      const position = prim.getAttribute('POSITION')
      if (!position) throw new Error('人物缺少顶点坐标')
      const channels = palette
        ? prim
            .listSemantics()
            .filter((s) => s.startsWith('JOINTS_'))
            .map((s) => [prim.getAttribute(s), prim.getAttribute(s.replace('JOINTS_', 'WEIGHTS_'))])
        : []
      if (palette && (!channels.length || channels.some(([, w]) => !w)))
        throw new Error('蒙皮缺少骨骼索引或顶点权重')
      const indices = prim.getIndices()
      const visited = indices ? new Uint8Array(position.getCount()) : null
      const count = indices?.getCount() ?? position.getCount()
      for (let i = 0; i < count; i++) {
        const index = indices ? indices.getScalar(i) : i
        if (visited?.[index]) continue
        if (visited) visited[index] = 1
        vertex.fromArray(position.getElement(index, vec))
        if (!palette) {
          bounds.expandByPoint(vertex.applyMatrix4(matrix))
          continue
        }
        point.set(0, 0, 0)
        let total = 0
        for (const [joints, influence] of channels) {
          joints.getElement(index, ids)
          influence.getElement(index, weights)
          for (let k = 0; k < 4; k++) {
            const w = weights[k]
            if (!w) continue
            const transform = palette[ids[k]]
            if (!transform || w < 0) throw new Error('蒙皮存在无效的关节索引或权重')
            point.addScaledVector(weighted.copy(vertex).applyMatrix4(transform), w)
            total += w
          }
        }
        if (!(total > 0)) throw new Error('人物存在未绑定的顶点')
        bounds.expandByPoint(point.divideScalar(total))
      }
    }
  })
  return { min: bounds.min.toArray(), max: bounds.max.toArray() }
}

// A leaf mesh can be placed at scene root without touching its skeleton,
// morphs or inverse bind matrices. Never reparent a joint or its descendants.
export function rootSkinMeshes(doc) {
  const root = doc.getRoot()
  const scene = root.listScenes()[0]
  const joints = new Set(root.listSkins().flatMap((skin) => skin.listJoints()))
  for (const node of root.listNodes()) {
    if (!node.getSkin() || !node.getMesh() || node.listChildren().length || joints.has(node)) continue
    const parent = node.getParentNode()
    if (parent) {
      parent.removeChild(node)
      scene.addChild(node)
    }
    node.setTranslation([0, 0, 0]).setScale([1, 1, 1]).setRotation([0, 0, 0, 1])
  }
}
