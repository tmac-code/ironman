import { mkdir, mkdtemp, open, rm } from 'node:fs/promises'
import { constants } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve, join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { check, slots, stableKey } from '../../src/config/content.ts'
import { inbox, workspace, discover, suffix } from './inbox.mjs'
import { readModel, metrics, compact } from './model-io.mjs'
import { prepareLayout, verifyCharacter, verifyEquipment, splitSuit } from './layout.mjs'
import { finishStage, install, save, staging } from './install.mjs'
import { shoot } from './studio.mjs'

const {
  values,
  positionals: [command],
} = parseArgs({
  allowPositionals: true,
  options: {
    source: { type: 'string' },
    only: { type: 'string' },
    replace: { type: 'boolean' },
    help: { type: 'boolean' },
  },
})
const source = values.source ? resolve(values.source) : inbox
const rel = (name) => relative(process.cwd(), name)
async function prepare(delivery, run, entry) {
  const { pack, signature, sources } = delivery
  const folder = join(run, 'stage-' + pack.id)
  const out = join(folder, 'files')
  await mkdir(out, { recursive: true })
  const notes = (entry.notes = [])
  let docs = Object.create(null)
  for (const [key, file] of Object.entries(sources)) {
    check(['character', 'suit', ...slots].includes(key), '未知的部位 ' + key)
    const { doc, dropped } = await readModel(file, delivery, folder, key)
    const summary = metrics(doc)
    entry.sources[key].info = summary
    if (dropped) notes.push('已移除 ' + dropped + ' 段源动画，使用游戏动作')
    docs[key] = doc
  }
  if (docs.suit) {
    check(Object.keys(docs).length === 1, '整套文件与分件文件不能混用')
    docs = await splitSuit(docs.suit)
  }
  prepareLayout(delivery, docs, notes)
  const models = {}
  for (const [key, doc] of Object.entries(docs)) {
    const dest = join(out, key + '.glb')
    const { doc: decoded, result } = await compact(doc, dest, pack.kind)
    if (pack.kind === 'character') result.anchors = verifyCharacter(decoded, pack.avatar)
    else
      result.anchors = verifyEquipment(
        decoded,
        pack.items.find((i) => i.slot === key),
      )
    models[key] = result
    notes.push(...result.notes)
  }
  entry.models = models
  return { folder, out, pack, signature, notes, models }
}
async function exclusive() {
  const lock = join(workspace, 'active.lock')
  const busy = '另一个导入命令正在处理，详见 ' + rel(lock)
  // Linux releases the lock when this descriptor closes, including on an interrupted import.
  if (process.platform === 'linux') {
    const handle = await open(lock, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600)
    const result = spawnSync('flock', ['--nonblock', '3'], {
      stdio: ['ignore', 'ignore', 'ignore', handle.fd],
    })
    if (result.status === 0) {
      await handle.truncate(0)
      await handle.writeFile(String(process.pid))
      return async () => {
        try {
          await handle.truncate(0)
        } finally {
          await handle.close()
        }
      }
    }
    await handle.close()
    if (result.error?.code !== 'ENOENT') throw new Error(busy)
  }
  const fallback = lock + '.pid'
  const handle = await open(fallback, 'wx').catch((error) => {
    if (error.code === 'EEXIST') throw new Error('另一个导入命令正在处理，详见 ' + rel(fallback))
    throw error
  })
  await handle.writeFile(String(process.pid))
  return async () => {
    await handle.close()
    await rm(fallback, { force: true })
  }
}
async function main() {
  if (values.help) {
    console.log(
      'npm run models:scan | models:import | models:install -- [--only 编号] [--source 投放根目录] [--replace]',
    )
    return
  }
  check(['scan', 'import', 'install'].includes(command), '请选择 scan、import 或 install')
  check(!values.only || stableKey(values.only), '无效编号')
  check(
    !values.replace || (command === 'install' && values.only),
    '替换需用 models:install -- --only 编号 --replace',
  )
  await mkdir(workspace, { recursive: true })
  const run = await mkdtemp(join(workspace, 'run-'))
  const report = { command, source: rel(source), directory: rel(run), entries: [], errors: [] }
  const release = await exclusive()
  try {
    const { packages, errors } = await discover(source, run, values.only)
    report.errors.push(...errors)
    const stages = []
    for (const p of packages) {
      const entry = {
        id: p.pack.id,
        name: p.pack.name,
        kind: p.pack.kind,
        signature: p.signature,
        sources: Object.fromEntries(
          Object.entries(p.sources).map(([k, v]) => [k, { file: relative(p.dir, v) }]),
        ),
      }
      report.entries.push(entry)
      console.log(p.pack.id, p.target, p.pack.name, Object.keys(p.sources).length + ' 个模型')
      try {
        if (command === 'scan') {
          for (const [k, file] of Object.entries(p.sources)) {
            if (['.glb', '.gltf'].includes(suffix(file))) {
              const { doc } = await readModel(file, p)
              const info = metrics(doc)
              entry.sources[k].info = info
              console.log(
                '  ' + k,
                info.triangles + ' 面，' + info.textures + ' 张贴图，尺寸 ' + info.dimensions.join(' × '),
              )
            } else console.log('  ' + k, '将在导入阶段由 Blender 转换')
          }
        }
        if (command === 'import') stages.push(await prepare(p, run, entry))
      } catch (err) {
        report.errors.push({ file: p.pack.id, error: err.message })
      }
    }
    if (!packages.length && !errors.length) console.log('投放区为空，未修改模型库')
    if (stages.length && !errors.length) {
      await shoot(stages)
      for (const stage of stages) {
        await finishStage(stage, run)
        console.log('已暂存', rel(join(staging, stage.pack.id)), stage.notes.join('，'))
      }
    }
    if (command === 'install' && packages.length && !report.errors.length) {
      const installed = await install(packages, run, values.replace)
      console.log(
        '已安装 ' + packages.length + ' 个资源包，扩展库共 ' + installed.length + ' 包。发布前请构建并测试。',
      )
    }
  } catch (error) {
    report.errors.push({ file: command, error: error.message })
  } finally {
    try {
      await save(join(run, 'report.json'), report)
      await save(join(workspace, command + '.json'), report)
    } finally {
      await release()
    }
    if (report.errors.length) {
      for (const issue of report.errors) console.error(issue.file + ' 需要处理：' + issue.error)
      process.exitCode = 1
    }
    console.log('报告', report.directory + '/report.json')
  }
}
await main().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})
