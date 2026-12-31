import { fitSheet } from './fit-sheet'
import type { Pack } from '../src/config/content'
import { Box3, OrthographicCamera, Vector3, type Object3D } from 'three'
import { catalog, character, turbineParts, pieceImage, type Preset } from '../src/config/equipment'
import { Viewport, loadModel, disposeObjects } from '../src/game/core/Viewport'
import { Pilot, idlePose } from '../src/game/character/Pilot'
import { emptyProject, newAssembly, steps } from '../src/game/equipment/assembly'
import { Models, pilotURL, resourcesFor } from '../src/game/equipment/Models'

const canvas = document.querySelector('canvas')!
const vp = new Viewport(canvas)
const pilot = new Pilot(await loadModel(pilotURL))
const models = new Models(pilot)
vp.scene.add(models.table)
vp.renderer.setSize(384, 384)
vp.scene.environmentIntensity = 0.83
const cam = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
cam.position.z = 10
function bounds(root: Object3D) {
  root.updateMatrixWorld(true)
  const bb = new Box3()
  root.traverseVisible((node) => {
    if ('isMesh' in node) bb.expandByObject(node, true)
  })
  return bb
}
export const ids = Object.keys(catalog) as Preset[]
export const photos = ids.flatMap((id) => [
  { id, piece: '', file: catalog[id].thumbnail },
  ...steps(newAssembly(id, true))
    .filter((p) => p.id !== 'unit')
    .map((p) => ({ id, piece: p.id, file: pieceImage(catalog[id], p.id) })),
])
export async function shoot({ id, piece }: (typeof photos)[number]) {
  const width = piece ? 160 : 384
  vp.renderer.setSize(width, width, false)
  const { slot } = catalog[id]
  const work = newAssembly(id, true)
  await models.ensure(resourcesFor(work))
  models.sync(emptyProject(), { work, focus: '', thumbnail: true })
  const d = models.dynamics
  Object.assign(d, {
    visor: 1,
    open: catalog[id].rules.some((r) => r.actions?.includes('wings')) ? 0.83 : 0.17,
    power: 0.77,
    nozzle: 1,
    grip: 0.95,
    deploy: slot === 'pack' ? 0.1 : 1,
    lamp: true,
  })
  models.update(0)
  for (const part of models.modules(slot)) {
    if (piece) {
      part.offset.visible =
        part.id === piece || (piece === 'core-flame' && turbineParts.some((p) => p.id === part.id))
      if (piece.startsWith('shoulders-') && part.bone.endsWith('R')) part.offset.visible = false
      continue
    }
    if (!catalog[id].template) continue
    if (['arms', 'boots', 'legs'].includes(slot) && part.bone.endsWith('R')) part.offset.visible = false
    if (slot === 'arms' && part.id.startsWith('upper')) part.offset.visible = false
    if (slot === 'legs' && part.bone.startsWith('thigh')) part.offset.visible = false
  }
  const root = models.table
  root.rotation.order = 'YXZ'
  root.rotation.set(
    slot === 'boots' ? 0.24 : 0.14,
    slot === 'pack' ? Math.PI - 0.52 : slot === 'chest' ? -0.24 : slot === 'legs' ? -0.66 : -0.48,
    slot === 'arms' ? -0.35 : slot === 'legs' ? -0.16 : 0,
  )
  if (!catalog[id].template && slot === 'pack') root.rotation.y = Math.PI - 0.16
  if (piece) {
    if (piece.endsWith('R')) root.rotation.y *= -1
    if (piece === 'visor') root.rotation.y = 0.38
    if (slot === 'chest') root.rotation.y = piece.startsWith('shoulders-') ? -0.48 : -0.22
  }
  root.scale.setScalar(1)
  const size = bounds(root).getSize(new Vector3())
  if (size.length() < 0.02) throw new Error('Missing geometry for ' + piece)
  root.scale.setScalar(1.84 / Math.max(size.x, size.y))
  root.position.sub(bounds(root).getCenter(new Vector3()))
  vp.renderer.render(vp.scene, cam)
  return canvas.toDataURL('image/webp', 0.92).split(',')[1]
}

export async function portrait(id: string, full = false) {
  const profile = character(id)
  const avatar = new Pilot(await loadModel(profile.model), profile)
  const body = avatar.body
  const visible = models.table.visible
  models.table.visible = false
  vp.scene.add(body)
  try {
    avatar.update(0.4, 0, idlePose())
    body.rotation.y = -0.14
    body.updateMatrixWorld(true)
    const head = avatar.bones.head.getWorldPosition(new Vector3())
    const box = bounds(body)
    const height = box.max.y - box.min.y
    if (!Number.isFinite(height) || height < 2) throw new Error('无法确定人物范围 ' + id)
    const width = full ? height * 1.1 : Math.max(height * 0.31, (box.max.y - head.y) * 1.45)
    const center = full ? box.getCenter(new Vector3()) : head.setY(box.max.y - width * 0.455)
    const camera = new OrthographicCamera(-width / 2, width / 2, width / 2, -width / 2, 0.01, 40)
    camera.position.copy(center)
    camera.position.z += 10
    vp.renderer.setSize(full ? 512 : 320, full ? 512 : 320, false)
    vp.renderer.render(vp.scene, camera)
    return canvas.toDataURL('image/webp', 0.93).split(',')[1]
  } finally {
    avatar.dispose()
    body.removeFromParent()
    disposeObjects(body)
    models.table.visible = visible
  }
}

export async function fitting(pack: Pack) {
  const prior = models.table.visible
  models.table.visible = false
  try {
    return await fitSheet(vp, pack)
  } finally {
    models.table.visible = prior
  }
}
