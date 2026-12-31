import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile('public/icons/mech.svg', 'utf8')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const variant of [192, 512, 'maskable']) {
    const size = variant === 'maskable' ? 512 : variant
    const source =
      variant === 'maskable'
        ? svg.replace('id="helmet"', 'id="helmet" transform="translate(77 77) scale(.7)"')
        : svg
    const encoded = await page.evaluate(
      async ({ source, size }) => {
        const image = new Image(size, size)
        image.src =
          'data:image/svg+xml;charset=utf8,' +
          encodeURIComponent(source.replace('<svg ', '<svg width="512" height="512" '))
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0, size, size)
        return canvas.toDataURL().split(',')[1]
      },
      { source, size },
    )
    await writeFile('public/icons/mech-' + variant + '.png', Buffer.from(encoded, 'base64'))
  }
} finally {
  await browser.close()
}
