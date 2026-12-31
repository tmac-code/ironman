import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { extname } from 'node:path'

const origin = new URL(process.env.GAME_URL || 'http://127.0.0.1:4180')
assert(['localhost', '127.0.0.1'].includes(origin.hostname), 'Only use an isolated local preview')
const json = await readFile('dist/resources.json', 'utf8')
const release = JSON.parse(json)
const service = await readFile('dist/sw.js', 'utf8')
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
}
assert.equal(new Set(release.files.map((f) => f.path)).size, release.files.length)
const packs = JSON.parse(await readFile('src/config/library.json', 'utf8'))
const slots = ['helmet', 'chest', 'arms', 'legs', 'boots', 'pack']
const builtin = ['ocean', 'thunder'].flatMap((theme) =>
  slots.map((slot) => '/models/equipment/' + theme + '/' + slot + '.glb'),
)
const imported = packs.flatMap((pack) =>
  (pack.kind === 'character' ? ['character'] : pack.items.map((item) => item.slot)).map(
    (file) => '/models/library/' + pack.id + '/' + file + '.glb',
  ),
)
const pilot = '/models/library/acan/character.glb'
assert(imported.includes(pilot) && release.files.some((f) => f.path === pilot && f.base))
assert(
  !release.files.some(
    ({ path }) =>
      path === '/models/characters/boy.glb' ||
      path === '/icons/pilot.webp' ||
      path.startsWith('/models/library/lan/'),
  ),
)
assert.deepEqual(
  release.files
    .filter((f) => !f.base)
    .map((f) => f.path)
    .sort(),
  [...builtin, ...imported.filter((path) => path !== pilot)].sort(),
)
for (const path of imported)
  assert(
    release.files.some((f) => f.base && f.path === path.replace(/\.glb$/, '.webp')),
    'missing thumbnail ' + path,
  )
assert(!release.files.some((f) => f.path.includes('/incoming/') || /\.(blend|obj|fbx|zip)$/.test(f.path)))
assert(service.startsWith('const manifest=' + json + ';\n'))
async function fetchFile(path, expectedType) {
  const response = await fetch(new URL(path, origin), { redirect: 'error' })
  assert.equal(response.status, 200, path)
  assert.equal(response.headers.get('content-type')?.split(';')[0], expectedType, path)
  const header = response.headers.get('cache-control') || ''
  if (path.startsWith('/assets/')) assert(header.includes('immutable'), path)
  else assert(/no-cache|no-store/.test(header), path)
  return Buffer.from(await response.arrayBuffer())
}
const totals = { base: 0, optional: 0 }
for (const file of release.files) {
  const data = await fetchFile(file.path, types[extname(file.path)])
  assert.equal(data.length, file.bytes, file.path)
  assert.equal(createHash('sha256').update(data).digest('hex'), file.hash, file.path)
  totals[file.base ? 'base' : 'optional'] += data.length
}
assert.equal((await fetchFile('/resources.json', types['.json'])).toString(), json)
assert.equal((await fetchFile('/sw.js', types['.js'])).toString(), service)
assert.deepEqual(await fetchFile('/', types['.html']), await readFile('dist/index.html'))
assert.equal((await fetch(new URL('/models/not-a-file.glb', origin))).status, 404)
console.log(
  release.version,
  release.files.length,
  'assets verified',
  totals,
  'entry, manifest, worker and 404 OK',
)
