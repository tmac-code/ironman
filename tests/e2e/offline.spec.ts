import { expect, test, type Workshop } from './harness'

test.setTimeout(180000)

async function removeFile(g: Workshop, asset: string, corrupt = false) {
  await g.page.evaluate(
    async ({ asset, corrupt }) => {
      const key = (await caches.keys()).find((key) => key.startsWith('mech-workshop-'))!
      const cache = await caches.open(key)
      if (corrupt) {
        const res = (await cache.match(asset))!
        const data = new Uint8Array(await res.arrayBuffer())
        data[0] ^= 1
        await cache.put(asset, new Response(data, { headers: res.headers }))
      } else if (!(await cache.delete(asset))) throw new Error('Expected a cached file')
    },
    { asset, corrupt },
  )
}

test('P8-1 offline base, missing favorite and protected original after clearing downloaded resources', async ({
  game: g,
  page,
  context,
}) => {
  await g.open()
  await g.choose('ocean-helmet')
  await g.tap('收藏与保存')
  await g.tap('收藏当前搭配')
  await g.choose('flame-helmet')
  await g.downloadPanel()
  await g.tap('清理扩展资源')
  await g.tap('确认清理')
  await expect(g.dialog).toContainText('基础内容可离线')
  await context.setOffline(true)
  await g.reload()
  await expect(g.canvas).toHaveAttribute('data-character', 'acan')
  await expect(g.main).toHaveAttribute('data-offline', 'base')
  await expect(page.locator('.download-tag')).toHaveCount(2)
  await g.choose('ocean-helmet')
  await expect(page.getByRole('status')).toContainText('联网下载')
  await expect(g.btn('烈焰先锋 焰猫头盔')).toHaveAttribute('aria-pressed', 'true')
  await g.snap('offline-base')
  await g.tap('收藏与保存')
  await g.tap('加载机甲 1')
  await expect(page.getByRole('status')).toContainText('收藏还缺资源')
  await g.choose('flame-chest', true)
  await g.tap('机械臂补齐')
  await g.tap('试穿')
  await g.start()
  await expect(g.btn('核心试转')).toBeEnabled()
  await g.exit()
  expect((await g.db()).favorites[0].project.worn.helmet).toBe('ocean-helmet')
  await context.setOffline(false)
  await g.tap('收藏与保存')
  await g.tap('加载机甲 1')
  await g.idle()
  await expect(g.btn('深海鲨鱼 鲨鱼头盔')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await g.db()).project.worn.helmet).toBe('ocean-helmet')
  const original = await g.db()
  await removeFile(g, '/models/equipment/ocean/helmet.glb')
  await context.setOffline(true)
  await g.reload()
  await expect(page.getByText('临时体验，原作品已保留', { exact: false })).toBeVisible()
  await g.choose('flame-boots')
  await g.snap('temporary')
  expect(await g.db()).toEqual(original)
  await context.setOffline(false)
  await g.tap('补齐')
  await g.tap('补齐并恢复原作品')
  await g.idle()
  await expect(g.btn('深海鲨鱼 鲨鱼头盔')).toHaveAttribute('aria-pressed', 'true')
  expect((await g.db()).project).toEqual(original.project)
})

test('P8-2 quota, interruption, resume only missing, full offline and corrupt content recovery', async ({
  game: g,
  page,
  context,
}) => {
  await g.open()
  await page.evaluate(() => {
    const w = window as Window & { savedFetch?: typeof fetch; files?: string[] }
    const fetchAsset = window.fetch.bind(window)
    w.savedFetch = fetchAsset
    w.files = []
    window.fetch = async (input, init) => {
      if (new Headers(init?.headers).get('X-Workshop-Download') === '1') {
        w.files!.push(String(input))
        if (w.files!.length === 4) throw new TypeError('browser offline')
      }
      return fetchAsset(input, init)
    }
    navigator.storage.estimate = async () => ({ quota: 100, usage: 99 })
  })
  await g.downloadPanel()
  await g.tap('下载全部资源')
  await expect(g.dialog).toContainText('存储空间不足')
  await g.snap('storage')
  await page.evaluate(() => {
    navigator.storage.estimate = async () => ({ quota: 1e9, usage: 0 })
  })
  await g.tap('重试下载')
  await expect(g.dialog).toContainText('下载中断')
  await g.snap('interrupted')
  const downloads = () => page.evaluate(() => (window as Window & { files?: string[] }).files!)
  const first = (await downloads()).slice(0, 3)
  expect(first).toHaveLength(3)
  await g.tap('重试下载')
  await expect(g.dialog).toContainText('全部内容可离线')
  const all = await downloads()
  const expected = await page.evaluate(async () => {
    const { files } = await (await fetch('/resources.json')).json()
    return files
      .filter((item: { base: boolean }) => !item.base)
      .map((item: { path: string }) => item.path)
      .sort()
  })
  expect(all).toHaveLength(expected.length + 1)
  expect([...new Set(all.map((s) => new URL(s, page.url()).pathname))].sort()).toEqual(expected)
  expect(all.slice(4).some((path) => first.includes(path))).toBe(false)
  await g.snap('offline-ready')
  await g.tap('关闭')
  await context.setOffline(true)
  await g.reload()
  await expect(g.main).toHaveAttribute('data-offline', 'all')
  for (const [item, act] of [
    ['flame-helmet', '开合面罩'],
    ['ocean-pack', '推进试转'],
    ['thunder-arms', '搬运'],
  ] as const) {
    await g.choose(item, true)
    await g.tap('机械臂补齐')
    await g.tap('试穿')
    await g.start()
    await g.tap(act)
    await g.exit()
  }
  await removeFile(g, '/models/equipment/thunder/legs.glb', true)
  await g.downloadPanel()
  await g.tap('重新检查')
  await expect(g.dialog).toContainText('基础内容可离线')
  await expect(g.dialog).not.toContainText('100%')
  await context.setOffline(false)
  await g.tap('下载全部资源')
  await expect(g.dialog).toContainText('全部内容可离线')
  await g.tap('关闭')
  await context.setOffline(true)
  await g.reload()
  await expect(g.main).toHaveAttribute('data-offline', 'all')
  await g.choose('thunder-legs')
  await expect(g.btn('雷霆工程师 液压腿甲')).toHaveAttribute('aria-pressed', 'true')
})
