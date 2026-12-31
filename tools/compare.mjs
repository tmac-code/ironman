import { saveSuit } from './package-suits.mjs'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

const root = process.env.STUDIO_OUTPUT || 'docs/verification/models'
const portrait = { width: 576, height: 920 }
const shots = {
  pilot: { only: [], view: 'flat', ...portrait },
  hero: { view: 'hero', yaw: 18, grip: 0.77, ...portrait },
  front: { view: 'flat', yaw: 0, visor: 1, ...portrait },
  side: { view: 'flat', yaw: 90, visor: 1, ...portrait },
  back: { view: 'flat', yaw: 180, visor: 1, ...portrait },
  'visor-open': { view: 'helmet', yaw: 18, visor: 0, width: 540, height: 550 },
  'visor-half': { view: 'helmet', yaw: 18, visor: 0.52, width: 540, height: 550 },
  'visor-closed': { view: 'helmet', yaw: 18, visor: 1, width: 540, height: 550 },
  'pack-in': { view: 'pack', yaw: 165, width: 672, height: 480 },
  'pack-out': { view: 'pack', yaw: 165, open: 1, width: 672, height: 480 },
  exploded: { view: 'burst', visor: 1, width: 870, height: 900 },
  launch: { view: 'action', action: 'fly', yaw: 22, width: 576, height: 920 },
  shark: { view: 'flat', theme: 'ocean', yaw: 18, visor: 1, ...portrait },
  engineer: { view: 'flat', theme: 'thunder', yaw: 18, visor: 1, ...portrait },
  submerged: { view: 'action', theme: 'ocean', action: 'dive', yaw: 24, ...portrait },
  load: { view: 'action', theme: 'thunder', action: 'carry', yaw: -34, ...portrait },
  mix: {
    theme: 'flame',
    mixed: { helmet: 'ocean', arms: 'thunder', legs: 'thunder' },
    view: 'action',
    action: 'fly',
    yaw: -20,
    ...portrait,
  },
}
const wanted = process.argv.slice(2)
const server = await createServer({ server: { host: '127.0.0.1', port: 5194, watch: null, hmr: false } })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  await mkdir(root, { recursive: true })
  const page = await browser.newPage()
  page.on('pageerror', (err) => console.error(err))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || (msg.type() === 'warning' && !msg.text().includes('GPU stall')))
      console.log(msg.text().slice(0, 210))
  })
  await page.goto(server.resolvedUrls.local[0] + 'tools/studio.html')
  for (const [name, options] of Object.entries(shots)) {
    if (wanted.length && !wanted.includes(name)) continue
    const { image, draws, faces } = await page.evaluate(
      async (options) => (await import('/tools/fitting.ts')).shoot(options),
      options,
    )
    if (!image || image.length < 1000) throw new Error('Missing ' + name)
    await writeFile(root + '/' + name + '.webp', Buffer.from(image, 'base64'))
    console.log(name, draws, faces)
  }
  if (wanted.includes('glb')) {
    for (const suit of ['flame', 'ocean', 'thunder']) {
      const asset = await page.evaluate(
        async (id) => (await import('/tools/fitting.ts')).exportSuit(id),
        suit,
      )
      await saveSuit(Buffer.from(asset, 'base64'), suit)
    }
  }
} finally {
  await browser.close()
  await server.close()
}
