import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { inspectModel } from './inspect-glb.mjs'

function generate(name, args = []) {
  try {
    execFileSync(
      'blender',
      [
        '--background',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python',
        'tools/models/' + name + '.py',
        '--',
        ...args,
      ],
      { maxBuffer: 16 * 1024 ** 2 },
    )
  } catch (error) {
    console.error(error.stdout?.toString().slice(-1600))
    throw error
  }
}
function pack(name, required) {
  const src = '.local/models/' + name + '.glb'
  const dest = 'public/models/' + name + '.glb'
  mkdirSync(dirname(dest), { recursive: true })
  execFileSync('gltf-transform', ['meshopt', src, dest])
  inspectModel(dest, required)
}
const args = process.argv.slice(2)
const list = ['flame', 'ocean', 'thunder'].flatMap((theme) =>
  ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack'].map((slot) => theme + '/' + slot),
)
const files = args.length ? args.filter((file) => list.includes(file)) : list
if (files.length) {
  generate('equipment', files)
  for (const file of files) pack('equipment/' + file, [])
}
