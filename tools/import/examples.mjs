import { execFileSync } from 'node:child_process'
import { mkdir, copyFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const base = '.local/model-library/examples'
for (const [script, options] of [
  ['character', ['--lan']],
  ['frost', []],
]) {
  if (!process.argv.includes('--reuse'))
    execFileSync(
      'blender',
      [
        '-b',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '-P',
        'tools/models/' + script + '.py',
        '--',
        ...options,
      ],
      { maxBuffer: 8 * 1024 ** 2 },
    )
}
async function sample(bucket, file, model) {
  const dir = join(base, bucket, model.id)
  await mkdir(dir, { recursive: true })
  await copyFile('.local/models/' + file + '.glb', join(dir, 'model.glb'))
  await writeFile(join(dir, 'model.json'), JSON.stringify(model, null, 2) + '\n')
}
await sample('characters', 'characters/lan', {
  id: 'sample-pilot',
  kind: 'character',
  name: '示例驾驶员',
  avatar: {
    rig: 'rigid',
    scale: 0.946,
    fit: { helmet: { scale: 1.012, offset: [0, 0.008, 0] } },
    materials: {
      knit: '#182947',
      navyRib: '#20567b',
      biasTape: '#4092a5',
      orange: '#2de5d0',
      chestnut: '#126389',
      honey: '#39a5ae',
      hairDark: '#201a37',
      hairSheen: '#34274e',
      hairShine: '#594471',
    },
  },
})
await sample('equipment/wings', 'equipment/frost/pack', {
  id: 'frost',
  kind: 'equipment',
  name: '冰晶系列',
  items: [
    {
      slot: 'pack',
      name: '霜翼',
      light: '#6deeff',
      paint: ['enamel'],
      parts: [
        { id: 'harness', name: '冰晶背座' },
        { id: 'wingL', name: '左冰翼', parent: 'harness', side: 'L', locks: ['center'] },
        { id: 'wingR', name: '右冰翼', parent: 'harness', side: 'R', locks: ['center'] },
      ],
      rules: [
        { actions: ['wings', 'hover', 'freeze'], hands: ['L', 'R'] },
        { needs: ['thrust'], actions: ['fly', 'dash'] },
      ],
      drivers: ['L', 'R'].map((s, i) => ({
        node: 'fold' + s,
        input: 'open',
        property: 'rotation',
        axis: 'z',
        amount: i ? 1.04 : -1.04,
      })),
    },
  ],
})
console.log('示例模型已写入 ' + base)
