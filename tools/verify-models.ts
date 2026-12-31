import { Color, Mesh, Vector3 } from 'three'
import {
  catalog,
  characters,
  preset,
  suits,
  slots,
  themes,
  type Preset,
  type Slot,
} from '../src/config/equipment'
import { Viewport, loadModel, disposeObjects } from '../src/game/core/Viewport'
import { Pilot, idlePose } from '../src/game/character/Pilot'
import { emptyProject, equip, steps, type Project } from '../src/game/equipment/assembly'
import { capabilities } from '../src/game/equipment/capabilities'
import { Models, pilotURL, projectResources } from '../src/game/equipment/Models'
import { Trial } from '../src/game/animation/Trial'

function check(ok: unknown, text: string): asserts ok {
  if (!ok) throw new Error(text)
}

export async function examine() {
  const vp = new Viewport(document.querySelector('canvas')!)
  const pilot = new Pilot(await loadModel(pilotURL))
  const models = new Models(pilot)
  const pose = idlePose()
  const trial = new Trial(models, pose)
  const rows = []
  vp.scene.add(pilot.body, models.table)
  vp.renderer.setSize(260, 400, false)
  vp.camera.position.set(0, 3, 11)
  vp.camera.aspect = 0.65
  vp.camera.updateProjectionMatrix()
  pilot.update(0, 0, pose)
  const snapshot = () => ({ ...vp.renderer.info.memory })
  const show = async (p: Project) => {
    await models.ensure(projectResources(p))
    models.sync(p)
    pilot.body.updateMatrixWorld(true)
  }
  const countTint = (slot: Slot, tint: string) => {
    let total = 0
    const color = new Color(tint)
    const rgb = new Color()
    for (const mount of models.modules(slot)) {
      for (const { material } of mount.finishes)
        if (material.color.getHexString() === color.getHexString()) total++
      for (const surface of mount.surfaces) {
        const colorBuffer = surface.mesh.geometry.getAttribute('color')
        for (const r of surface.ranges) {
          const i = r.start
          rgb.setRGB(colorBuffer.getX(i), colorBuffer.getY(i), colorBuffer.getZ(i))
          if (rgb.getHexString() === color.getHexString()) total += r.end - i
        }
      }
    }
    return total
  }
  const tint = '#7743da'
  let tests = 0
  for (const id of Object.keys(catalog) as Preset[]) {
    const project = emptyProject()
    equip(project, id)
    await show(project)
    const { slot } = catalog[id]
    const work = project.works[id]!
    const mounts = models.modules(slot)
    check(mounts.length, 'No mounts ' + id)
    const named = new Set(mounts.map((m) => m.id))
    if (named.has('frame')) named.add('core-flame')
    const pieces = steps(work)
    check(
      pieces.every((p) => named.has(p.id)),
      id + ' has missing components',
    )
    for (const m of mounts) {
      check(
        m.offset.parent === pilot.sockets[m.bone] && pilot.sockets[m.bone].parent === pilot.bones[m.bone],
        id + ' is at the wrong socket',
      )
      const p = m.bounds.getCenter(new Vector3()).applyMatrix4(m.offset.matrixWorld)
      check(
        p.y > -0.08 && p.y < 6.5 && Math.abs(p.x) < 2.5 && Math.abs(p.z) < 1.8,
        id + '/' + m.id + ' outside body',
      )
    }
    for (const piece of pieces) {
      work.colors[piece.id] = tint
      await show(project)
      check(countTint(slot, tint) > 0, id + ' has no paint target for ' + piece.id)
      delete work.colors[piece.id]
      await show(project)
      check(!countTint(slot, tint), id + ' did not restore ' + piece.id)
      tests++
    }
    work.colors.coat = tint
    await show(project)
    check(countTint(slot, tint) > 0, id + ' has no painted trim')
    delete work.colors.coat
    await show(project)
    const cap = capabilities(project)
    for (const a of cap.actions) {
      trial.begin(
        cap,
        () => {},
        () => {},
      )
      trial.skip()
      trial.use(a)
      for (let i = 0; i < 36; i++) trial.update(1 / 60)
      pilot.update(0.6, 0, pose)
      models.update(0.6)
      vp.render()
      check(vp.renderer.info.render.triangles > 15000, id + ' ' + a + ' has no geometry')
      trial.reset()
    }
    rows.push({ id, pieces: pieces.length, mounts: mounts.length, actions: cap.actions })
    equip(project, id)
    await show(project)
    check(!models.modules(slot).length, id + ' failed to detach')
  }
  let combos = 0
  for (const frame of themes)
    for (const core of themes)
      for (const shoulders of themes) {
        const project = emptyProject()
        const id = preset(frame, 'chest')
        equip(project, id)
        const work = project.works[id]!
        work.core = core
        work.shoulders = shoulders
        const parts = steps(work)
        work.attached = parts.map((p) => p.id)
        work.locks = { ['core-' + core]: ['L', 'R'] }
        await show(project)
        const mounts = models.modules('chest')
        check(mounts.filter((m) => m.id === 'shoulders-' + shoulders).length === 2, 'Missing shoulder')
        check(
          mounts.filter((m) => m.id === (core === 'flame' ? 'frame' : 'core-' + core)).length === 1,
          'Missing core',
        )
        check(mounts.length === (core === 'flame' ? 8 : 4), 'Duplicated mount')
        check(capabilities(project).core === core, 'Wrong capability')
        combos++
      }
  const project = emptyProject()
  for (const id of ['thunder-arms', 'ocean-pack', 'flame-chest'] as const) equip(project, id)
  delete project.works['thunder-arms']!.locks.fistR
  delete project.works['ocean-pack']!.locks.guard
  await show(project)
  Object.assign(models.dynamics, { grip: 1, spin: 4, hideLoose: true })
  models.update(1)
  check(models.pivot('fingerL0')!.rotation.x > 1 && !models.pivot('fingerR0')!.rotation.x, 'Loose fist moved')
  check(
    !models.pivot('impellerRotor')!.rotation.z && models.pivot('coreRotor')!.rotation.z !== 0,
    'Loose impeller moved',
  )

  // Exercise the same character switch and fit adapters as the game for every
  // registered outfit, including single add-ons that have no matching suit.
  const fittings: { character: string; outfit: string; mounts: number; draws: number; triangles: number }[] =
    []
  const outfits = [
    ...suits.map((id) => ({ id, items: slots.map((s) => preset(id, s)) })),
    ...Object.values(catalog)
      .filter((eq) => !suits.includes(eq.theme))
      .map((eq) => ({ id: eq.id, items: [eq.id] })),
  ]
  trial.reset()
  for (const profile of Object.values(characters)) {
    const wearer = profile.model === pilotURL ? pilot : new Pilot(await loadModel(profile.model), profile)
    models.setPilot(wearer)
    pilot.body.removeFromParent()
    vp.scene.add(wearer.body)
    for (const outfit of outfits) {
      const demo = emptyProject()
      demo.character = profile.id
      for (const item of outfit.items) equip(demo, item)
      await models.ensure(projectResources(demo))
      models.sync(demo)
      models.releaseUnused(demo)
      const key = profile.id + ' / ' + outfit.id
      let mounts = 0
      for (const [index, animation] of [{}, { bend: 1, grip: 1 }, { fly: 1, lift: 0.45 }].entries()) {
        wearer.update(index * 0.4, 1 / 60, { ...idlePose(), ...animation })
        models.update(index * 0.4)
        vp.render()
        const list = outfit.items.flatMap((id) => models.modules(catalog[id].slot))
        check(list.length >= outfit.items.length, key + ' lost a mount')
        for (const m of list) {
          check(m.offset.parent === wearer.sockets[m.bone], key + ' kept a previous pilot socket')
          const center = m.bounds.getCenter(new Vector3()).applyMatrix4(m.node.parent!.matrixWorld)
          check(Number.isFinite(center.length()) && center.length() < 12, key + ' invalid pose for ' + m.id)
        }
        mounts = list.length
      }
      const { calls: draws, triangles } = vp.renderer.info.render
      check(triangles > 0 && draws > 0, key + ' was invisible')
      fittings.push({ character: profile.id, outfit: outfit.id, mounts, draws, triangles })
    }
    models.setPilot(pilot)
    if (wearer !== pilot) {
      wearer.body.removeFromParent()
      wearer.dispose()
      disposeObjects(wearer.body)
    }
    vp.scene.add(pilot.body)
  }
  const memory = snapshot()
  models.sync(emptyProject())
  let visible = 0
  pilot.body.traverseVisible((o) => {
    if (o instanceof Mesh && o.geometry.getAttribute('position')?.count > 0) visible++
  })
  check(visible > 0, 'Pilot disappeared')
  models.dispose()
  pilot.dispose()
  vp.dispose()
  const released = snapshot()
  check(
    vp.disposed && released.geometries === 0 && released.textures <= 1,
    'Retained GPU resources ' + JSON.stringify(released),
  )
  return { rows, tests, combos, fittings, memory, released }
}
