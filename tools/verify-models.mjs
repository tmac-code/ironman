import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'

const server = await createServer({ server: { host: '127.0.0.1', port: 5195, watch: null, hmr: false } })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  const failures = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') failures.push(msg.text().slice(0, 200))
  })
  await page.goto(server.resolvedUrls.local[0] + 'tools/studio.html')
  const data = await page.evaluate(async () => (await import('/tools/verify-models.ts')).examine())
  if (failures.length) throw new Error(failures.join('\n'))
  await mkdir('.local/verification', { recursive: true })
  await writeFile('.local/verification/rigs.json', JSON.stringify(data, null, 2) + '\n')
  console.log(data.rows.length, 'items,', data.tests, 'paint checks,', data.combos, 'chest combinations')
  console.log(data.fittings.length, 'character/outfit combinations checked in three poses')
  console.log('GPU memory before and after cleanup', data.memory, data.released)
} finally {
  await browser.close()
  await server.close()
}
