import { expect, test } from '@playwright/test'

test('GLB, WebGL 2, drag, pinch, trial power, resize and reload', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const model = page.waitForResponse((r) => r.url().endsWith('/lightning.glb'))
  await page.goto('/?preview=core')
  expect((await model).ok()).toBeTruthy()
  const button = page.getByRole('button', { name: '通电试转' })
  await expect(button).toBeEnabled()
  const canvas = page.locator('canvas')
  const webgl = await canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')!
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      version: gl.getParameter(gl.VERSION),
      renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
    }
  })
  expect(webgl.version).toContain('WebGL 2')
  console.log(webgl)
  await page.screenshot({ path: info.outputPath('core.png') })
  await canvas.tap()
  await expect(page.getByRole('button', { name: '停止试转' })).toBeVisible()
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...xs: number[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: 370, id })) })
  await touch('touchStart', 125)
  await touch('touchMove', 200)
  await touch('touchMove', 245)
  await touch('touchEnd')
  await expect(canvas).toHaveAttribute('data-angle', /\d/)
  await touch('touchStart', 140, 240)
  await touch('touchMove', 120, 280)
  await touch('touchMove', 90, 310)
  await touch('touchEnd')
  await expect(canvas).toHaveAttribute('data-zoom', /\d/)
  expect(Number(await canvas.getAttribute('data-zoom'))).toBeGreaterThan(1)
  await page.getByRole('button', { name: '停止试转' }).tap()
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect
    .poll(() =>
      canvas.evaluate((el: HTMLCanvasElement) =>
        Math.abs(el.width / el.height - el.clientWidth / el.clientHeight),
      ),
    )
    .toBeLessThan(0.01)
  await page.reload()
  await expect(button).toBeEnabled()
  await page.screenshot({ path: info.outputPath('tablet.png') })
  expect(errors).toEqual([])
})
