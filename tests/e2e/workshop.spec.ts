import { expect, test, type Workshop } from './harness'

test.setTimeout(155000)
async function stored(g: Workshop) {
  return (await g.db()).project
}

test('P7-4 custom painted cartridge keeps left latch, tray, step, variants and shoulder swaps', async ({
  game: g,
  page,
}) => {
  await g.open()
  await g.choose('flame-chest')
  await g.choose('flame-chest', true)
  await page.locator('[data-piece=shoulders-flame]').tap()
  await g.tap('取下')
  await page.locator('[data-piece=core-flame]').tap()
  await g.tap('取下')
  await g.tap('装上')
  await g.tap('左扣')
  await g.tap('换色')
  await g.tap('零件')
  await g.tap('星空紫')
  await g.tap('完成')
  await g.snap('painted-part')
  await g.tap('试穿')
  await g.choose('ocean-chest')
  await g.reload()
  await g.choose('flame-chest')
  await g.choose('flame-chest', true)
  await expect(g.btn('右扣')).toBeEnabled()
  await expect(g.btn('左扣')).toBeDisabled()
  await expect(page.locator('.tray')).toContainText('烈焰肩甲')
  const saved = (await stored(g)).works['flame-chest']
  expect(saved.colors['core-flame']).toBe('#7743da')
  expect(saved.step).toBe('core-flame')
  await g.tap('机械臂补齐')
  await expect(page.locator('.tray')).toContainText('烈焰肩甲')
  await expect(g.btn('右扣')).toHaveCount(0)
  await page.locator('.exchange').getByText('海洋核心').tap()
  await g.tap('取消')
  await expect(page.locator('[data-piece=core-flame]')).toHaveClass(/done/)
  await page.locator('.exchange').getByText('海洋核心').tap()
  await g.tap('换上')
  await g.tap('左扣')
  await g.tap('右扣')
  await page.locator('.exchange').getByText('雷霆肩甲').tap()
  await expect(page.locator('.tray')).toContainText('闪电核心')
  await expect.poll(async () => (await stored(g)).works['flame-chest'].shoulders).toBe('thunder')
  await g.snap('mixed-chest', 800)
  await page.locator('.tray').getByText('闪电核心').tap()
  await g.tap('换上')
  await expect(g.btn('左扣')).toBeEnabled()
  await expect(g.btn('右扣')).toBeEnabled()
  await g.tap('机械臂补齐')
  await expect.poll(async () => (await stored(g)).works['flame-chest'].colors['core-flame']).toBe('#7743da')
})

test('P7-5 randomize, undo, clear, reset, restore previous project and download both photos', async ({
  game: g,
  page,
}) => {
  await g.open()
  await g.choose('ocean-helmet')
  await g.tap('收藏与保存')
  await g.tap('收藏当前搭配')
  await g.choose('thunder-arms')
  await g.tap('换色')
  await g.tap('整套')
  await g.tap('宝石红')
  await g.tap('灯光')
  await g.tap('能量青')
  await g.tap('完成')
  await expect.poll(async () => (await stored(g)).works['thunder-arms'].colors.light).toBe('#26e6ff')
  const original = await stored(g)
  await g.tap('随机搭配')
  await g.idle()
  await g.tap('撤销')
  await expect.poll(() => stored(g)).toEqual(original)
  await g.tap('设置')
  await g.tap('全部拆卸')
  await g.tap('确认拆卸')
  await expect.poll(async () => Object.values((await stored(g)).worn).filter(Boolean)).toHaveLength(0)
  await g.tap('撤销')
  await expect.poll(() => stored(g)).toEqual(original)
  await g.tap('设置')
  await g.tap('重置重型机械拳')
  await g.tap('取消')
  expect(await stored(g)).toEqual(original)
  await g.tap('收藏与保存')
  await g.tap('加载机甲 1')
  await g.idle()
  await g.choose('flame-helmet')
  await g.tap('收藏与保存')
  await g.tap('恢复上个作品')
  await g.idle()
  await expect.poll(() => stored(g)).toEqual(original)
  const favorite = (await g.db()).favorites[0].project
  expect(favorite.worn.helmet).toBe('ocean-helmet')
  expect(favorite.worn.arms).toBeNull()
  expect(favorite.works['ocean-helmet'].colors).toEqual({})
  const photo = async () => {
    const download = page.waitForEvent('download')
    await g.tap('拍照')
    const item = await download
    expect(item.suggestedFilename()).toMatch(/机甲师-\d+\.png$/)
    const file = await item.path()
    const bytes = await (await import('node:fs/promises')).readFile(file)
    expect(bytes.subarray(1, 4).toString()).toBe('PNG')
    expect(bytes.byteLength).toBeGreaterThan(20000)
  }
  await photo()
  await g.start()
  await g.tap('搬运')
  await expect.poll(() => g.num('hold')).toBe(1)
  await photo()
  await g.exit()
})

test('write failure protects the live project, then succeeds after a retry', async ({ game: g, page }) => {
  await g.open()
  await g.choose('flame-helmet')
  await expect.poll(async () => (await stored(g)).worn.helmet).toBe('flame-helmet')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    const w = window as Window & { allowWrites?: () => void }
    w.allowWrites = () => {
      IDBObjectStore.prototype.put = put
    }
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Simulated storage shortage', 'QuotaExceededError')
    }
  })
  await g.choose('thunder-boots')
  await expect(page.getByRole('alert')).toContainText('未能保存')
  await expect(g.btn('雷霆工程师 重力战靴')).toHaveAttribute('aria-pressed', 'true')
  expect((await stored(g)).worn.boots).toBeNull()
  await g.snap('save-failure')
  await page.evaluate(() => (window as Window & { allowWrites?: () => void }).allowWrites!())
  await g.tap('重试')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await g.reload()
  await expect(g.btn('雷霆工程师 重力战靴')).toHaveAttribute('aria-pressed', 'true')
})

test('an initial read failure keeps earlier work, favorites and the new in-memory build after retry', async ({
  game: g,
  page,
}) => {
  await g.open()
  await g.choose('ocean-helmet')
  await g.tap('收藏与保存')
  await g.tap('收藏当前搭配')
  await expect.poll(async () => (await g.db()).favorites.length).toBe(1)
  const existing = await g.db()
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB)
    indexedDB.open = (...args: Parameters<typeof open>) => {
      indexedDB.open = open
      throw new DOMException('temporary read error', 'UnknownError')
    }
  })
  await g.reload()
  await expect(page.getByRole('alert')).toContainText('读不到存档')
  await g.choose('thunder-boots')
  expect(await g.db()).toEqual(existing)
  await g.tap('重试')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect.poll(async () => (await stored(g)).worn.boots).toBe('thunder-boots')
  const merged = await g.db()
  expect(merged.recovery).toEqual(existing.project)
  expect(merged.favorites).toEqual(existing.favorites)
  await g.tap('收藏与保存')
  await g.tap('恢复上个作品')
  await g.idle()
  await expect.poll(() => stored(g)).toEqual(existing.project)
})
