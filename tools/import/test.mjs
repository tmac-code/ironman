/** Exercise the public commands on a private copy. Never install test art into the user's library. */
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, writeFile, appendFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { mergeDocuments, unpartition } from '@gltf-transform/functions'
import sharp from 'sharp'
import { MeshoptDecoder } from 'meshoptimizer'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

await mkdir('.local', { recursive: true })
const sandbox = await mkdtemp(resolve('.local/import-test-'))
console.log('隔离验证目录', sandbox)
const path = (...parts) => join(sandbox, ...parts)
const publicModels = path('public/models/library')
const file = path('src/config/library.json')
const root = path('design/incoming')
const stage = path('.local/model-library/staged')
const json = async (f) => JSON.parse(await readFile(f, 'utf8'))
const output = async (f, data) => writeFile(f, JSON.stringify(data, null, 2))
for (const name of [
  'src',
  'public',
  'tools',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
])
  await cp(name, path(name), { recursive: true })
await cp('design/templates', root, { recursive: true })
const helmets = join(root, 'equipment/helmets')
await mkdir(helmets, { recursive: true })
const before = await json(file)
const run = (command, args = [], expected) => {
  const result = spawnSync(process.execPath, ['tools/import/run.mjs', command, ...args], {
    cwd: sandbox,
    encoding: 'utf8',
    timeout: 300000,
  })
  if (expected) {
    assert.equal(result.status, 1, result.stdout + result.stderr)
    assert.match(result.stderr, expected)
    console.log('拒绝通过', expected.source)
  } else {
    assert.equal(result.status, 0, result.stdout + result.stderr)
    console.log(command, args.join(' '), '通过')
  }
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const reference = join(root, 'suits/suit-reference')
const suit = await json(join(reference, 'model.json'))
// Single-file six-slot suit with identical geometry to the multi-file example.
const doc = new Document()
const scene = doc.createScene('Grouped')
for (const { slot } of suit.items) {
  const input = await io.read(join(reference, slot + '.glb'))
  const copy = mergeDocuments(doc, input)
  const subtree = copy.get(input.getRoot().listScenes()[0])
  const node = doc.createNode(slot)
  for (const child of subtree.listChildren()) node.addChild(child)
  subtree.dispose()
  scene.addChild(node)
}
await doc.transform(unpartition())
await io.write(join(root, 'suits/unified.glb'), doc)
await output(join(root, 'suits/unified.json'), { ...suit, id: 'unified', name: '单文件测试' })

// Standalone helmet using a glTF with external buffers and a genuine base-color map.
const materialDir = join(helmets, 'textured')
await mkdir(materialDir, { recursive: true })
const helmet = await io.read(join(reference, 'helmet.glb'))
const buffer = helmet.getRoot().listBuffers()[0]
const texture = helmet
  .createTexture('paint')
  .setImage(
    await sharp({ create: { width: 3072, height: 128, channels: 3, background: '#e8a899' } })
      .png()
      .toBuffer(),
  )
  .setMimeType('image/png')
for (const mesh of helmet.getRoot().listMeshes())
  for (const primitive of mesh.listPrimitives()) {
    const mat = primitive.getMaterial()
    if (mat.getName() !== 'enamel') continue
    mat.setBaseColorTexture(texture)
    const count = primitive.getAttribute('POSITION').getCount()
    const uv = helmet
      .createAccessor()
      .setType('VEC2')
      .setArray(new Float32Array(count * 2))
      .setBuffer(buffer)
    primitive.setAttribute('TEXCOORD_0', uv)
  }
await io.write(join(materialDir, 'helmet.gltf'), helmet)
assert((await readdir(materialDir)).some((f) => f.endsWith('.png')))
await cp(join(root, 'pilot.blend'), join(root, 'characters/source-rig.blend'))
await cp(join(root, 'fitting.blend'), join(root, 'suits/guide.blend'))
await mkdir(join(root, 'equipment/boots'), { recursive: true })
await cp(join(root, 'fitting.blend'), join(root, 'equipment/boots/guide-shoes.blend'))
await cp(join(root, 'characters/pilot-reference/model.glb'), join(root, 'characters/人物测试.glb'))
const scaled = await io.read(join(root, 'characters/pilot-reference/model.glb'))
const actor = scaled.getRoot().listScenes()[0]
const wrapper = scaled.createNode('ScaleSource').setScale([0.32, 0.32, 0.32]).setTranslation([0, -0.19, 0])
for (const child of actor.listChildren()) wrapper.addChild(child)
actor.addChild(wrapper)
scaled
  .getRoot()
  .listNodes()
  .find((node) => node.getName() === 'head')
  .setName('Rig:Head')
await io.write(join(root, 'characters/foreign.glb'), scaled)
await output(join(root, 'characters/foreign.json'), {
  name: '异名骨架',
  avatar: { rig: 'native', bones: { head: 'Rig:Head' } },
})
execFileSync(
  'blender',
  [
    '--background',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python',
    'tools/import/fixtures.py',
    '--',
    helmets,
  ],
  { stdio: 'pipe' },
)
execFileSync(
  'python3',
  [
    '-c',
    `
from pathlib import Path
from zipfile import ZipFile
root=Path('design/incoming')
with ZipFile(root/'equipment/helmets/zip-guide.zip','w') as archive:
    archive.write(root/'suits/suit-reference/helmet.glb','test/helmet.glb')
`,
  ],
  { cwd: sandbox },
)
const objBundle = join(helmets, 'obj-bundle')
await mkdir(objBundle)
const sphere = await readFile(join(helmets, 'obj-guide.obj'), 'utf8')
await writeFile(
  join(objBundle, 'helmet.obj'),
  'mtllib helmet.mtl\n' + sphere.replace(/^f /m, 'usemtl enamel\nf '),
)
await writeFile(join(objBundle, 'helmet.mtl'), 'newmtl enamel\nKd 0.04 0.68 0.32\n')
// A GLB copied from Windows can leave a download metadata file beside it.
if (process.platform !== 'win32') await writeFile(join(root, 'characters/foreign.glb:Zone.Identifier'), '')
run('scan')
run('import')
const report = await json(path('.local/model-library/import.json'))
const count = 14
assert.equal(report.entries.length, count)
const guide = report.entries.find((p) => p.id === 'guide')
const guideManifest = await json(join(stage, 'guide/pack.json'))
assert(guideManifest.items.every((p) => p.template === 'flame'))
for (const [slot, info] of Object.entries(guide.models)) {
  const ref = report.entries.find((p) => p.id === 'suit-reference').models[slot]
  assert.equal(info.triangles, ref.triangles)
  assert.deepEqual(info.anchors.sort(), ref.anchors.sort())
  assert(!info.nodes.includes('GuideRig'))
  for (const row of [info, report.entries.find((p) => p.id === 'unified').models[slot]]) {
    assert.equal(row.nodes.length, ref.nodes.length, '未彻底分离的部位 ' + slot)
    assert(row.bytes < ref.bytes * 1.25, '额外的网格或纹理 ' + slot)
  }
  assert(info.dimensions.every((v, i) => Math.abs(v - ref.dimensions[i]) < 0.001))
}
assert.deepEqual(
  report.entries.find((p) => p.id === 'guide-shoes').models.boots.dimensions,
  guide.models.boots.dimensions,
)
assert(report.entries.find((p) => p.id === 'obj-bundle').models.helmet.materials.includes('enamel'))
const foreign = report.entries.find((p) => p.id === 'foreign')
assert(Math.abs(foreign.models.character.dimensions[1] - 5.58) < 0.001)
assert(Math.abs(foreign.models.character.min[1]) < 0.001)
assert.equal((await json(join(stage, 'foreign/pack.json'))).avatar.bones.head, 'pilot_head')
for (const { id } of report.entries) {
  const { views } = await json(join(stage, id, 'inspection.json'))
  assert.equal(views.length, 3)
  assert(
    Object.values(report.entries.find((entry) => entry.id === id).models).every(
      (row) => row.validatorWarnings === 0,
    ),
    'glTF 警告 ' + id,
  )
  assert(views.every((v) => v.triangles > 0))
  const fit = await sharp(join(stage, id, 'fit.webp')).metadata()
  assert.equal(fit.width, 1480)
}
const model = report.entries.find((p) => p.id === 'textured').models.helmet
assert.equal(model.textures, 1)
await MeshoptDecoder.ready
io.registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const fbx = (await io.read(join(stage, 'fbx-guide/files/helmet.glb'))).getRoot()
const baseColor = fbx
  .listMaterials()
  .find((m) => m.getName() === 'enamel')
  ?.getBaseColorFactor()
assert(baseColor && Math.abs(baseColor[1] - 0.68) < 0.01 && Math.abs(baseColor[0] - 0.04) < 0.01)
assert.deepEqual(
  report.entries.find((p) => p.id === 'fbx-guide').models.helmet.dimensions,
  report.entries.find((p) => p.id === 'obj-guide').models.helmet.dimensions,
)
const packed = (await io.read(join(stage, 'textured/files/helmet.glb'))).getRoot()
assert.equal(packed.listTextures()[0].getMimeType(), 'image/webp')
assert(
  packed
    .listTextures()[0]
    .getSize()
    .every((n) => n <= 2048),
)
assert.equal(report.entries.find((p) => p.id === 'source-rig').models.character.skins, 1)
const native = await json(join(stage, 'source-rig/pack.json'))
assert.equal(native.avatar.blink, 'Blink')
assert.equal(native.avatar.smile, 'Smile')
for (const key of ['source-rig', 'pilot-reference']) {
  const sample = await io.read(join(stage, key, 'files/character.glb'))
  assert(
    sample
      .getRoot()
      .listMeshes()
      .every((m) => m.getWeights().every((w) => w === 0)),
    '人物未使用中性站姿',
  )
}
assert.equal(Object.keys(report.entries.find((p) => p.id === 'unified').models).length, 6)
assert.deepEqual(await json(file), before)

const config = join(reference, 'model.json')
const old = await readFile(config)
await appendFile(config, ' ')
run('install', [], /原件有变化/)
assert.deepEqual(await json(file), before)
await writeFile(config, old)
const shot = join(stage, 'suit-reference/files/helmet.webp')
const data = await readFile(shot)
await appendFile(shot, 'x')
run('install', [], /暂存模型或缩略图已变化/)
assert.deepEqual(await json(file), before)
await writeFile(shot, data)
run('install')
const after = await json(file)
assert.equal(after.length, before.length + count)
assert.equal((await readdir(join(publicModels, 'unified'))).filter((f) => f.endsWith('.glb')).length, 6)
run('install', ['--only', 'unified'], /已存在同一编号/)
run('install', ['--only', 'unified', '--replace'])
assert.deepEqual(await json(file), after)
// Simulate an older installed suit with a different saved assembly contract.
const incompatible = structuredClone(after)
const boots = incompatible.find((p) => p.id === 'unified').items.find((i) => i.slot === 'boots')
delete boots.template
boots.parts = [{ id: 'sole', name: '旧鞋底' }]
await output(file, incompatible)
run('install', ['--only', 'unified', '--replace'], /与旧存档不兼容/)
assert.deepEqual(await json(file), incompatible)
await output(file, after)

const bad = path('bad')
await mkdir(join(bad, 'characters'), { recursive: true })
await mkdir(join(bad, 'equipment/helmets'), { recursive: true })
await cp(join(reference, 'helmet.glb'), join(bad, 'characters/bad.glb'))
await cp(join(reference, 'boots.glb'), join(bad, 'equipment/helmets/bad-slot.glb'))
await cp(join(reference, 'helmet.glb'), join(bad, 'equipment/helmets/bad-driver.glb'))
await output(join(bad, 'equipment/helmets/bad-driver.json'), {
  items: [
    {
      name: '失效活动机构',
      slot: 'helmet',
      template: 'flame',
      drivers: [{ node: 'MissingPivot', input: 'open', property: 'position', axis: 'x', amount: 1 }],
    },
  ],
})
await writeFile(join(bad, 'equipment/helmets/incomplete.obj'), 'mtllib missing.mtl\n' + sphere)
await output(join(bad, 'equipment/helmets/escape.gltf'), {
  asset: { version: '2.0' },
  buffers: [{ uri: '../../outside.bin' }],
})
execFileSync(
  'python3',
  [
    '-c',
    `
from zipfile import ZipFile
with ZipFile('bad/characters/invalid.zip','w') as archive:
    archive.writestr('../../invalid.txt','outside')
`,
  ],
  { cwd: sandbox },
)
run('import', ['--source', bad], /压缩包含有无效路径/)
const messages = (await json(path('.local/model-library/import.json'))).errors.map((v) => v.error).join(' ')
assert.match(messages, /人物缺少挂点/)
assert.match(messages, /missing\.mtl/)
assert.match(messages, /MissingPivot/)
assert.match(messages, /挂点不匹配/)
assert.match(messages, /文件必须位于当前资源包/)
await cp(join(reference, 'helmet.glb'), join(bad, 'equipment/helmets/good.glb'))
run('scan', ['--source', bad, '--only', 'good'])
assert.equal((await json(path('.local/model-library/scan.json'))).entries.length, 1)
assert.deepEqual(await json(file), after)

// Launch the actual game in the sandbox, with two more suits and native armatures.
let browser
const server = await createServer({
  root: sandbox,
  server: { host: '127.0.0.1', port: 5199, watch: null, hmr: false },
})
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url + '?stats=1')
  await page.locator('.game[aria-busy=false]').waitFor()
  const tap = async (name) => {
    await page.getByRole('button', { name, exact: true }).tap({ timeout: 15000 })
    await page.locator('.game[aria-busy=false]').waitFor()
  }
  await tap('人物与机甲')
  await tap('选择人物 骨架参考')
  await page.locator('canvas[data-character=pilot-reference]').waitFor()
  await tap('人物与机甲')
  await tap('套装')
  await tap('穿上套装 单文件测试')
  await page.screenshot({ path: path('native-suit.png') })
  await tap('启动机甲')
  await tap('跳过')
  await tap('飞行')
  await page.locator('canvas[data-action=fly]').waitFor()
  await page.screenshot({ path: path('native-flight.png') })
  await tap('返回改装')
  await page.locator('.game[data-mode=home]').waitFor()
  await tap('头盔')
  await tap('下一页装备')
  await tap('人物与机甲')
  await tap('单件')
  await tap('选择装备 textured')
  await page.screenshot({ path: path('textured.png') })
  for (const file of [
    'design/incoming/characters/pilot-reference/model.glb',
    '.local/model-library/import.json',
  ]) {
    const result = await page.request.get(url + file)
    assert([403, 404].includes(result.status()), '开发服务器暴露了 ' + file)
  }
  assert.deepEqual(errors, [])
  console.log('新人物、两种整套文件、贴图和分页已在游戏内验证。正式库未改动。')
} finally {
  await browser?.close()
  await server.close()
}
