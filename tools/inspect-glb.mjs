import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

/** Read only the JSON chunk. The browser test also exercises the actual decoder. */
export function inspectModel(file, required = []) {
  const data = readFileSync(file)
  assert.equal(data.readUInt32LE(0), 0x46546c67, 'Invalid GLB magic')
  assert.equal(data.readUInt32LE(4), 2, 'Expected GLB 2')
  assert.equal(data.readUInt32LE(8), data.length, 'Truncated GLB')
  assert.equal(data.readUInt32LE(16), 0x4e4f534a, 'Missing GLB JSON chunk')
  const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
  const available = new Set(json.nodes.map((node) => node.name))
  for (const name of required) assert(available.has(name), file + ': missing ' + name)
  let triangles = 0
  for (const node of json.nodes) {
    if (node.mesh == null) continue
    for (const prim of json.meshes[node.mesh].primitives) {
      assert.equal(prim.mode ?? 4, 4, 'Expected triangles')
      triangles += json.accessors[prim.indices ?? prim.attributes.POSITION].count / 3
    }
  }
  assert(Number.isInteger(triangles) && triangles > 0)
  assert(json.extensionsUsed?.includes('EXT_meshopt_compression'), 'Meshopt compression missing')
  console.log(file, { bytes: data.length, triangles, nodes: json.nodes.length })
  return json
}
