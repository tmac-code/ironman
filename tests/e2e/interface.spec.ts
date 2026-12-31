import { character } from '../../src/config/equipment'
import { test, expect, type Workshop } from './harness'

test.setTimeout(150000)

async function targets(g: Workshop) {
  const issues = await g.page.evaluate(() => {
    const issues: string[] = []
    const root = document.querySelector<HTMLElement>('.game')!
    const view = root.getBoundingClientRect()
    for (const btn of root.querySelectorAll('button')) {
      if (!btn.offsetWidth) continue
      const name = (btn.getAttribute('aria-label') || btn.textContent || '').trim()
      if (btn.offsetWidth < 48 || btn.offsetHeight < 48)
        issues.push([name, btn.offsetWidth, btn.offsetHeight].join(' '))
      if (btn.closest('.parts,.control-grid,.window')) continue
      const b = btn.getBoundingClientRect()
      if (b.x < view.x - 1 || b.y < view.y - 1 || b.right > view.right + 1 || b.bottom > view.bottom + 1)
        issues.push('outside ' + name)
      if (document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('button') !== btn)
        issues.push('covered ' + name)
    }
    const stage = root.querySelector('canvas')!.getBoundingClientRect()
    if (stage.height < 190) issues.push('stage height ' + stage.height)
    if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow')
    return issues
  })
  expect(issues).toEqual([])
}

test('P2 touch targets, safe insets and compact layout in each portrait mode', async ({ game: g, page }) => {
  await g.open()
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      (notch) => {
        const css = document.documentElement.style
        css.setProperty('--safe-t', notch ? '44px' : '0px')
        css.setProperty('--safe-b', notch ? '34px' : '0px')
      },
      width === 390 || width === 430,
    )
    await g.snap('home-' + width, 580)
    await targets(g)
    if (width === 390 || width === 430) {
      expect((await g.btn('设置').boundingBox())!.y).toBeGreaterThanOrEqual(43)
      const launch = (await g.btn('启动机甲').boundingBox())!
      expect(launch.y + launch.height).toBeLessThanOrEqual(height - 33)
    }
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await g.choose('flame-chest', true)
  await g.snap('compact-bench', 850)
  await targets(g)
  await g.tap('机械臂补齐')
  await g.tap('试穿')
  await g.choose('flame-pack')
  await g.choose('flame-boots')
  await g.choose('flame-helmet')
  await g.start()
  await g.tap('飞行')
  await g.snap('compact-flight', 850)
  await targets(g)
  await g.exit()
  await g.tap('设置')
  await expect(g.dialog).toBeVisible()
  await expect(g.dialog.getByRole('switch')).toHaveCount(3)
  const sizes = await g.dialog
    .locator('button')
    .evaluateAll((nodes) =>
      nodes.map((n) => [(n as HTMLElement).offsetWidth, (n as HTMLElement).offsetHeight]),
    )
  expect(sizes.flat().every((n) => n >= 48)).toBe(true)
})

test('P3/P4 body taps, category swipe, nested workbench and pinch preserve independent orientations', async ({
  game: g,
  page,
}) => {
  await g.open()
  const touch = await g.pointers()
  const stage = (await g.canvas.boundingBox())!
  const tapBody = (dx: number, fraction: number) =>
    page.touchscreen.tap(stage.x + stage.width * (0.5 + dx), stage.y + stage.height * fraction)
  const chosen = (label: string) => expect(g.btn(label)).toHaveAttribute('aria-pressed', 'true')
  await tapBody(0, 0.404)
  await chosen('胸甲')
  await tapBody(-0.068, 0.898)
  await chosen('战靴')
  await tapBody(0, 0.239)
  await chosen('头盔')
  const start = await g.num('yaw')
  const card = await g.center(page.locator('.card .wear').last())
  await touch('touchStart', card)
  await touch('touchMove', { x: card.x - 110, y: card.y })
  await touch('touchEnd')
  await chosen('胸甲')
  expect(await g.num('yaw')).toEqual(start)
  expect((await g.db()).project.worn.helmet).toBeNull()
  for (let i = 0; i < 3; i++) {
    await touch('touchStart', { x: 46, y: 270 })
    await touch('touchMove', { x: 299, y: 270 })
    await touch('touchEnd')
  }
  await expect.poll(() => g.num('yaw')).toBeGreaterThan(6.28)
  await touch('touchStart', { x: 133, y: 214 }, { x: 257, y: 214 })
  await touch('touchMove', { x: 102, y: 214 }, { x: 288, y: 214 })
  await touch('touchEnd')
  await expect.poll(() => g.num('zoom')).toBeGreaterThan(1.39)
  const yaw = await g.num('yaw'),
    zoom = await g.num('zoom')
  for (const id of ['flame-chest', 'flame-helmet', 'ocean-pack', 'thunder-arms'] as const) {
    await g.choose(id, true)
    await expect.poll(() => g.num('zoom')).toBe(1)
    await touch('touchStart', { x: 138, y: 246 })
    await touch('touchMove', { x: 202, y: 246 })
    await touch('touchEnd')
    await g.tap('试穿')
    await expect.poll(() => g.num('yaw')).toBe(yaw)
    await expect.poll(() => g.num('zoom')).toBe(zoom)
  }
  await expect(page.locator('.socket')).toHaveCount(0)
})

test('P8 rendering quality controls, idle cap, page visibility and automatic resume', async ({
  game: g,
  page,
}) => {
  await g.open()
  await g.tap('设置')
  for (const [label, quality] of [
    ['高清', 'high'],
    ['标准', 'standard'],
    ['流畅', 'low'],
  ]) {
    await g.tap(label)
    await expect(g.canvas).toHaveAttribute('data-quality', quality)
  }
  await g.tap('关闭')
  await expect.poll(() => g.num('rate')).toBe(12)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(g.canvas).toHaveAttribute('data-paused', 'true')
  const frame = await g.num('frame')
  await page.waitForTimeout(620)
  expect(await g.num('frame')).toBe(frame)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(g.canvas).toHaveAttribute('data-paused', 'false')
  await expect.poll(() => g.num('frame')).toBeGreaterThan(frame)
  await g.reload()
  await expect(g.canvas).toHaveAttribute('data-quality', 'low')
  await g.tap('设置')
  await g.tap('自动')
  await expect.poll(async () => (await g.db()).settings.quality).toBe('auto')
})

test('P7 settings persist and real decoded sound stops when muted', async ({ game: g, page }) => {
  await page.addInitScript(() => {
    const trace: { effects: number[]; buzz: number[] } = { effects: [], buzz: [] }
    Object.assign(window, { feedbackTrace: trace })
    Object.defineProperty(navigator, 'vibrate', {
      value: (ms: number) => {
        trace.buzz.push(ms)
        return true
      },
    })
    const play = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && this.buffer.duration > 1) trace.effects.push(args[1] || 0)
      play.apply(this, args)
    }
  })
  const read = () =>
    page.evaluate(
      () => (window as Window & { feedbackTrace?: { effects: number[]; buzz: number[] } }).feedbackTrace!,
    )
  await g.open()
  await g.tap('设置')
  const control = (name: string) => page.getByRole('switch', { name })
  await control('中文语音').tap()
  await control('震动反馈').tap()
  await expect.poll(async () => (await read()).effects.length).toBeGreaterThan(0)
  await control('机械音效').tap()
  await g.snap('settings')
  const before = await read()
  await g.tap('关闭')
  await g.choose('flame-helmet')
  await page.waitForTimeout(1350)
  expect(await read()).toEqual(before)
  await g.reload()
  await g.tap('设置')
  for (const name of ['中文语音', '震动反馈', '机械音效']) {
    await expect(control(name)).toHaveAttribute('aria-checked', 'false')
    await control(name).tap()
  }
  await g.tap('关闭')
  await g.choose('flame-boots')
  await expect.poll(async () => (await read()).buzz).toContain(16)
  await expect.poll(async () => (await read()).effects.some((at) => Math.abs(at - 1.01) < 0.03)).toBe(true)
  expect((await g.db()).settings).toMatchObject({ sound: true, voice: true, haptics: true })
})

test('P8 lost WebGL context pauses and restores the same active assembly', async ({ game: g, page }) => {
  await g.open()
  await g.choose('flame-chest')
  await g.choose('flame-chest', true)
  await g.tap('金属涡轮')
  await expect.poll(() => g.num('exhibitScale')).toBeGreaterThan(2)
  const saved = await g.db()
  const frame = await g.num('frame')
  await g.canvas.evaluate((el) => {
    const gl = (el as HTMLCanvasElement).getContext('webgl2')!
    const ext = gl.getExtension('WEBGL_lose_context')!
    Object.assign(window, { restoreWorkshop: () => ext.restoreContext() })
    ext.loseContext()
  })
  await expect(g.canvas).toHaveAttribute('data-paused', 'true')
  await expect(page.getByRole('status')).toContainText('正在恢复画面')
  await page.evaluate(() => (window as Window & { restoreWorkshop?: () => void }).restoreWorkshop!())
  await g.idle()
  await expect(g.canvas).toHaveAttribute('data-paused', 'false')
  await expect.poll(() => g.num('frame')).toBeGreaterThan(frame + 2)
  await expect.poll(() => g.num('triangles')).toBeGreaterThan(12000)
  expect(await g.db()).toEqual(saved)
  await expect(page.locator('[data-piece=rotor]')).toHaveAttribute('aria-current', 'step')
  await g.snap('context-restored', 650)
})

test('P6 worn mechanisms preview in place without starting a trial or losing the original angle', async ({
  game: g,
}) => {
  await g.open()
  const yaw = await g.num('yaw')
  for (const [id, name, metric] of [
    ['flame-helmet', '焰猫头盔', 'visor'],
    ['flame-chest', '闪电涡轮胸甲', 'spin'],
    ['flame-pack', '双筒喷射背包', 'rail'],
  ] as const) {
    await g.choose(id)
    await expect(g.canvas).toHaveAttribute('data-installing', 'false')
    await g.tap('试动' + name)
    await expect.poll(() => g.num(metric)).toBeGreaterThan(0.75)
    if (metric === 'rail') await g.snap('backpack-preview')
    await expect(g.canvas).toHaveAttribute('data-preview', '')
    expect(await g.num('yaw')).toBe(yaw)
    expect(await g.num(metric)).toBe(0)
    await expect(g.main).toHaveAttribute('data-mode', 'home')
  }
})

test('P1 wait for the first rendered pilot before revealing controls on a slow connection', async ({
  game: g,
  page,
}) => {
  let release!: () => void
  const allowModel = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**' + character().model,
    async (route) => {
      await allowModel
      await route.continue()
    },
    { times: 1 },
  )
  const requested = page.waitForRequest('**' + character().model)
  await page.goto('/?stats=1', { waitUntil: 'domcontentloaded' })
  await requested
  try {
    await expect(page.locator('#startup')).toBeVisible()
    await expect(page.locator('#app')).toHaveAttribute('inert', '')
    await expect(g.main).toHaveAttribute('aria-busy', 'true')
    await g.snap('startup')
  } finally {
    release()
  }
  await expect(page.locator('#startup')).toHaveCount(0, { timeout: 20000 })
  await expect(page.locator('#app')).not.toHaveAttribute('inert', '')
  expect(await g.num('triangles')).toBeGreaterThan(15000)
  await g.tap('胸甲')
  await expect(g.btn('胸甲')).toHaveAttribute('aria-pressed', 'true')
})
