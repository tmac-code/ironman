import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

mkdirSync('public/icons/parts', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5189, watch: null, hmr: false } })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (err) => console.error(err))
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text())
  })
  await page.goto(server.resolvedUrls.local[0] + 'tools/studio.html')
  const photos = await page.evaluate(async () => (await import('/tools/thumbnail.ts')).photos)
  for (const shot of photos) {
    if (shot.file.startsWith('/models/library/')) continue
    if (
      process.argv.length > 2 &&
      !process.argv.includes(shot.id) &&
      !(shot.piece && process.argv.includes('parts'))
    )
      continue
    const image = await page.evaluate(async (shot) => (await import('/tools/thumbnail.ts')).shoot(shot), shot)
    if (!image || image.length < 450) throw new Error('Missing ' + shot.file)
    writeFileSync('public' + shot.file, Buffer.from(image, 'base64'))
    console.log(shot.file)
  }
} finally {
  await browser.close()
  await server.close()
}
