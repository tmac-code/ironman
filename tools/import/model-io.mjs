import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { NodeIO, Logger } from '@gltf-transform/core'
import { restBounds } from './skin.mjs'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { meshopt, prune, unpartition, textureCompress, reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import draco from 'draco3dgltf'
import sharp from 'sharp'
import validator from 'gltf-validator'
import { check } from '../../src/config/content.ts'
import { suffix, within } from './inbox.mjs'

const quiet = new Logger(Logger.Verbosity.WARN)
const io = new NodeIO().setLogger(quiet).registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
})
const supported = new Set(ALL_EXTENSIONS.map((e) => e.EXTENSION_NAME))
const round = (value) => Number(value.toFixed(4))
let dracoReady
async function readSource(file, delivery) {
  await MeshoptDecoder.ready
  const bytes = await readFile(file)
  let raw
  if (suffix(file) === '.glb') raw = await io.binaryToJSON(bytes)
  else {
    const json = JSON.parse(bytes.toString('utf8'))
    const resources = Object.create(null)
    for (const { uri } of [...(json.buffers ?? []), ...(json.images ?? [])]) {
      if (!uri || uri.startsWith('data:')) continue
      check(!/[:?#\\]/.test(uri) && !uri.startsWith('/'), '不支持远程或绝对路径 ' + uri)
      const path = within(delivery.dir, resolve(dirname(file), decodeURIComponent(uri)))
      check(delivery.files.includes(path), '请将 glTF 与 BIN 和全部贴图放入同一子目录，缺少 ' + uri)
      resources[uri] = await readFile(path)
    }
    raw = { json, resources }
  }
  check(raw.json.asset?.version === '2.0', '需要 glTF 2.0')
  for (const name of raw.json.extensionsRequired ?? []) check(supported.has(name), '不支持的扩展 ' + name)
  if (raw.json.extensionsUsed?.includes('KHR_draco_mesh_compression')) {
    dracoReady ??= draco.createDecoderModule()
    io.registerDependencies({ 'draco3d.decoder': await dracoReady })
  }
  const doc = await io.readJSON(raw)
  doc.setLogger(quiet)
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (['KHR_draco_mesh_compression', 'EXT_meshopt_compression'].includes(ext.extensionName)) ext.dispose()
  }
  return doc
}
export async function readModel(file, delivery, scratch, key) {
  if (!['.glb', '.gltf'].includes(suffix(file))) {
    const output = join(scratch, key + '.glb')
    let packageRoot = delivery.dir
    // Don't let a single-file drop silently borrow a texture from a neighbouring delivery.
    if (delivery.single) {
      packageRoot = join(scratch, 'input-' + key)
      await mkdir(packageRoot)
      const local = join(packageRoot, basename(file))
      await copyFile(file, local)
      file = local
    }
    try {
      execFileSync(
        'blender',
        [
          '--background',
          '--factory-startup',
          '--offline-mode',
          '--disable-autoexec',
          '--python-exit-code',
          '1',
          '--python',
          'tools/import/convert.py',
          '--',
          file,
          output,
          packageRoot,
          key,
        ],
        { timeout: 180000, stdio: 'pipe', maxBuffer: 8 * 1024 ** 2 },
      )
    } catch (error) {
      await writeFile(join(scratch, key + '.log'), [error.message, error.stdout, error.stderr].join('\n'))
      const reason = [error.stdout, error.stderr]
        .join('\n')
        .split('\n')
        .filter((s) => /^\w+Error: /.test(s))
        .at(-1)
      throw new Error('Blender 转换失败，' + (reason ?? '详见 ' + join(scratch, key + '.log')))
    }
    file = output
  }
  const doc = await readSource(file, delivery)
  const root = doc.getRoot()
  check(root.listScenes().length === 1, '每个文件应只有一个场景')
  check(root.listMeshes().length, '缺少网格')
  check(
    !root
      .listExtensionsUsed()
      .some((e) =>
        ['KHR_texture_basisu', 'EXT_mesh_gpu_instancing', 'KHR_lights_punctual', 'EXT_texture_avif'].includes(
          e.extensionName,
        ),
      ),
    '请烘焙实例、删除灯光，贴图改为 PNG、JPEG 或 WebP',
  )
  check(!root.listCameras().length, '请删除相机')
  const dropped = root.listAnimations().length
  for (const anim of root.listAnimations()) anim.dispose()
  // Do not forward author metadata, paths or arbitrary extras into the game.
  for (const property of [
    root,
    ...root.listScenes(),
    ...root.listNodes(),
    ...root.listMaterials(),
    ...root.listTextures(),
    ...root.listSkins(),
    ...root.listAccessors(),
    ...root.listMeshes(),
    ...root.listBuffers(),
  ]) {
    const { targetNames } = property.getExtras()
    property.setExtras(
      Array.isArray(targetNames) && targetNames.every((n) => typeof n === 'string') ? { targetNames } : {},
    )
  }
  return { doc, dropped }
}
export function metrics(doc) {
  const root = doc.getRoot()
  const scene = root.listScenes()[0]
  const { min, max } = restBounds(doc)
  const dimensions = max.map((n, i) => round(n - min[i]))
  let triangles = 0,
    primitives = 0
  scene.traverse((n) => {
    for (const prim of n.getMesh()?.listPrimitives() ?? []) {
      check(prim.getMode() === 4, '仅支持三角网格')
      const count = (prim.getIndices() ?? prim.getAttribute('POSITION')).getCount()
      check(count > 0 && count % 3 === 0, '三角面索引不完整')
      triangles += count / 3
      primitives++
    }
  })
  check(triangles > 0 && dimensions.every(Number.isFinite), '场景缺少可见网格或尺寸错误')
  return {
    triangles,
    primitives,
    dimensions,
    min: min.map(round),
    max: max.map(round),
    roots: scene.listChildren().map((n) => n.getName()),
    nodes: root.listNodes().map((n) => n.getName()),
    materials: root.listMaterials().map((m) => m.getName()),
    textures: root.listTextures().length,
    skins: root.listSkins().length,
  }
}
export async function compact(doc, dest, kind) {
  const root = doc.getRoot()
  const before = metrics(doc)
  const notes = []
  check(before.triangles <= 250000, '单文件超过 25 万三角面，需要先做移动端减面')
  check(before.primitives <= 400, '单文件绘制批次超过 400，需先合并静态网格')
  if (before.triangles > (kind === 'character' ? 60000 : 30000)) notes.push('建议减面并检查移动端帧率')
  if (before.primitives > 48) notes.push('建议按材质合并同一挂点下的静态网格')
  const keep = { keepLeaves: true, keepAttributes: true, keepSolidTextures: true }
  await doc.transform(prune(keep), unpartition())
  if (root.listTextures().length) {
    for (const tex of root.listTextures()) {
      const bytes = tex.getImage()
      check(
        bytes && ['image/png', 'image/jpeg', 'image/webp'].includes(tex.getMimeType()),
        '缺少贴图或不支持其格式',
      )
      const { width, height } = await sharp(bytes, { limitInputPixels: 8192 ** 2 }).metadata()
      check(width && height && width * height <= 8192 ** 2, '单张纹理超过 8192² 像素')
    }
    const params = { encoder: sharp, resize: [2048, 2048], targetFormat: 'webp' }
    await doc.transform(
      textureCompress({
        ...params,
        slots: /^(normalTexture|occlusionTexture|metallicRoughnessTexture)$/,
        lossless: true,
      }),
      textureCompress({ ...params, slots: /^(baseColorTexture|emissiveTexture)$/, quality: 92 }),
    )
    for (const tex of root.listTextures()) {
      const [w, h] = tex.getSize() ?? [Infinity, Infinity]
      check(w <= 2048 && h <= 2048, '贴图未能缩至 2048，请检查材质扩展')
    }
  }
  await MeshoptEncoder.ready
  // Quantizing a previously packed mesh twice or moving a skinned pivot hurts fidelity.
  if (
    before.skins ||
    root.listNodes().some((n) =>
      n
        .getMesh()
        ?.listPrimitives()
        .some((p) => p.listTargets().length),
    ) ||
    doc.hasExtension('KHR_mesh_quantization')
  ) {
    await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }))
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  } else
    await doc.transform(
      meshopt({
        encoder: MeshoptEncoder,
        level: 'medium',
        quantizePosition: 16,
        quantizeNormal: 12,
        quantizeTexcoord: 14,
      }),
    )
  const bytes = await io.writeBinary(doc)
  const checked = await validator.validateBytes(bytes, {
    maxIssues: 80,
    ignoredIssues: ['UNSUPPORTED_EXTENSION', 'UNUSED_OBJECT'],
  })
  const errors = checked.issues.messages.filter((m) => m.severity === 0)
  check(!checked.issues.numErrors, 'glTF 校验错误 ' + (errors[0]?.message ?? checked.issues.numErrors))
  check(bytes.length <= 24 * 1024 ** 2, '单个 GLB 超过 24 MiB，请降低纹理开销')
  const decoded = await io.readBinary(bytes)
  const result = metrics(decoded)
  check(result.triangles === before.triangles, '压缩前后的三角面数量不同')
  await writeFile(dest, bytes)
  return {
    doc: decoded,
    result: { ...result, bytes: bytes.length, notes, validatorWarnings: checked.issues.numWarnings },
  }
}
