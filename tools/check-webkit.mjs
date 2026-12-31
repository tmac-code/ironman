import { webkit, expect } from '@playwright/test'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import assert from 'node:assert/strict'

const origin = new URL(process.env.GAME_URL || 'http://127.0.0.1:4180')
assert(['127.0.0.1', 'localhost'].includes(origin.hostname))
const out = resolve('.local/verification')
await mkdir(out, { recursive: true })

// A minimal Linux host can keep optional WPE libraries private to this project.
const usr = resolve('.local/webkit/runtime/usr')
const lib = usr + '/lib/x86_64-linux-gnu'
const bundle = dirname(webkit.executablePath()) + '/minibrowser-wpe'
const custom = existsSync(lib + '/libGLESv2.so.2') && existsSync(bundle + '/bin/MiniBrowser')
const browser = await webkit.launch(
  custom
    ? {
        executablePath: bundle + '/bin/MiniBrowser',
        env: {
          ...process.env,
          WEBKIT_EXEC_PATH: bundle + '/bin',
          WEBKIT_INJECTED_BUNDLE_PATH: bundle + '/lib',
          WEBKIT_INSPECTOR_RESOURCES_PATH: bundle + '/share',
          WEBKIT_FORCE_COMPLEX_TEXT: '1',
          LD_LIBRARY_PATH: [
            bundle + '/lib',
            bundle + '/sys/lib',
            lib,
            usr + '/lib',
            process.env.LD_LIBRARY_PATH,
          ]
            .filter(Boolean)
            .join(':'),
          GST_PLUGIN_PATH_1_0: lib + '/gstreamer-1.0',
          GIO_EXTRA_MODULES: lib + '/gio/modules',
          XDG_DATA_DIRS: usr + '/share:/usr/local/share:/usr/share',
          LIBGL_ALWAYS_SOFTWARE: '1',
        },
      }
    : {},
)
const report = { webkit: browser.version(), viewport: { width: 375, height: 812 }, checks: [] }
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: report.viewport,
    locale: 'zh-CN',
    deviceScaleFactor: 1,
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('THREE.WebGLProgram'))
      errors.push(message.text().slice(0, 240))
  })
  const touch = (name) => page.getByRole('button', { name, exact: true }).tap()
  const ready = async () => {
    await page.waitForSelector('.game[data-offline=base][aria-busy=false]')
    await page.waitForFunction(() => {
      const stats = document.querySelector('canvas')?.dataset
      return stats && Number(stats.frame) > 5 && Number(stats.triangles) > 15000 && stats.yaw !== undefined
    })
  }
  const snapshot = (name) =>
    page.screenshot({ path: out + '/webkit-' + name + '.png', animations: 'disabled' })
  function pass(test) {
    report.checks.push(test)
    console.log('WebKit', test)
  }
  await page.goto(new URL('/?stats=1', origin).href)
  await ready()
  report.version = await page.evaluate(async () => (await (await fetch('/resources.json')).json()).version)
  await snapshot('home')
  pass('WebGL 2 scene and base cache')
  await touch('胸甲')
  await touch('精细拼装 闪电涡轮胸甲')
  await page.waitForSelector('.game[data-mode=bench]')
  await touch('机械臂补齐')
  await page.waitForSelector('[data-piece=core-flame].done')
  await page.waitForSelector('canvas[data-installing=false]')
  await snapshot('core')
  await touch('试穿')
  await touch('战靴')
  await touch('烈焰先锋 双涡轮喷射战靴')
  await page.waitForSelector('.wear[aria-pressed=true]')
  pass('touch selection, chest assembly and jet boots')
  await page.context().setOffline(true)
  await page.reload()
  await ready()
  assert.equal(await page.evaluate(() => navigator.onLine), false)
  await expect(page.getByRole('button', { name: '烈焰先锋 双涡轮喷射战靴' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  pass('offline reload and IndexedDB')
  await touch('启动机甲')
  await page.waitForSelector('.game[data-mode=trial]')
  await touch('喷射跳跃')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.lift) > 0.25)
  await snapshot('jump')
  await touch('返回改装')
  await page.waitForSelector('.game[data-mode=home]')
  assert.deepEqual(errors, [])
  pass('offline jet jump and return')
  await page.context().setOffline(false)
  await page.waitForFunction(() => navigator.onLine)
  await touch('人物与机甲')
  await touch('选择人物 阿灿')
  await page.waitForSelector('canvas[data-character=acan]')
  await touch('背包')
  await touch('冰晶系列 霜翼')
  await page.waitForSelector('.game[aria-busy=false]')
  await touch('试动霜翼')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.wing) < -0.8)
  await snapshot('acan-wings')
  pass('default pilot and wing mechanism')
  await touch('启动机甲')
  await page.waitForSelector('.game[data-mode=trial]')
  await touch('冰冻')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.freeze) > 0.55)
  await snapshot('freeze')
  await page.waitForSelector('canvas[data-action=""]')
  await touch('加速冲刺')
  await page.waitForFunction(() => Number(document.querySelector('canvas')?.dataset.dash) > 0.6)
  await touch('返回改装')
  await page.waitForSelector('.game[data-mode=home]')
  assert.deepEqual(errors, [])
  pass('freeze, thrust-enabled dash and return')
  await writeFile(out + '/webkit.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser.close()
}
