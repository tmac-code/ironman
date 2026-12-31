import { test as base, errors, expect, type Page, type Locator, type TestInfo } from '@playwright/test'
import { catalog, slots, slotName, themeName, type Preset, type Theme } from '../../src/config/equipment'
import { resolve } from 'node:path'

export class Workshop {
  constructor(
    readonly page: Page,
    readonly info: TestInfo,
  ) {}
  get main() {
    return this.page.locator('.game')
  }
  get canvas() {
    return this.page.locator('canvas')
  }
  get dialog() {
    return this.page.getByRole('dialog')
  }
  btn(name: string) {
    return this.page.getByRole('button', { name, exact: true })
  }
  async tap(name: string) {
    await this.btn(name).tap()
  }
  async idle() {
    await expect(this.main).toHaveAttribute('aria-busy', 'false')
  }
  async open() {
    await this.page.goto('/?stats=1')
    await this.idle()
    await expect(this.canvas).toHaveAttribute('data-yaw', /\d/)
    await expect(this.main).toHaveAttribute('data-offline', /base|all/, { timeout: 25000 })
  }
  async reload() {
    await this.page.reload()
    await this.idle()
    await expect(this.canvas).toHaveAttribute('data-yaw', /\d/)
  }
  async choose(id: Preset, manual = false) {
    const item = catalog[id]
    await this.tap(slotName[item.slot])
    await this.tap((manual ? '精细拼装' : themeName[item.theme]) + ' ' + item.name)
    await this.idle()
  }
  async equipSet(theme: Theme) {
    for (const slot of slots) await this.choose((theme + '-' + slot) as Preset)
  }
  async snap(name: string, delay = 0) {
    if (delay) await this.page.waitForTimeout(delay)
    const path = process.env.EVIDENCE_DIR
      ? resolve(process.env.EVIDENCE_DIR, name + '.png')
      : this.info.outputPath(name + '.png')
    await this.page.screenshot({ path, animations: 'disabled' })
  }
  async start(skip = true) {
    await this.tap('启动机甲')
    if (skip) {
      try {
        // Use the same touch timeout as every other control. A short intro
        // can finish while the browser checks that the target is stable.
        await this.tap('跳过')
      } catch (err) {
        if (!(err instanceof errors.TimeoutError) || (await this.main.getAttribute('data-mode')) !== 'trial')
          throw err
      }
    }
    await expect(this.main).toHaveAttribute('data-mode', 'trial', { timeout: 20000 })
  }
  async exit() {
    await this.tap('返回改装')
    await expect(this.main).toHaveAttribute('data-mode', 'home')
  }
  async downloadPanel() {
    await this.tap('设置')
    await this.tap('离线资源')
    await expect(this.dialog).toHaveAccessibleName('离线资源')
  }
  async num(name: string) {
    const raw = await this.canvas.evaluate((el, key) => (el as HTMLElement).dataset[key], name)
    if (raw === undefined || !Number.isFinite(Number(raw))) throw new Error('Missing canvas metric ' + name)
    return Number(raw)
  }
  async db() {
    return this.page.evaluate(
      () =>
        new Promise<any>((resolve, reject) => {
          const req = indexedDB.open('little-mech-builder', 1)
          req.onsuccess = () => {
            const db = req.result
            const get = db.transaction('workshop').objectStore('workshop').get('current')
            get.onsuccess = () => {
              resolve(get.result)
              db.close()
            }
            get.onerror = reject
          }
          req.onerror = reject
        }),
    )
  }
  async center(element: Locator) {
    const box = await element.boundingBox()
    if (!box) throw new Error('不可见的触摸目标')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  async pointers() {
    const cdp = await this.page.context().newCDPSession(this.page)
    return (
      type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
      ...coords: { x: number; y: number }[]
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: coords.map((p, id) => ({ ...p, id })) })
  }
}

export const test = base.extend<{ game: Workshop }>({
  game: async ({ page }, use, info) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await use(new Workshop(page, info))
    expect(errors).toEqual([])
  },
})
export { expect }
