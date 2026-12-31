import { chromium } from '@playwright/test'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'

const manifestId = new URL('/', process.env.GAME_URL || 'http://127.0.0.1:4180').href
assert(['localhost', '127.0.0.1'].includes(new URL(manifestId).hostname))
await mkdir('.local/verification', { recursive: true })
const dir = await mkdtemp(resolve('.local/pwa-'))
const home = {
  HOME: dir,
  XDG_DATA_HOME: join(dir, 'data'),
  XDG_CONFIG_HOME: join(dir, 'config'),
  XDG_CACHE_HOME: join(dir, 'cache'),
  XDG_RUNTIME_DIR: join(dir, 'runtime'),
  XDG_DESKTOP_DIR: join(dir, 'Desktop'),
}
for (const key of Object.values(home)) await mkdir(key, { recursive: true, mode: 0o700 })
const context = await chromium.launchPersistentContext(join(dir, 'profile'), {
  channel: 'chromium',
  headless: false,
  viewport: null,
  env: { ...process.env, ...home },
  locale: 'zh-CN',
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-first-run',
    '--window-size=450,888',
    '--ozone-platform=x11',
  ],
})
let installed = false
let session
try {
  const page = context.pages()[0]
  await page.goto(manifestId)
  await page.waitForSelector('.game[data-offline=base]')
  session = await context.newCDPSession(page)
  const info = await session.send('Page.getAppManifest')
  const errors = await session.send('Page.getInstallabilityErrors')
  assert.deepEqual(info.errors, [])
  assert.deepEqual(errors.installabilityErrors, [])
  const manifest = JSON.parse(info.data)
  assert.equal(manifest.display, 'standalone')
  assert.equal(new URL(manifest.start_url, manifestId).href, manifestId)
  console.log('Installability passed', manifest.name, info.url)
  await session.send('PWA.install', { manifestId })
  installed = true
  await session.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' })
  await context.setOffline(true)
  // An installation can also create a regular tab. Check the display mode
  // of the actual window the browser creates after launch.
  const launched = context.waitForEvent('page', {
    timeout: 45000,
    predicate: async (p) => {
      await p.waitForLoadState('domcontentloaded')
      return (
        p.url() === manifestId && (await p.evaluate(() => matchMedia('(display-mode: standalone)').matches))
      )
    },
  })
  const [app, appInfo] = await Promise.all([launched, session.send('PWA.launch', { manifestId })])
  await app.waitForSelector('.game[data-offline=base][aria-busy=false]')
  assert.equal(await app.evaluate(() => navigator.onLine), false)
  assert(await app.evaluate(() => matchMedia('(display-mode: standalone)').matches))
  await app.getByRole('button', { name: '烈焰先锋 焰猫头盔' }).click()
  await app.locator('.wear[aria-pressed=true]').waitFor()
  await app.waitForTimeout(1700)
  await app.screenshot({ path: '.local/verification/standalone.png' })
  await app.reload()
  await app.locator('.wear[aria-pressed=true]').waitFor()
  console.log('Offline standalone launch, equip, refresh and restore passed', !!appInfo.targetId)
} finally {
  if (installed) await session.send('PWA.uninstall', { manifestId }).catch(console.warn)
  await context.close()
  await rm(dir, { recursive: true, force: true })
}
