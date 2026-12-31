import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import sharp from 'sharp'
import library from '../../src/config/library.json' with { type: 'json' }
import { packRoot, check, defaultCharacter } from '../../src/config/content.ts'

export async function shoot(packs) {
  const preview = packs.map((s) => s.pack)
  if (!preview.some((p) => p.id === defaultCharacter))
    preview.push(...library.filter((p) => p.id === defaultCharacter && p.kind === 'character'))
  let browser
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
    plugins: [
      {
        name: 'staged-library',
        enforce: 'pre',
        load(id) {
          if (id.split('?')[0] === resolve('src/config/library.json')) return JSON.stringify(preview)
        },
      },
    ],
  })
  try {
    await server.listen()
    browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const staged = new Map()
    for (const { out, pack, models } of packs)
      for (const name of Object.keys(models))
        staged.set(packRoot(pack.id) + name + '.glb', join(out, name + '.glb'))
    const origin = server.resolvedUrls.local[0]
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (!url.href.startsWith(origin)) return route.abort()
      const file = staged.get(url.pathname)
      if (file) return route.fulfill({ path: file, contentType: 'model/gltf-binary' })
      if (url.pathname === packRoot(defaultCharacter) + 'character.glb') return route.continue()
      if (url.pathname.startsWith('/models/library/')) return route.abort()
      return route.continue()
    })
    await page.goto(origin + 'tools/studio.html')
    const shots = await page.evaluate(async () => (await import('/tools/thumbnail.ts')).photos)
    const save = async (dest, data) => {
      const bytes = Buffer.from(data, 'base64')
      const { channels } = await sharp(bytes).stats()
      // Opaque WebP has no alpha plane. Transparent icons also need visible pixels.
      const alpha = channels[3]
      check(
        (!alpha || (alpha.max > 32 && alpha.mean > 1)) && channels.some((c) => c.stdev > 0.1),
        '预览图空白 ' + dest,
      )
      await writeFile(dest, bytes)
    }
    for (const stage of packs) {
      const { out, pack, folder } = stage
      if (pack.kind === 'character') {
        const capture = (full) =>
          page.evaluate(async ({ id, full }) => (await import('/tools/thumbnail.ts')).portrait(id, full), {
            id: pack.id,
            full,
          })
        await save(join(out, 'character.webp'), await capture(false))
        await save(join(folder, 'full.webp'), await capture(true))
      } else {
        const prefix = packRoot(pack.id)
        const list = shots.filter((s) => s.file.startsWith(prefix))
        check(list.length >= pack.items.length, '未注册资源包 ' + pack.id)
        for (const shot of list) {
          const data = await page.evaluate(async (s) => (await import('/tools/thumbnail.ts')).shoot(s), shot)
          await save(join(out, shot.file.slice(prefix.length)), data)
        }
      }
      const { image, metrics } = await page.evaluate(
        async (pack) => (await import('/tools/thumbnail.ts')).fitting(pack),
        pack,
      )
      check(
        metrics.every((m) => m.triangles > 0 && m.draws > 0),
        '试穿场景没有渲染出模型',
      )
      await save(join(folder, 'fit.webp'), image)
      stage.views = metrics
    }
    check(!errors.length, '拍摄台错误 ' + errors.join('，'))
  } finally {
    await browser?.close()
    await server.close()
  }
}
