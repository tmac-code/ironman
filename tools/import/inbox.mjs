import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, readFile, readdir, realpath } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { execFileSync } from 'node:child_process'
import { check, record, stableKey } from '../../src/config/content.ts'

export const inbox = resolve('design/incoming')
export const workspace = resolve('.local/model-library')
export const buckets = {
  characters: 'character',
  suits: 'suit',
  'equipment/helmets': 'helmet',
  'equipment/chests': 'chest',
  'equipment/arms': 'arms',
  'equipment/legs': 'legs',
  'equipment/boots': 'boots',
  'equipment/packs': 'pack',
  'equipment/wings': 'pack',
}
const supported = new Set(['.glb', '.gltf', '.fbx', '.obj', '.blend'])
const skip = (name) =>
  name.startsWith('.') || name === '__MACOSX' || /\.blend\d+$/.test(name) || name.endsWith(':Zone.Identifier')
const hash = () => createHash('sha256')
export const digest = (data) => hash().update(data).digest('hex')
export const suffix = (file) => extname(file).toLowerCase()
export const stem = (file) => basename(file, extname(file))
export function within(root, file) {
  const rel = relative(root, resolve(root, file))
  check(
    rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !rel.startsWith(sep),
    '文件必须位于当前资源包内 ' + file,
  )
  return resolve(root, rel)
}
async function regular(path) {
  const stats = await lstat(path)
  check(stats.isFile() || stats.isDirectory(), '拒绝软链接或特殊文件 ' + path)
  return stats
}
export async function tree(path) {
  const files = []
  let bytes = 0
  async function walk(dir, depth) {
    check(depth <= 16, '目录层级超过 16 层')
    for (const name of (await readdir(dir)).sort()) {
      if (skip(name)) continue
      const file = join(dir, name)
      const info = await regular(file)
      if (info.isDirectory()) await walk(file, depth + 1)
      else {
        bytes += info.size
        check(files.length < 2048 && bytes <= 768 * 1024 ** 2, '单包超过 2048 个文件或 768 MiB，请拆分')
        files.push(file)
      }
    }
  }
  await walk(path, 0)
  return files
}
async function fingerprint(dir, files) {
  const sum = hash()
  for (const file of files) {
    const stats = await regular(file)
    check(stats.size <= 768 * 1024 ** 2, '单个文件超过 768 MiB')
    sum.update(JSON.stringify([relative(dir, file), stats.size]))
    for await (const data of createReadStream(file)) sum.update(data)
  }
  return sum.digest('hex')
}
export function extract(zip, to) {
  try {
    execFileSync('python3', ['-B', 'tools/import/unpack.py', zip, to], { stdio: 'pipe', timeout: 90000 })
  } catch (error) {
    throw new Error('无法解压 ' + basename(zip) + ' ' + error.stderr?.toString().trim().split('\n').at(-1))
  }
}
async function optionalConfig(file) {
  try {
    const stat = await regular(file)
    check(stat.size < 256 * 1024, 'model.json 超过 256 KiB')
    const config = JSON.parse(await readFile(file, 'utf8'))
    check(record(config), 'model.json 应为一个对象')
    return config
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}
function key(name, bucket) {
  const slug = name.toLowerCase().replace(/[ _]+/g, '-')
  return stableKey(slug) ? slug : 'asset-' + digest(bucket + '/' + name).slice(0, 12)
}
async function collect(path, bucket, stage, selection) {
  const info = await regular(path)
  const folder = info.isDirectory()
  const zip = !folder && suffix(path) === '.zip'
  const single = !folder && !zip
  const label = folder ? basename(path) : stem(path)
  const source = folder ? path : dirname(path)
  let dir = source,
    files,
    configPath
  if (zip) {
    check(info.size <= 768 * 1024 ** 2, '压缩包超过 768 MiB')
    dir = join(stage, 'unpacked', digest(path).slice(0, 16))
    await mkdir(dir, { recursive: true })
    extract(path, dir)
  }
  if (!single) {
    files = await tree(dir)
    if (!files.length) return
    const configs = files.filter((f) => basename(f) === 'model.json')
    check(configs.length <= 1, '一个文件夹只能放一个资源包，发现多个 model.json')
    configPath = configs[0] ?? join(dir, 'model.json')
  } else {
    if (!supported.has(suffix(path))) {
      if (/\.(md|json|txt|png|jpg|jpeg|webp|mtl|bin|tga|psd|pdf|bmp|hdr|exr)$/i.test(path)) return
      throw new Error('格式暂不支持，请保留原件并提供 GLB、glTF、FBX、OBJ、BLEND 或 ZIP')
    }
    configPath = join(dir, label + '.json')
    files = [path]
  }
  const config = await optionalConfig(configPath)
  if (single && Object.keys(config).length) files.push(configPath)
  const id = config.id ?? key(label, bucket)
  selection.candidate = id
  if (selection.only && selection.only !== id) return
  const models = files.filter((file) => supported.has(suffix(file)))
  check(models.length, '未找到模型。请将每个 ZIP 直接放在对应的分类下')
  check(stableKey(id), '编号应以小写字母开头，仅含小写字母、数字与短横线')
  const target = buckets[bucket]
  const kind = target === 'character' || target === 'suit' ? target : 'equipment'
  check(config.kind === undefined || config.kind === kind, 'model.json 类型与投放目录不一致')
  const { files: map, ...data } = config
  const pack = { ...data, id, name: data.name ?? label, kind }
  if (map !== undefined)
    check(record(map) && Object.values(map).every((v) => typeof v === 'string'), 'files 应包含相对路径')
  const base = dirname(configPath)
  const locate = (name) => {
    const file = within(base, name)
    check(models.includes(file), '找不到指定的源模型 ' + name)
    return file
  }
  const sources = Object.create(null)
  if (kind === 'suit') {
    if (map) for (const [k, v] of Object.entries(map)) sources[k] = locate(v)
    else if (models.length === 1) sources.suit = models[0]
    else
      for (const file of models) {
        const k = stem(file).toLowerCase()
        check(!Object.hasOwn(sources, k), '重复的模型 ' + k + '，请用 files 指定')
        Object.defineProperty(sources, k, { value: file, enumerable: true })
      }
  } else {
    check(!map || (Object.keys(map).length === 1 && map[target]), 'files 应只指定 ' + target)
    check(map || models.length === 1, '存在多个模型，请在 model.json 的 files 中指定主文件')
    sources[target] = map ? locate(map[target]) : models[0]
  }
  if (kind === 'equipment') check(!pack.items || pack.items[0]?.slot === target, '装备配置与投放部位不一致')
  const signature = digest(bucket + '/' + label + '\n' + (await fingerprint(source, zip ? [path] : files)))
  return { dir, files, single, signature, pack, sources, target, path }
}
export async function discover(root, run, only) {
  const packages = [],
    errors = []
  const canonical = await realpath(root)
  const seen = new Set()
  for (const bucket of Object.keys(buckets)) {
    const path = join(root, bucket)
    let names
    try {
      const entries = await readdir(path)
      check((await realpath(path)) === join(canonical, bucket), '分类目录不能使用软链接')
      names = entries.sort()
    } catch (err) {
      if (err.code !== 'ENOENT') errors.push({ file: bucket, error: err.message })
      continue
    }
    for (const name of names) {
      if (skip(name)) continue
      const label = join(bucket, name)
      const selection = { only, candidate: key(stem(name), bucket) }
      try {
        const source = await collect(join(path, name), bucket, run, selection)
        if (!source || (only && source.pack.id !== only)) continue
        check(!seen.has(source.pack.id), '重复资源编号 ' + source.pack.id)
        seen.add(source.pack.id)
        packages.push(source)
      } catch (err) {
        if (!only || only === selection.candidate) errors.push({ file: label, error: err.message })
      }
    }
  }
  if (only && !packages.length && !errors.length) errors.push({ file: only, error: '没有找到此编号' })
  return { packages, errors }
}
