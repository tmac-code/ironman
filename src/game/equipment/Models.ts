import { Box3, Color, Group, MathUtils, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three'
import { anchorOf, type Driver } from '../../config/content'
import { keepMaterials, applyFinish, illuminate, type Finish } from './appearance'
import {
  catalog,
  preset,
  sides,
  slots,
  character,
  chassis,
  isTemplate,
  type EquipmentDefinition,
  type Slot,
  type Theme,
} from '../../config/equipment'
import type { Pilot } from '../character/Pilot'
import { loadModel, disposeObjects } from '../core/Viewport'
import { batchRigid, skinRigid, recolor, type Surface } from '../core/rigid'
import { connected, current, definition, missingLocks, type AssemblyState, type Project } from './assembly'

export const coreURL = '/models/equipment/flame/lightning.glb'
export const pilotURL = character().model
const layerNames: Record<string, string> = {
  base: 'coreBase',
  gear: 'coreGear',
  rotor: 'coreRotor',
  window: 'coreWindow',
  frame: 'coreFrame',
}

// Some independent pieces are bare metal or glass. Their local paint swatch
// targets the visible surface while a whole-suit color affects only enamel.
const accentChannels: Record<string, string> = {
  base: 'gunmetal',
  gear: 'satinTitanium',
  rotor: 'satinTitanium',
  window: 'graphite',
  visor: 'visorGlass',
  impeller: 'alloy',
  guard: 'ivory',
  mount: 'ivory',
  railL: 'steel',
  railR: 'steel',
}

interface Mount {
  id: string
  bone: string
  node: Object3D
  bounds: Box3
  pos: Vector3
  rotation: Quaternion
  surfaces: Surface[]
  scale: Vector3
  finishes: Finish[]
  drivers: (Driver & { target: Object3D; initial: number })[]
}
interface Active extends Mount {
  work: AssemblyState
  offset: Group
  ghost: boolean
}
function buildMount(id: string, bone: string, node: Object3D, source?: EquipmentDefinition): Mount {
  // Imported art keeps its original mesh attributes and material slots.
  const finishes = source?.imported ? keepMaterials(node, source.paint) : []
  const raw = source?.imported ? [] : batchRigid(node, 0.38, 0.32)
  const drivers = (source?.drivers ?? []).flatMap((d) => {
    const target = node.getObjectByName(d.node)
    return target ? [{ ...d, target, initial: target[d.property][d.axis] }] : []
  })
  // The rest bounds belong to the socket, before any skin or turntable transform.
  // Animated skin bounds may contain matrices from a previous workbench pose.
  const bounds = new Box3()
  node.updateWorldMatrix(true, true)
  const inverse = node.parent ? node.parent.matrixWorld.clone().invert() : new Matrix4()
  node.traverse((child) => {
    if (!(child instanceof Mesh)) return
    child.geometry.computeBoundingBox()
    const local = new Matrix4().multiplyMatrices(inverse, child.matrixWorld)
    bounds.union(child.geometry.boundingBox.clone().applyMatrix4(local))
  })
  const surfaces = node.name.includes('Visor') ? raw : skinRigid(node, raw)
  return {
    id,
    bone,
    node,
    bounds,
    pos: node.position.clone(),
    rotation: node.quaternion.clone(),
    scale: node.scale.clone(),
    surfaces,
    finishes,
    drivers,
  }
}
function identify(name: string) {
  const bone = anchorOf(name)
  if (!bone) throw new Error('未知的挂点 ' + name)
  return bone
}
function coreMounts(model: Object3D) {
  return Object.entries(layerNames).map(([id, name]) => {
    const layer = model.getObjectByName(name)!
    const pivot = new Group()
    pivot.position.set(0, 0.778, 0.521)
    layer.scale.setScalar(0.18)
    pivot.add(layer)
    return buildMount(id, 'spine', pivot)
  })
}

function variantSource(item: EquipmentDefinition, variant: Theme) {
  return variant === item.template ? item.model : catalog[preset(variant, 'chest')].model
}
export function resourcesFor(work: AssemblyState): string[] {
  const item = catalog[work.id]
  const models = new Set([item.model])
  if (chassis(item)) {
    for (const part of catalog[work.id].parts) {
      if (!work.attached.includes(part.id)) continue
      if (part.variant) models.add(variantSource(item, part.variant))
      if (part.bench || part.id === 'core-flame') models.add(coreURL)
    }
    if (work.core === 'flame') models.add(coreURL)
    models.add(variantSource(item, work.core))
    models.add(variantSource(item, work.shoulders))
  }
  return [...models]
}

export function projectResources(project: Project) {
  const result = new Set<string>()
  for (const slot of slots) {
    const work = current(project, slot)
    if (work) resourcesFor(work).forEach((path) => result.add(path))
  }
  return [...result]
}

export function allResources(project: Project) {
  return [character(project.character).model, ...projectResources(project)]
}

export interface Exhibit {
  work: AssemblyState
  focus: string
  thumbnail?: boolean
}
const pulseOrder: Record<Slot, number> = {
  helmet: 0,
  chest: 0.12,
  arms: 0.28,
  pack: 0.43,
  legs: 0.59,
  boots: 0.75,
}

export interface Dynamics {
  previewSlot?: Slot
  visor: number
  open: number
  nozzle: number
  power: number
  charge: number
  spin: number
  grip: number
  deploy: number
  brace: number
  claw: number
  ears: [number, number]
  freeze: number
  dash: number
  lamp: boolean
  hideLoose: boolean
}
export function defaults(): Dynamics {
  return {
    previewSlot: undefined,
    visor: 0,
    open: 0,
    nozzle: 0,
    power: 0,
    charge: 0,
    spin: 0,
    grip: 0,
    deploy: 0,
    brace: 0,
    claw: 0,
    ears: [0, 0],
    freeze: 0,
    dash: 0,
    lamp: false,
    hideLoose: false,
  }
}

/** Cache rigid modules once, then reparent the same meshes between suit and stand. */
export class Models {
  private assets = new Map<string, Mount[]>()
  private inflight = new Map<string, Promise<void>>()
  private active: Active[] = []
  private custom = new Map<string, Object3D>()
  private byName = new Map<string, Object3D>()
  private disposed = false
  readonly table = new Group()
  readonly mountRoot = new Group()
  readonly dynamics = defaults()
  private readonly lightCache = new Map<Mount, string>()
  private showing?: Exhibit
  private gripEnabled = { L: true, R: true }
  private propellerEnabled = false
  private rotorTime = 0
  private rotorPhase = 0
  private coreEnabled = false

  constructor(public pilot: Pilot) {
    this.table.add(this.mountRoot)
  }
  setPilot(next: Pilot) {
    this.clear()
    this.pilot = next
  }

  async ensure(paths: string[]) {
    await Promise.all(
      [...new Set(paths)].map((path) => {
        if (this.assets.has(path)) return
        if (this.inflight.has(path)) return this.inflight.get(path)
        const task = loadModel(path)
          .then((model) => {
            if (this.disposed) return disposeObjects(model)
            const source = Object.values(catalog).find((item) => item.model === path)
            const list =
              path === coreURL
                ? coreMounts(model)
                : model.children.flatMap((part) =>
                    part.children.map((node) => buildMount(part.name, identify(node.name), node, source)),
                  )
            if (!list.length) throw new Error('装备没有挂点')
            this.assets.set(path, list)
          })
          .finally(() => this.inflight.delete(path))
        this.inflight.set(path, task)
        return task
      }),
    )
  }
  has(path: string) {
    return this.assets.has(path)
  }
  // Keep the last two unworn imports warm for rapid switching and undo.
  // Project resources stay pinned even when the bench shows just one item.
  releaseUnused(project: Project) {
    const worn = new Set(projectResources(project))
    const idle = [...this.assets.keys()].filter(
      (path) => path.startsWith('/models/library/') && !worn.has(path),
    )
    for (const path of idle.slice(0, -2)) {
      for (const mount of this.assets.get(path)!) disposeObjects(mount.node)
      this.assets.delete(path)
    }
  }
  private clear() {
    for (const mount of this.active) {
      mount.node.removeFromParent()
      mount.offset.removeFromParent()
      mount.node.position.copy(mount.pos)
      mount.node.quaternion.copy(mount.rotation)
      mount.node.scale.copy(mount.scale)
      for (const d of mount.drivers) d.target[d.property][d.axis] = d.initial
      this.lightCache.delete(mount)
    }
    this.active = []
    this.byName.clear()
    this.custom.clear()
    this.mountRoot.position.set(0, 0, 0)
    this.table.scale.setScalar(1)
    this.table.rotation.set(0, 0, 0)
    this.table.position.set(0, 0, 0)
    this.table.updateWorldMatrix(true, false)
  }
  private mount(item: Mount, work: AssemblyState, visible: boolean, ghost = false) {
    const { node, id, bone, surfaces } = item
    const offset = new Group()
    const slot = catalog[work.id].slot
    offset.userData.slot = slot
    offset.userData.part = id
    offset.name = work.id + '_' + id
    if (this.showing) {
      this.mountRoot.add(offset)
      offset.position.copy(this.pilot.rest.get(bone)!)
    } else {
      this.pilot.sockets[bone].add(offset)
    }
    const fit = !this.showing && this.pilot.profile.fit?.[slot]
    if (fit) {
      const adapter = new Group()
      if (fit.offset) adapter.position.fromArray(fit.offset)
      adapter.scale.setScalar(fit.scale ?? 1)
      offset.add(adapter)
      adapter.add(node)
    } else offset.add(node)
    const names = catalog[work.id].template ? this.byName : this.custom
    node.traverse((n) => {
      if (n.name) names.set(n.name, n)
    })
    const color =
      work.colors[id] ?? (id in layerNames ? work.colors['core-flame'] : undefined) ?? work.colors.coat
    applyFinish(item.finishes, color, ghost)
    recolor(surfaces, 'enamel', color ? new Color(color) : undefined)
    if (accentChannels[id] && !surfaces.some((s) => s.ranges.some((r) => r.channel === 'enamel'))) {
      recolor(surfaces, accentChannels[id], work.colors[id] ? new Color(work.colors[id]) : undefined)
    }
    for (const { mesh } of surfaces) {
      const mat = mesh.material
      if (mat.transparent !== ghost) mat.needsUpdate = true
      mat.transparent = ghost
      mat.depthWrite = !ghost
      mat.opacity = ghost ? 0.28 : 1
    }
    offset.visible = visible || ghost
    this.active.push({ ...item, work, offset, ghost })
  }

  sync(project: Project, exhibit?: Exhibit) {
    this.clear()
    this.showing = exhibit
    const arms = exhibit?.work ?? current(project, 'arms')
    const pack = exhibit?.work ?? current(project, 'pack')
    const chest = exhibit?.work ?? current(project, 'chest')
    this.propellerEnabled = connected(pack, 'guard')
    this.coreEnabled = !!chest && connected(chest, 'core-' + chest.core)
    for (const side of sides)
      this.gripEnabled[side] =
        !arms || !isTemplate(arms.id, 'thunder', 'arms') || connected(arms, 'fist' + side)
    this.pilot.helmet(false)
    for (const side of sides) this.pilot.cover(`palm${side}`, false)
    const bench = !!exhibit && !!definition(exhibit.work, exhibit.focus)?.bench
    for (const slot of slots) {
      const work = exhibit ? exhibit.work : current(project, slot)
      if (!work || catalog[work.id].slot !== slot) continue
      const cfg = catalog[work.id]
      if (
        !exhibit &&
        slot === 'helmet' &&
        (!cfg.covers || cfg.covers.includes('hair')) &&
        cfg.parts.some((p) => connected(work, p.id, false))
      )
        this.pilot.helmet(true)
      for (const path of resourcesFor(work)) {
        const list = this.assets.get(path)
        if (!list) continue
        this.assets.delete(path)
        this.assets.set(path, list)
        for (const item of list) {
          const part = definition(work, item.id)
          if (!part) continue
          if (
            !!part.bench !== bench &&
            (bench || (exhibit && !exhibit.thumbnail && part.bench && !connected(work, 'core-flame', false)))
          )
            continue
          if (path !== catalog[work.id].model && !part.variant && !part.bench) continue
          if (part.variant && variantSource(catalog[work.id], part.variant) !== path) continue
          if (part.variant && !work.attached.includes(item.id) && item.id !== exhibit?.focus) continue
          const isOn =
            part.bench && !bench ? connected(work, 'core-flame', false) : connected(work, item.id, false)
          const ghost = !!exhibit && !isOn && exhibit.focus === item.id
          if (!isOn && !exhibit) continue
          if (!exhibit && isOn && slot === 'arms') {
            for (const side of sides) {
              const palm = `palm${side}` as const
              if (
                (cfg.covers
                  ? cfg.covers.includes(palm) && (!part.side || part.side === side)
                  : item.bone === 'hand' + side) &&
                connected(work, item.id)
              )
                this.pilot.cover(palm, true)
            }
          }
          this.mount(item, work, isOn, ghost)
        }
      }
    }
    if (exhibit && this.active.length) {
      const box = new Box3()
      for (const item of this.active) box.union(item.bounds.clone().translate(item.offset.position))
      const size = box.getSize(new Vector3())
      const center = box.getCenter(new Vector3())
      this.mountRoot.position.copy(center).negate()
      this.table.scale.setScalar(1.7 / Math.max(0.025, size.x, size.y, size.z * 0.6))
      this.table.visible = true
    } else this.table.visible = false
    this.update(0)
  }

  private light(mount: Active, power: number) {
    const { work, surfaces } = mount
    const color = work.colors.light ?? ''
    const value = Math.round(power * 12)
    const visor = this.dynamics.visor > 0.95
    const key = color + ':' + value + ':' + visor
    if (this.lightCache.get(mount) === key) return
    this.lightCache.set(mount, key)
    const base =
      color || catalog[work.id].light || (catalog[work.id].template === 'thunder' ? '#ffe167' : '#28eaff')
    const light = new Color(base).multiplyScalar(value / 12)
    recolor(surfaces, 'energy', light)
    const lens = visor ? light.clone().multiplyScalar(1.47) : new Color('#04132a')
    const lightning = light.clone().lerp(new Color(0xffffff), 0.43).multiplyScalar(Math.min(1, power))
    recolor(surfaces, 'lens', lens)
    recolor(surfaces, 'lightning', lightning)
    illuminate(mount.finishes, light, lens, lightning)
  }
  update(t: number) {
    const d = this.dynamics
    const b = this.byName
    const preview = this.showing
    if (!d.power || d.previewSlot) this.rotorPhase = 0
    else if (t > this.rotorTime) this.rotorPhase += d.power * Math.min(t - this.rotorTime, 0.35) * 12
    if (t > 0) this.rotorTime = t
    for (const m of this.active) {
      if (!m.offset.visible && preview) continue
      const slot = catalog[m.work.id].slot
      const core = slot === 'chest' && (m.id.startsWith('core-') || m.id in layerNames)
      const lockID = m.id in layerNames ? 'core-flame' : m.id
      const loose = missingLocks(m.work, lockID).length > 0
      if (!preview) m.offset.visible = !(loose && d.hideLoose)
      const charge = MathUtils.smoothstep(d.charge, pulseOrder[slot], pulseOrder[slot] + 0.22)
      const energy = d.previewSlot && d.previewSlot !== slot ? 0 : d.power
      const power = core
        ? loose && !preview?.thumbnail
          ? 0.035
          : 0.57 + energy * 2.35
        : isTemplate(m.work.id, 'thunder', 'helmet')
          ? d.lamp
            ? 3
            : 0.23
          : 0.74 + (preview?.thumbnail ? 1.6 : d.charge ? charge * 1.6 : energy * 0.65)
      this.light(m, power)
      for (const drive of m.drivers) {
        const value = (d.previewSlot && d.previewSlot !== slot) || loose ? 0 : Number(d[drive.input])
        drive.target[drive.property][drive.axis] = drive.initial + drive.amount * value
      }
      if (!catalog[m.work.id].template) continue
      const node = m.node
      if (m.id.startsWith('jet') || m.id.startsWith('rail')) {
        const s = m.id.endsWith('L') ? 1 : -1
        node.position.x = m.pos.x + s * d.open * (m.id.startsWith('jet') ? 1.08 : 0.065)
        if (m.id.startsWith('rail')) node.scale.x = 1 + d.open * 1.97
      }
      if (m.id.startsWith('ear'))
        node.rotation.z = (m.id === 'earL' ? -1 : 1) * d.ears[m.id === 'earL' ? 0 : 1]
      if (m.id === 'frame' || m.id.startsWith('core-'))
        for (const s of sides) {
          const clamp = b.get('clamp' + s)
          const scale = m.id === 'frame' ? 1 : 0.19
          if (clamp)
            clamp.position.x =
              (s === 'L' ? -1 : 1) * scale * (missingLocks(m.work, lockID).includes(s) ? 1.89 : 1.518)
        }
    }
    const rotor = b.get('coreRotor')
    if (rotor) rotor.rotation.z = this.coreEnabled && d.previewSlot !== 'pack' ? -d.spin : 0
    for (let i = 0; i < 4; i++) {
      const part = b.get('shield' + i)
      if (!part) continue
      const progress = MathUtils.smoothstep(d.visor, i * 0.067, 0.765 + i * 0.073)
      part.rotation.x = -(0.73 + i * 0.303) * (1 - progress)
      part.visible = progress > 0.018
    }
    for (const side of sides) {
      const s = side === 'L' ? 1 : -1
      const grip = this.gripEnabled[side] ? d.grip : 0
      for (let i = 0; i < 5; i++) {
        const finger = b.get('finger' + side + i)
        const tip = b.get('knuckle' + side + i)
        if (finger) {
          finger.rotation.x = (i === 4 ? 0.51 : 1.49) * grip
          finger.rotation.z = i === 4 ? s * (grip * 0.95 - 0.31) : s * (i - 1.5) * 0.059 * (1 - grip)
        }
        if (tip) tip.rotation.x = 1.31 * grip + 0.09
      }
      for (const k of ['A', 'B']) {
        const sleeve = b.get('sleeve' + side + k)
        if (sleeve) sleeve.position.y = -0.079 * grip
      }
      const gear = b.get('transmission' + side)
      if (gear) gear.rotation.z = grip * 2.8 * s
      const jet = b.get('nozzle' + side)
      if (jet) jet.rotation.x = -0.25 * (1 - d.nozzle)
      const fin = b.get('fin' + side)
      if (fin) fin.rotation.y = (1 - d.deploy) * s * 1.25
      const brace = b.get('brace' + side)
      if (brace) brace.rotation.z = s * d.brace * 0.93
      const aux = b.get('aux' + side)
      if (aux) aux.rotation.x = 1.17 * d.claw
      const fore = b.get('auxFore' + side)
      if (fore) fore.rotation.x = 0.98 * d.claw
      for (const prefix of ['calfRotor', 'frontRotor', 'heelRotor']) {
        const axle = b.get(prefix + side)
        if (axle) axle.rotation.z = this.rotorPhase
      }
    }
    const impeller = b.get('impellerRotor')
    if (impeller) impeller.rotation.z = this.propellerEnabled && d.previewSlot !== 'chest' ? d.spin : 0
  }
  pivot(name: string) {
    return this.byName.get(name) ?? this.custom.get(name)
  }
  modules(slot: Slot, id?: string) {
    return this.active.filter((m) => catalog[m.work.id].slot === slot && (!id || m.id === id))
  }
  dispose() {
    this.disposed = true
    this.clear()
    for (const list of this.assets.values()) for (const part of list) disposeObjects(part.node)
    this.assets.clear()
  }
}
