import { expect, test } from './harness'

test.setTimeout(190000)

test('P7-2 swap the pack on the six-slot example, remove the diving helmet, keep hands and boots', async ({
  game: g,
}) => {
  await g.open()
  for (const id of [
    'ocean-helmet',
    'flame-chest',
    'thunder-arms',
    'thunder-legs',
    'flame-boots',
    'flame-pack',
  ] as const)
    await g.choose(id)
  await g.snap('mixed-home', 1750)
  await g.start()
  await expect(g.btn('飞行')).toBeEnabled()
  await expect(g.btn('悬浮')).toBeEnabled()
  await expect(g.btn('搬运')).toBeEnabled()
  await expect(g.btn('潜水')).toHaveCount(0)
  await g.tap('飞行')
  await expect.poll(() => g.num('lift')).toBeGreaterThan(0.72)
  await expect(g.btn('搬运')).toBeDisabled()
  await g.snap('mixed-flight')
  await g.exit()
  await g.choose('ocean-pack')
  await g.start()
  await expect(g.btn('飞行')).toHaveCount(0)
  await expect(g.btn('悬浮')).toHaveCount(0)
  await expect(g.btn('搬运')).toBeEnabled()
  await expect(g.btn('喷射跳跃')).toBeEnabled()
  await g.tap('潜水')
  await expect.poll(() => g.num('dive')).toBeGreaterThan(0.92)
  await expect(g.btn('开合面罩')).toBeDisabled()
  await expect(g.btn('搬运')).toBeDisabled()
  await g.snap('mixed-dive')
  await g.exit()
  await g.choose('ocean-helmet')
  await g.start()
  await expect(g.btn('潜水')).toHaveCount(0)
  await expect(g.btn('推进试转')).toBeEnabled()
  await expect(g.btn('喷射跳跃')).toBeEnabled()
  await expect(g.btn('搬运')).toBeEnabled()
})

test('P7-3 three cores enhance only matching capabilities, removal keeps base abilities', async ({
  game: g,
  page,
}) => {
  await g.open()
  for (const id of ['ocean-helmet', 'flame-chest', 'thunder-arms', 'flame-boots', 'ocean-pack'] as const)
    await g.choose(id)
  for (const [name, action] of [
    ['闪电核心', '喷射跳跃'],
    ['海洋核心', '潜水'],
    ['齿轮核心', '搬运'],
    ['', ''],
  ] as const) {
    if (name !== '闪电核心') {
      await g.choose('flame-chest', true)
      if (name) {
        await page.locator('.exchange').getByText(name, { exact: true }).tap()
        await expect(g.dialog).toHaveAccessibleName('确认替换')
        if (name === '海洋核心') await g.snap('replacement')
        await g.tap('换上')
        await g.tap('左扣')
        await g.tap('右扣')
      } else {
        await page.locator('[data-piece=core-thunder]').tap()
        await g.tap('取下')
      }
      await g.tap('试穿')
    }
    await g.start()
    for (const label of ['喷射跳跃', '潜水', '搬运']) {
      await expect(g.btn(label)).toBeEnabled()
      await expect(g.btn(label).locator('.boost')).toHaveCount(action === label ? 1 : 0)
    }
    if (name === '海洋核心') await expect(g.btn('推进试转').locator('.boost')).toHaveCount(1)
    await expect(g.btn('核心试转')).toHaveCount(name ? 1 : 0)
    if (action) {
      await g.tap(action)
      if (action === '喷射跳跃') await expect.poll(() => g.num('lift')).toBeGreaterThan(1)
      if (action === '潜水') await expect.poll(() => g.num('dive')).toBeGreaterThan(0.88)
      if (action === '搬运') await expect.poll(() => g.num('hold')).toBe(1)
    }
    await g.exit()
  }
})
