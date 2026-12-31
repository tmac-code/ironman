import {
  Bone,
  Color,
  DoubleSide,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Vector3,
} from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { slots, preset, type Theme, type Slot } from '../src/config/equipment'
import { Viewport, loadModel } from '../src/game/core/Viewport'
import { Lab } from '../src/game/environment/Lab'
import { Pilot, idlePose } from '../src/game/character/Pilot'
import { emptyProject, equip } from '../src/game/equipment/assembly'
import { capabilities, type Action } from '../src/game/equipment/capabilities'
import { Models, pilotURL, projectResources } from '../src/game/equipment/Models'
import { Propulsion } from '../src/game/effects/Propulsion'
import { Trial } from '../src/game/animation/Trial'

const canvas = document.querySelector('canvas')!
const vp = new Viewport(canvas)
const pilot = new Pilot(await loadModel(pilotURL))
const models = new Models(pilot)
const lab = new Lab(vp.scene)
const effects = new Propulsion(vp.scene)
const pose = idlePose()
const trial = new Trial(models, pose)
const scene = vp.scene
const background = scene.background
const fog = scene.fog
const neutral = new Color(0xe3edf4)
const studio = Array.from(scene.children).filter((c) => !('isLight' in c))
scene.add(pilot.body)
pilot.body.name = 'pilot'
const camera = vp.camera
const ortho = new OrthographicCamera(-3, 3, 3, -3, 0.01, 100)
const stats = () => ({ draws: vp.renderer.info.render.calls, faces: vp.renderer.info.render.triangles })

export type Shot = {
  theme?: Theme
  mixed?: Partial<Record<Slot, Theme>>
  yaw?: number
  visor?: number
  open?: number
  grip?: number
  view?: 'hero' | 'flat' | 'helmet' | 'pack' | 'burst' | 'action'
  action?: Action
  height?: number
  width?: number
  only?: Slot[]
  power?: number
  eyes?: boolean
}
async function suit(options: Shot) {
  const project = emptyProject()
  trial.reset()
  pilot.body.rotation.y = 0
  for (const slot of options.only ?? slots) {
    equip(project, preset(options.mixed?.[slot] ?? options.theme ?? 'flame', slot))
  }
  await models.ensure(projectResources(project))
  models.sync(project)
  if (options.action) {
    trial.begin(
      capabilities(project),
      () => {},
      () => {},
    )
    trial.skip()
    trial.use(options.action)
    for (let i = 0; i < 80; i++) trial.update(1 / 60)
  } else {
    Object.assign(models.dynamics, {
      visor: options.visor ?? 0,
      open: options.open ?? 0,
      power: options.power ?? 0.38,
      grip: options.grip ?? 0.16,
      lamp: true,
      nozzle: 0,
    })
  }
  if (options.view === 'burst') {
    pilot.helmet(false)
    pilot.cover('palmL', false)
    pilot.cover('palmR', false)
    for (const slot of slots) {
      for (const { bone, offset, id } of models.modules(slot)) {
        const s = bone.endsWith('R') ? -1 : 1
        const pos: Record<Slot, Vector3> = {
          helmet: new Vector3(0, 1.55, 0),
          chest: new Vector3(
            id.startsWith('shoulders') ? s * 0.78 : -2.56,
            id.startsWith('shoulders') ? 0.96 : 0.56,
            0,
          ),
          arms: new Vector3(s * 1.94, -0.78, 0),
          legs: new Vector3(s * 1.49, -0.55, 0.14),
          boots: new Vector3(s * 0.4, -1, 0.26),
          pack: new Vector3(2.73, 0.6, 0),
        }
        offset.position.copy(pos[slot])
        if (slot === 'pack') offset.rotation.y = Math.PI
      }
    }
  }
  if (options.view === 'hero') {
    pose.reach = 0.24
    pose.right = 0
    pilot.body.rotation.y = 0.19
  }
  const time = 0.36
  pilot.update(time, 0, pose)
  if (options.view === 'hero') {
    pilot.bones.foreL.rotation.x = -2.19
    pilot.bones.handL.rotation.y = 0.83
    pilot.bones.armL.rotation.z = 0.3
    pilot.bones.head.rotation.y = -0.23
  } else if (options.view === 'flat' || options.view === 'helmet' || options.view === 'pack') {
    pilot.bones.head.rotation.set(0, 0, 0)
    pilot.bones.spine.rotation.y = 0
  }
  if (options.yaw !== undefined) pilot.body.rotation.y = (options.yaw * Math.PI) / 180
  models.update(time)
  pilot.body.updateMatrixWorld(true)
  lab.training.visible = !!options.action
  lab.update(time, 0, 0, 0, trial.dive)
  effects.update(models, pilot, trial, lab, time)
}
export async function shoot(options: Shot) {
  const { height = 880, width = 560, view = 'hero' } = options
  const aspect = width / height
  const flat = !['hero', 'action'].includes(view)
  if (flat) studio.forEach((obj) => (obj.visible = false))
  else studio.forEach((obj) => (obj.visible = true))
  scene.background = flat ? neutral : background
  scene.fog = flat ? null : fog
  await suit(options)
  if (flat) studio.forEach((obj) => (obj.visible = false))
  vp.renderer.setSize(width, height)
  const h =
    view === 'helmet'
      ? 1.82
      : view === 'pack'
        ? 3.0
        : view === 'burst'
          ? 8.94
          : view === 'action'
            ? 7.34
            : 6.36
  const center =
    view === 'helmet'
      ? 5.014
      : view === 'pack'
        ? 3.69
        : view === 'burst'
          ? 3.06
          : view === 'action'
            ? 3.46
            : 2.795
  const cam = flat ? ortho : camera
  if (cam instanceof PerspectiveCamera) {
    cam.aspect = aspect
    cam.position.set(
      0,
      center + (view === 'hero' ? 0.26 : -0.42),
      h / (2 * Math.tan(MathUtils.degToRad(cam.fov / 2))),
    )
  } else {
    cam.position.set(0, center, 13)
    cam.left = (-aspect * h) / 2
    cam.right = -cam.left
    cam.top = h / 2
    cam.bottom = -cam.top
  }
  cam.lookAt(0, center, 0)
  cam.updateProjectionMatrix()
  vp.renderer.render(scene, cam)
  return { image: canvas.toDataURL('image/webp', 0.954).split(',')[1], ...stats() }
}
export async function exportSuit(theme: Theme) {
  await suit({ theme, view: 'flat', visor: 1, grip: 0, power: 0.3 })
  // Translate the game's batched PBR shader into ordinary glTF materials
  // so Blender, offline inspectors and other renderers need no custom shader.
  const originals: (() => void)[] = []
  const palette = new Map<string, MeshStandardMaterial>()
  pilot.body.traverseVisible((node) => {
    if (!(node instanceof Mesh) || !node.geometry.hasAttribute('finish')) return
    const geometry = node.geometry,
      material = node.material
    const geo = geometry.clone()
    const colors = geo.getAttribute('color')
    const finish = geo.getAttribute('finish')
    const groups = new Map<MeshStandardMaterial, number[]>()
    const index = (i: number) => (geo.index ? geo.index.getX(i) : i)
    for (let i = 0; i < (geo.index?.count ?? colors.count); i += 3) {
      const v = index(i)
      const red = colors.getX(v),
        green = colors.getY(v),
        blue = colors.getZ(v)
      const roughness = finish.getX(v),
        metalness = finish.getY(v),
        emission = finish.getZ(v)
      const key = [red, green, blue, roughness, metalness, emission].join('/')
      let standard = palette.get(key)
      if (!standard) {
        const color = new Color(red, green, blue).multiplyScalar(1 / Math.max(1, red, green, blue))
        standard = new MeshStandardMaterial({
          color,
          metalness,
          roughness,
          side: DoubleSide,
          emissive: color.clone().multiplyScalar(emission),
        })
        standard.name = (emission ? 'Glow' : 'Surface') + '_' + color.getHexString() + '_' + palette.size
        palette.set(key, standard)
      }
      if (!groups.has(standard)) groups.set(standard, [])
      groups.get(standard)!.push(v, index(i + 1), index(i + 2))
    }
    geo.deleteAttribute('color')
    geo.deleteAttribute('finish')
    geo.clearGroups()
    const indices: number[] = []
    const materials: MeshStandardMaterial[] = []
    for (const [mat, ids] of groups) {
      geo.addGroup(indices.length, ids.length, materials.length)
      for (const id of ids) indices.push(id)
      materials.push(mat)
    }
    geo.setIndex(indices)
    node.geometry = geo
    node.material = materials
    originals.push(() => {
      node.geometry = geometry
      node.material = material
      geo.dispose()
    })
  })
  // Covered hands still drive the skinned character. Export their scaled joints
  // so every skin index resolves even when the gloves are visible.
  pilot.body.traverse((node) => {
    if (node instanceof Bone && !node.visible) {
      node.visible = true
      originals.push(() => {
        node.visible = false
      })
    }
  })
  const result = await new GLTFExporter()
    .parseAsync(pilot.body, { binary: true, trs: true, onlyVisible: true })
    .finally(() => {
      originals.forEach((restore) => restore())
      palette.forEach((m) => m.dispose())
    })
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(new Blob([result as ArrayBuffer]))
  })
}
