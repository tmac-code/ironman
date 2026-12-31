import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import type { ResourceList } from '../../src/offline/manifest'
import { expect, test } from './harness'

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
}

// Serve three releases on an ephemeral loopback origin. The live preview and
// other browser tabs never see the deliberately corrupt second release.
test('P8 update rejects incomplete releases and carries verified optional assets to a new offline version', async ({
  game: g,
  page,
  context,
}) => {
  test.setTimeout(120000)
  const original: ResourceList = JSON.parse(await readFile('dist/resources.json', 'utf8'))
  const worker = await readFile('dist/sw.js', 'utf8')
  const body = worker.slice(worker.indexOf('\n') + 1)
  const token = 'READY'
  const extra = {
    path: '/patch.txt',
    hash: createHash('sha256').update(token).digest('hex'),
    bytes: token.length,
    base: true,
  }
  let manifest = original
  let bytes = 'ERROR'
  let helmetRequests = 0
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://localhost').pathname
    res.setHeader('Content-Type', types[extname(path) || '.html'] || 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-store')
    if (path === '/sw.js') return res.end('const manifest=' + JSON.stringify(manifest) + ';\n' + body)
    if (path === '/resources.json') return res.end(JSON.stringify(manifest))
    if (path === extra.path) return res.end(bytes)
    if (path === '/models/equipment/ocean/helmet.glb') helmetRequests++
    const asset = path === '/' ? '/index.html' : path
    if (!original.files.some((file) => file.path === asset)) return res.writeHead(404).end()
    try {
      res.end(await readFile('dist' + asset))
    } catch {
      res.writeHead(500).end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing loopback test server')
  const version = () => page.evaluate(async () => (await (await fetch('/resources.json')).json()).version)
  const update = () =>
    page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready
      const changed = new Promise<string>((resolve) => {
        reg.addEventListener(
          'updatefound',
          () => {
            const candidate = reg.installing!
            candidate.addEventListener('statechange', () => {
              if (candidate.state === 'redundant' || candidate.state === 'installed') resolve(candidate.state)
            })
          },
          { once: true },
        )
      })
      await reg.update()
      return changed
    })
  try {
    await page.goto('http://127.0.0.1:' + address.port + '/?stats=1')
    await g.idle()
    await expect(g.main).toHaveAttribute('data-offline', 'base', { timeout: 25000 })
    await g.choose('ocean-helmet')
    await expect.poll(async () => (await g.db()).project.worn.helmet).toBe('ocean-helmet')
    const saved = await g.db()
    await page.evaluate(() => caches.open('unrelated-app').then(() => {}))
    expect(await version()).toBe(original.version)
    manifest = { ...original, files: [...original.files, extra], version: 'incomplete' }
    expect(await update()).toBe('redundant')
    expect(await version()).toBe(original.version)
    await context.setOffline(true)
    await g.reload()
    await expect(g.main).toHaveAttribute('data-offline', 'base')
    await expect(g.btn('深海鲨鱼 鲨鱼头盔')).toHaveAttribute('aria-pressed', 'true')
    await context.setOffline(false)
    manifest = { ...manifest, version: 'checked-v2' }
    bytes = token
    expect(await update()).toBe('installed')
    expect(await version()).toBe(original.version)
    await g.downloadPanel()
    await expect(g.btn('重开并使用新版')).toBeEnabled()
    await g.snap('update')
    await Promise.all([page.waitForEvent('load'), g.tap('重开并使用新版')])
    await g.idle()
    await expect(g.main).toHaveAttribute('data-offline', 'base')
    await expect.poll(version).toBe('checked-v2')
    await expect
      .poll(() => page.evaluate(async () => (await caches.keys()).sort()))
      .toEqual([manifest.namespace + manifest.version, 'unrelated-app'].sort())
    await context.setOffline(true)
    await g.reload()
    await expect(g.btn('深海鲨鱼 鲨鱼头盔')).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(async () => await (await fetch('/patch.txt')).text())).toBe(token)
    expect(await g.db()).toEqual(saved)
    expect(helmetRequests).toBe(1)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
