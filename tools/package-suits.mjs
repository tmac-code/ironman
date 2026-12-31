import { validateBytes } from 'gltf-validator'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Three.js assumes that the first joint is the root of every skin. In our
// rigid rigs its siblings are also joints. Keep all pivots, attach the skin to
// their actual parent, and leave the skinned surfaces at scene level. Their
// inverse bind matrices already include the bind transform.
export async function saveSuit(raw, theme) {
  const n = raw.readUInt32LE(12)
  const doc = JSON.parse(raw.toString('utf8', 20, 20 + n))
  const scene = doc.scenes[doc.scene ?? 0]
  scene.name = theme
  const parent = doc.nodes.map((_, i) => doc.nodes.findIndex((p) => p.children?.includes(i)))
  const ancestor = (n, root) => n === root || (n >= 0 && ancestor(parent[n], root))
  const partName = (i) => doc.nodes[i].name || (i > 0 ? partName(parent[i]) + '_pivot' : theme)
  for (const [i, node] of doc.nodes.entries()) {
    if (node.skin == null) continue
    const owner = parent[i]
    const skin = doc.skins[node.skin]
    assert(owner >= 0 && !node.translation && !node.rotation && !node.scale && !node.matrix)
    for (const joint of skin.joints) {
      assert(ancestor(joint, owner), 'Unexpected rig hierarchy')
      doc.nodes[joint].name ||= partName(parent[joint]) + '_joint'
    }
    skin.skeleton = owner
    skin.name = partName(owner) + '_skin'
    const root = doc.nodes[owner]
    root.children = root.children.filter((id) => id !== i)
    if (!root.children.length) delete root.children
    scene.nodes.push(i)
  }
  for (const slot of ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack']) {
    assert(
      doc.nodes.some((n) => n.name?.startsWith(theme + '-' + slot + '_')),
      'Missing ' + slot,
    )
  }
  const body = Buffer.from(JSON.stringify(doc))
  const padding = Buffer.alloc((4 - (body.length % 4)) % 4, 32)
  const data = Buffer.concat([raw.subarray(0, 20), body, padding, raw.subarray(20 + n)])
  data.writeUInt32LE(data.length, 8)
  data.writeUInt32LE(body.length + padding.length, 12)
  const { issues, info } = await validateBytes(data)
  assert(
    !issues.numErrors && !issues.numWarnings,
    JSON.stringify(issues.messages.filter((x) => x.severity < 2).slice(0, 5)),
  )
  await mkdir('design/models-v1', { recursive: true })
  await writeFile('design/models-v1/' + theme + '.glb', data)
  console.log(
    theme,
    data.length,
    'bytes',
    info.totalTriangleCount,
    'triangles',
    doc.materials.length,
    'materials',
    doc.skins.length,
    'skins',
    issues.numErrors,
    'errors',
    issues.numWarnings,
    'warnings',
  )
}
