import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { defaultCharacter, packRoot } from '../src/config/content'
import type { Resource, ResourceList } from '../src/offline/manifest'

const hash = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')

export function precache(): Plugin {
  let folder: string
  let template: string
  return {
    name: 'workshop-offline',
    apply: 'build',
    configResolved(config) {
      folder = resolve(config.root, config.build.outDir)
      template = resolve(config.root, 'src/offline/worker.js')
    },
    async writeBundle() {
      const worker = await readFile(template, 'utf8')
      const records: Resource[] = []
      const pilot = packRoot(defaultCharacter) + 'character.glb'
      const files = await readdir(folder, { recursive: true, withFileTypes: true })
      for (const file of files) {
        if (!file.isFile() || ['sw.js', 'resources.json'].includes(file.name)) continue
        const absolute = join(file.parentPath, file.name)
        const path = absolute.slice(folder.length).replaceAll('\\', '/')
        const bytes = await readFile(absolute)
        const base = path === pilot || !/^\/models\/(equipment\/(ocean|thunder)|library)\/.*\.glb$/.test(path)
        records.push({ path, base, bytes: bytes.length, hash: hash(bytes) })
      }
      records.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      if (!records.some((f) => f.path === '/index.html')) throw new Error('离线清单缺少入口')
      if (!records.some((f) => f.path === pilot)) throw new Error('离线清单缺少默认人物')
      const version = hash(worker + JSON.stringify(records)).slice(0, 12)
      const manifest: ResourceList = { version, namespace: 'mech-workshop-', files: records }
      const json = JSON.stringify(manifest)
      await writeFile(join(folder, 'resources.json'), json)
      await writeFile(join(folder, 'sw.js'), 'const manifest=' + json + ';\n' + worker)
      const size = (files: Resource[]) => files.reduce((sum, r) => sum + r.bytes, 0)
      console.log(
        'Offline build',
        version,
        'base',
        size(records.filter((f) => f.base)),
        'all',
        size(records),
        'bytes',
      )
    },
  }
}
