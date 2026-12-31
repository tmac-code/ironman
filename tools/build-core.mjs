import { inspectModel } from './inspect-glb.mjs'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const render = process.argv.includes('--render')
const check = process.argv.includes('--check')
const file = 'equipment/flame/lightning.glb'
const dest = check ? '.local/verification' : 'public/models/equipment/flame'
mkdirSync(dest, { recursive: true })
mkdirSync('.local/verification', { recursive: true })
execFileSync(
  'blender',
  [
    '-b',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python',
    'tools/models/lightning.py',
    '--',
    ...(render ? ['--render'] : []),
  ],
  { stdio: 'inherit' },
)
execFileSync('gltf-transform', ['meshopt', '.local/models/' + file, dest + '/lightning.glb'], {
  stdio: 'inherit',
})
inspectModel(dest + '/lightning.glb', [
  'coreBase',
  'coreGear',
  'coreRotor',
  'coreWindow',
  'coreFrame',
  'clampL',
  'clampR',
])
