import { cp, lstat, readFile, readdir, rename, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { format } from 'prettier'
import { check, readLibrary } from '../../src/config/content.ts'
import { partsFor } from '../../src/config/parts.ts'
import { digest, workspace } from './inbox.mjs'

export const manifest = resolve('src/config/library.json')
export const publicRoot = resolve('public/models/library')
export const staging = join(workspace, 'staged')
export const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
export const save = (file, object) => writeFile(file, JSON.stringify(object, null, 2) + '\n')
export async function exists(file) {
  try {
    const stat = await lstat(file)
    check(!stat.isSymbolicLink(), '目标不能为软链接 ' + file)
    return true
  } catch (err) {
    if (err.code === 'ENOENT') return false
    throw err
  }
}
function keysOf(pack) {
  if (pack.kind === 'character') return ['character.glb', 'character.webp']
  return pack.items.flatMap((item) => {
    const slot = item.slot
    const parts = item.template ? partsFor(item.template, slot) : (item.parts ?? [])
    return [
      slot + '.glb',
      slot + '.webp',
      ...parts
        .filter((p) => p.id !== 'unit' && !p.bench && (!p.variant || p.variant === item.template))
        .map((p) => slot + '-' + p.id + '.webp'),
    ]
  })
}
async function checksums(out, pack) {
  const keys = keysOf(pack).sort()
  const files = (await readdir(out)).sort()
  check(JSON.stringify(keys) === JSON.stringify(files), '发布文件清单不完整或含有其他文件 ' + pack.id)
  const entries = []
  for (const file of files) {
    const path = join(out, file)
    check((await lstat(path)).isFile(), '发布目录只允许普通文件')
    entries.push([file, digest(await readFile(path))])
  }
  return Object.fromEntries(entries)
}
export async function finishStage(stage, run) {
  const { folder, out, pack, signature, notes, models } = stage
  const hashes = await checksums(out, pack)
  await save(join(folder, 'pack.json'), pack)
  await save(join(folder, 'inspection.json'), { models, notes, views: stage.views })
  await save(join(folder, 'receipt.json'), { signature, definition: digest(JSON.stringify(pack)), hashes })
  await mkdir(staging, { recursive: true })
  const next = join(staging, pack.id)
  const prev = join(run, 'previous-' + pack.id)
  if (await exists(next)) await rename(next, prev)
  try {
    await rename(folder, next)
  } catch (error) {
    if (await exists(prev)) await rename(prev, next)
    throw error
  }
}
function contract(pack) {
  // Saved work refers to ids, socket parents and individual latches.
  return [
    pack.kind,
    ...(pack.items ?? [])
      .map((item) => [
        item.slot,
        item.template ?? '',
        (item.parts ?? [{ id: 'unit' }]).map((p) => [p.id, p.parent ?? '', p.locks ?? [], !!p.optional]),
      ])
      .sort(([a], [b]) => a.localeCompare(b)),
  ]
}
export async function install(deliveries, run, replace) {
  check(!replace || deliveries.length === 1, '替换时请用 --only 指定一个编号')
  const previous = readLibrary(await json(manifest))
  const index = new Map(previous.map((p) => [p.id, p]))
  const pending = []
  await exists(publicRoot)
  await mkdir(publicRoot, { recursive: true })
  for (const delivery of deliveries) {
    const { id } = delivery.pack
    const folder = join(staging, id)
    check(await exists(folder), '请先执行 models:import，未找到暂存资源 ' + id)
    const receipt = await json(join(folder, 'receipt.json'))
    check(receipt.signature === delivery.signature, '原件有变化，请重新导入 ' + id)
    const [pack] = readLibrary([await json(join(folder, 'pack.json'))])
    check(
      pack.id === id && digest(JSON.stringify(pack)) === receipt.definition,
      '暂存配置已变化，请重新导入 ' + id,
    )
    const dst = join(publicRoot, id)
    const old = index.get(id)
    if (old) {
      check(replace, '已存在同一编号 ' + id + '，保留现有模型。确认兼容后可用 --only ' + id + ' --replace')
      check(
        JSON.stringify(contract(old)) === JSON.stringify(contract(pack)),
        '零件、卡扣或类型与旧存档不兼容，请用新的编号',
      )
      check(await exists(dst), '已登记的模型目录不存在 ' + id)
    } else check(!(await exists(dst)), '目标目录已有未登记文件 ' + id)
    const copy = join(run, 'install-' + id)
    const src = join(folder, 'files')
    check(
      JSON.stringify(await checksums(src, pack)) === JSON.stringify(receipt.hashes),
      '暂存模型或缩略图已变化 ' + id,
    )
    await cp(src, copy, { recursive: true, errorOnExist: true, force: false })
    check(
      JSON.stringify(await checksums(copy, pack)) === JSON.stringify(receipt.hashes),
      '复制校验失败 ' + id,
    )
    pending.push({ copy, dst, backup: old ? join(run, 'backup-' + id) : null })
    index.set(id, pack)
  }
  const combined = readLibrary([...index.values()])
  const tmp = join(run, 'library.next.json')
  await writeFile(tmp, await format(JSON.stringify(combined), { parser: 'json', printWidth: 110 }))
  await cp(manifest, join(run, 'library.before.json'))
  const moves = []
  try {
    for (const { copy, dst, backup } of pending) {
      if (backup) {
        await rename(dst, backup)
        moves.unshift([backup, dst])
      }
      await rename(copy, dst)
      moves.unshift([dst, copy])
    }
    await rename(tmp, manifest)
  } catch (error) {
    for (const [from, to] of moves) await rename(from, to)
    throw error
  }
  return combined
}
