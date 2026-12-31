import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'

const origin = process.env.GAME_URL || 'http://127.0.0.1:4180'
const output = resolve(process.env.PERF_OUTPUT || '.local/verification/performance.json')
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewport = { width: 390, height: 844 }
const connection = { offline: false, downloadThroughput: 2_500_000, uploadThroughput: 1_250_000, latency: 40 }
const report = {
  origin,
  browser: browser.version(),
  gpu: 'SwiftShader',
  viewport,
  connection,
  version: '',
  launches: [],
  scenes: [],
}
const problems = []
async function cold() {
  const context = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    viewport,
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', connection)
  await page.addInitScript(() => {
    window.phase = 'initial'
    window.samples = []
    const observer = new MutationObserver(() => {
      const d = document.querySelector('canvas')?.dataset
      if (!d || d.yaw === undefined || !d.frame) return
      if (!window.firstReady && document.querySelector('.game[aria-busy=false]')) {
        const items = [
          ...performance.getEntriesByType('navigation'),
          ...performance.getEntriesByType('resource'),
        ]
        const sum = (k) => items.reduce((n, item) => n + (item[k] || 0), 0)
        window.firstReady = {
          ms: Math.round(performance.now()),
          bytes: sum('transferSize'),
          decoded: sum('decodedBodySize'),
          initialFiles: items.map((x) => new URL(x.name).pathname),
          quality: d.quality,
        }
      }
      window.samples.push({
        phase: window.phase,
        at: performance.now(),
        triangles: +d.triangles,
        calls: +d.calls,
        rate: +d.rate,
        textures: +d.textures,
        geometries: +d.geometries,
        quality: d.quality,
      })
    })
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-frame'] })
  })
  page.on('pageerror', (err) => problems.push(err.message))
  await page.goto(origin + '/?stats=1')
  await page.waitForFunction(() => !!window.firstReady)
  const start = await page.evaluate(() => window.firstReady)
  report.launches.push(start)
  console.log('Cold open', start.ms, 'ms', start.bytes, 'bytes', start.quality)
  if (start.initialFiles.some((path) => /equipment\/(ocean|thunder)\//.test(path)))
    problems.push('Optional equipment on initial path')
  if (start.ms > 5000 || start.bytes > 8e6) problems.push('Startup budget exceeded')
  return { page, context }
}
try {
  const runs = Number(process.env.COLD_RUNS || 3)
  for (let n = 1; n < runs; n++) await (await cold()).context.close()
  const { page, context } = await cold()
  report.version = await page.evaluate(async () => (await (await fetch('/resources.json')).json()).version)
  const phase = (id) =>
    page.evaluate((id) => {
      window.phase = id
    }, id)
  const click = (selector) => page.locator(selector).evaluate((btn) => btn.click())
  const tap = (name) => page.getByRole('button', { name, exact: true }).evaluate((btn) => btn.click())
  const sample = async (minFrames = 4) => {
    await page.waitForFunction(
      (n) => window.samples.filter((row) => row.phase === window.phase).length >= n,
      minFrames,
    )
  }
  const equip = async (slot, theme) => {
    await tap(slot)
    await click('.card[data-theme=' + theme + '] .wear')
    await page.waitForSelector('.game[aria-busy=false]')
    await page.waitForTimeout(490)
  }
  const settle = async (ms = 450) => {
    await page.waitForSelector('.game[aria-busy=false] canvas[data-installing=false]')
    await page.waitForTimeout(ms)
  }
  await page.waitForSelector('.game[data-offline=base]')
  await phase('idle')
  await page.waitForTimeout(2800)
  await phase('rotation')
  await page.mouse.move(105, 230)
  await page.mouse.down()
  await page.mouse.move(295, 230, { steps: 9 })
  await page.mouse.move(105, 230, { steps: 9 })
  await page.mouse.up()
  await phase('closeup')
  await tap('胸甲')
  await click('.card[data-theme=flame] .build-part')
  await page.waitForSelector('.game[data-mode=bench]')
  await tap('机械臂补齐')
  await click('[data-piece=shoulders-flame]')
  await tap('装上')
  await click('[data-piece=rotor]')
  await settle(1300)
  await tap('试穿')
  await tap('设置')
  await tap('全部拆卸')
  await tap('确认拆卸')
  await settle()
  for (const [theme, action] of [
    ['flame', '飞行'],
    ['ocean', '潜水'],
    ['thunder', '搬运'],
  ]) {
    await phase('equip-' + theme)
    for (const slot of ['头盔', '胸甲', '手臂', '腿甲', '战靴', '背包']) await equip(slot, theme)
    await settle()
    await phase(theme)
    await page.waitForTimeout(1600)
    await phase('transform-' + theme)
    await tap('启动机甲')
    await page.waitForSelector('.game[data-mode=transform]')
    if (theme !== 'flame') {
      await sample(3)
      await tap('跳过')
    }
    await page.waitForSelector('.game[data-mode=trial]')
    await phase(action)
    await tap(action)
    await page.waitForTimeout(3800)
    await phase('return-' + theme)
    await tap('返回改装')
    await page.waitForSelector('.game[data-mode=home]')
  }
  await phase('high')
  await tap('设置')
  await tap('高清')
  await tap('关闭')
  await page.waitForSelector('canvas[data-quality=high]')
  await page.waitForFunction(
    () => window.samples.filter((s) => s.phase === 'high' && s.quality === 'high').length >= 9,
  )
  // Leave the engineer's arms and legs in place. This is the mixed build
  // from §5.5, now with dynamic shadows, followed by repeated pack swaps.
  await phase('mixed-high')
  for (const [slot, theme] of [
    ['头盔', 'ocean'],
    ['胸甲', 'flame'],
    ['战靴', 'flame'],
    ['背包', 'flame'],
  ])
    await equip(slot, theme)
  await settle()
  await phase('mixed-flight')
  await tap('启动机甲')
  await page.waitForSelector('.game[data-mode=transform]')
  await tap('跳过')
  await page.waitForSelector('.game[data-mode=trial]')
  await tap('飞行')
  await page.waitForSelector('canvas[data-action=fly]')
  await sample(15)
  await tap('返回改装')
  await page.waitForSelector('.game[data-mode=home]')
  let firstCycle
  for (let round = 1; round <= 4; round++) {
    await phase('packs-' + round)
    for (const theme of ['ocean', 'thunder', 'flame']) await equip('背包', theme)
    await settle()
    await sample()
    const memory = await page.evaluate(() => {
      const { geometries, textures } = window.samples.at(-1)
      return { geometries, textures }
    })
    firstCycle ??= memory
    if (memory.geometries > firstCycle.geometries || memory.textures > firstCycle.textures)
      problems.push('Retained resources after pack cycle ' + round)
  }
  const observed = await page.evaluate(() => window.samples)
  for (const phase of new Set(observed.map((s) => s.phase))) {
    const all = observed.filter((s) => s.phase === phase)
    const max = (key) => Math.max(...all.map((s) => s[key]))
    const duration = all.slice(1).reduce((sum, s, i) => sum + (s.at - all[i].at), 0)
    const row = {
      phase,
      frames: all.length,
      avgFps: duration ? +((1000 * (all.length - 1)) / duration).toFixed(1) : null,
      triangles: max('triangles'),
      calls: max('calls'),
      textures: max('textures'),
      geometries: max('geometries'),
      levels: [...new Set(all.map((s) => s.quality))],
    }
    report.scenes.push(row)
    console.log(phase, row.triangles, row.calls, row.avgFps)
    if (row.triangles > 100000 || row.calls > 80) problems.push('Scene budget exceeded ' + phase)
  }
  await context.close()
} finally {
  await browser.close()
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, JSON.stringify({ ...report, problems }, null, 2) + '\n')
}
if (problems.length) throw new Error(problems.join(', '))
