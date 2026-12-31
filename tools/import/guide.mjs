import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const out = '.local/model-guide'
await mkdir(out, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null, hmr: false } })
let browser

function sockets({ points, width, height, image }, anchors) {
  const captions = {
    head: '头部',
    spine: '脊柱',
    pelvis: '骨盆',
    arm: '肩',
    fore: '肘',
    hand: '腕',
    thigh: '髋',
    shin: '膝',
    foot: '踝',
  }
  const yAt = {
    head: 80,
    arm: 132,
    fore: 173,
    spine: 207,
    hand: 242,
    pelvis: 279,
    thigh: 314,
    shin: 359,
    foot: 410,
  }
  const lines = points
    .map(({ key, x, y, rest }) => {
      assert(
        anchors[key].every((n, i) => Math.abs(n - rest[i]) < 0.0001),
        '坐标不匹配 ' + key,
      )
      const role = key.replace(/[LR]$/, '')
      const left = key.endsWith('R') || role === 'head' || role === 'pelvis'
      const shift = left ? -1 : 1
      const end = width / 2 + shift * 200
      const labelX = end + shift * 10
      const Y = yAt[role]
      const color = /[LR]$/.test(key) ? '#086d83' : '#ac4c07'
      const label = left ? key + '   ' + captions[role] : captions[role] + '   ' + key
      return `<path d="M ${x} ${y} L ${width / 2 + shift * 112} ${Y} H ${end}" stroke="${color}" stroke-width="1.45" fill="none"/>
    <circle cx="${x}" cy="${y}" r="5.1" stroke="white" stroke-width="1.8" fill="${color}"/>
    <text y="${Y + 5}" x="${labelX}" text-anchor="${left ? 'end' : 'start'}" fill="${color}" xml:space="preserve">${label}</text>`
    })
    .join('')
  return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-label="参考人台的关节位置">
    <image href="${image}" width="${width}" height="${height}"/>
    <text x="24" y="32">人物右侧  R  −X</text>
    <text x="${width - 24}" y="32" text-anchor="end">人物左侧  L  +X</text>
    ${lines}
  </svg>`
}

try {
  await server.listen()
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 820, height: 1140 }, locale: 'zh-CN' })
  const origin = server.resolvedUrls.local[0]
  await page.route('**/*', (route) =>
    route.request().url().startsWith(origin) ? route.continue() : route.abort(),
  )
  await page.goto(origin + 'tools/studio.html')
  const diagram = await page.evaluate(async () => (await import('/tools/anchor-guide.ts')).diagram())
  const anchors = JSON.parse(await readFile('design/templates/anchors.json', 'utf8'))
  const html = await readFile('tools/import/guide.html', 'utf8')
  await page.setContent(html.replace('<!--SOCKETS-->', sockets(diagram, anchors)))
  const pages = page.locator('section')
  const total = await pages.count()
  const spare = await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.decode()))
    return [...document.querySelectorAll('section')].map((page, i) => {
      const content = page.querySelector('main')
      const footer = page.querySelector('footer')
      footer.querySelector('span').textContent =
        '0' + (i + 1) + '  /  0' + document.querySelectorAll('section').length
      if (content.scrollWidth > content.clientWidth + 1) throw Error('排版过宽 ' + i)
      return Math.floor(footer.getBoundingClientRect().top - content.getBoundingClientRect().bottom)
    })
  })
  console.log('页脚间距', spare)
  for (let i = 0; i < total; i++) await pages.nth(i).screenshot({ path: out + '/' + (i + 1) + '.png' })
  assert(
    spare.every((px) => px > 6),
    '正文覆盖页脚',
  )
  const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true, tagged: true, outline: true })
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, total)
  await writeFile('design/templates/model-guide.pdf', pdf)
  console.log('PDF 已生成', total, '页', pdf.length, '字节，挂点坐标已与原生骨架核对')
} finally {
  await browser?.close()
  await server.close()
}
