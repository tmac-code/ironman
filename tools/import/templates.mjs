import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { format } from 'prettier'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { rootSkinMeshes } from './skin.mjs'

const root = 'design/templates'
const slots = ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack']
async function definition(bucket, value) {
  const dir = join(root, bucket, value.id)
  await mkdir(dir, { recursive: true })
  await writeFile(
    join(dir, 'model.json'),
    await format(JSON.stringify(value), { parser: 'json', printWidth: 110 }),
  )
  return dir
}
if (!process.argv.includes('--reuse')) {
  for (const [file, args] of [
    ['character', []],
    ['lightning', []],
    ['equipment', slots.map((s) => 'flame/' + s)],
    ['authoring', []],
    ['fitting', []],
  ]) {
    execFileSync(
      'blender',
      [
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '-P',
        'tools/models/' + file + '.py',
        '--',
        ...args,
      ],
      { maxBuffer: 16 * 1024 ** 2 },
    )
  }
  execFileSync(process.execPath, ['tools/import/examples.mjs'])
}
const pilotFile = join(root, 'characters/pilot-reference/model.glb')
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const pilot = await io.read(pilotFile)
rootSkinMeshes(pilot)
await io.write(pilotFile, pilot)

await definition('characters', {
  id: 'pilot-reference',
  kind: 'character',
  name: '骨架参考',
  avatar: { rig: 'native', blink: 'Blink', smile: 'Smile' },
})
const labels = ['头盔', '胸甲', '手臂', '腿甲', '战靴', '背包']
const suit = await definition('suits', {
  id: 'suit-reference',
  kind: 'suit',
  name: '分件参考',
  items: slots.map((slot, i) => ({ slot, name: '参考' + labels[i], template: 'flame' })),
})
for (const slot of slots)
  await copyFile('.local/models/equipment/flame/' + slot + '.glb', join(suit, slot + '.glb'))
const example = '.local/model-library/examples/equipment/wings/frost'
const wing = JSON.parse(await readFile(join(example, 'model.json'), 'utf8'))
wing.name = '飞翼参考'
wing.id = 'wing-reference'
const out = await definition('equipment/wings', wing)
await copyFile(join(example, 'model.glb'), join(out, 'model.glb'))
console.log('可编辑参考已生成在 ' + root)
