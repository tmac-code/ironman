import { OrthographicCamera, Vector2 } from 'three'
import type { Pack } from '../src/config/content'
import { character, slots, slotName, preset } from '../src/config/equipment'
import { emptyProject, equip } from '../src/game/equipment/assembly'
import { Models, projectResources, defaults } from '../src/game/equipment/Models'
import { Pilot, idlePose } from '../src/game/character/Pilot'
import { disposeObjects, loadModel, type Viewport } from '../src/game/core/Viewport'

/** The same game rig, optics and driven pivots are used before a pack is installed. */
export async function fitSheet(vp: Viewport, pack: Pack) {
  const avatar = pack.kind === 'character'
  const profile = character(avatar ? pack.id : undefined)
  const pilot = new Pilot(await loadModel(profile.model), profile)
  const gear = new Models(pilot)
  const original = emptyProject()
  original.character = profile.id
  const dressed = emptyProject()
  dressed.character = profile.id
  if (avatar) for (const s of slots) equip(dressed, preset('flame', s))
  else for (const item of pack.items) equip(dressed, preset(pack.id, item.slot))
  const sheet = document.createElement('canvas')
  const w = 472,
    h = 640
  sheet.width = 3 * w + 64
  sheet.height = h + 162
  const ctx = sheet.getContext('2d')!
  const text = (str: string, x: number, y: number, size: number, color: string, limit: number) => {
    ctx.font = '700 ' + size + 'px "Noto Sans CJK SC",sans-serif'
    ctx.fillStyle = color
    ctx.fillText(str, x, y, limit)
  }
  ctx.fillStyle = '#0e233d'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  const label = avatar ? '人物' : pack.kind === 'suit' ? '整套机甲' : slotName[pack.items[0].slot]
  text(pack.kind === 'equipment' ? pack.items[0].name : pack.name, 28, 59, 36, '#f5fcff', 840)
  ctx.textAlign = 'right'
  text(label + '  /  ' + pack.id, sheet.width - 28, 55, 23, '#84d8ec', 540)
  const captions = avatar ? ['人物正面', '穿戴参考套装', '背部与挂点'] : ['正面', '侧面', '背面与活动机构']
  const renderer = vp.renderer
  vp.scene.add(pilot.body)
  const size = renderer.getSize(new Vector2())
  const ratio = renderer.getPixelRatio()
  try {
    await gear.ensure(projectResources(dressed))
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false)
    const scale = profile.scale ?? 1
    const metrics = []
    for (let index = 0; index < 3; index++) {
      const x = 24 + index * (w + 8),
        y = 88
      const bg = ctx.createLinearGradient(0, y, 0, y + h)
      bg.addColorStop(0, '#d6e7f5')
      bg.addColorStop(0.72, '#f3f8fd')
      bg.addColorStop(1, '#bdcfe1')
      ctx.fillStyle = bg
      ctx.fillRect(x, y, w, h)
      ctx.save()
      ctx.translate(x + w / 2, y + h * 0.9375)
      ctx.scale(1, 0.09)
      const shadow = ctx.createRadialGradient(0, 0, 4, 0, 0, 138)
      shadow.addColorStop(0, 'rgba(13,44,83,.32)')
      shadow.addColorStop(1, 'rgba(13,44,83,0)')
      ctx.fillStyle = shadow
      ctx.fillRect(-140, -140, 280, 280)
      ctx.restore()
      const project = avatar && index === 0 ? original : dressed
      Object.assign(gear.dynamics, defaults(), {
        visor: index ? 1 : 0,
        power: 0.5,
        open: index === 2 ? 1 : 0,
        nozzle: 1,
        deploy: index === 2 ? 1 : 0,
        brace: index === 2 ? 1 : 0,
        lamp: true,
      })
      gear.sync(project)
      pilot.body.rotation.y = [0, avatar ? -0.62 : Math.PI / 2, Math.PI][index]
      pilot.update(0.31, 0, idlePose())
      gear.update(0)
      const height = 6.46 * scale
      const width = (height * w) / h
      const camera = new OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0.01, 40)
      camera.position.set(0, height * 0.4375, 11)
      renderer.render(vp.scene, camera)
      metrics.push({ draws: renderer.info.render.calls, triangles: renderer.info.render.triangles })
      ctx.drawImage(renderer.domElement, x, y, w, h)
      ctx.textAlign = 'center'
      text(captions[index], x + w / 2, y + h + 44, 23, '#deeffd', w - 24)
    }
    return { image: sheet.toDataURL('image/webp', 0.95).split(',')[1], metrics }
  } finally {
    renderer.setPixelRatio(ratio)
    renderer.setSize(size.x, size.y, false)
    gear.dispose()
    pilot.dispose()
    pilot.body.removeFromParent()
    disposeObjects(pilot.body)
  }
}
